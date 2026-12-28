import test from 'node:test';
import assert from 'node:assert/strict';

import { register } from '../hooks/register.js';

const HOME = 'C:\\Users\\Test';
const CONFIG_PATH = HOME + '/.trimly/config.json';
const STATS_PATH = HOME + '/.trimly/stats.jsonl';

const MESSY = `Hello Claude, I was wondering if you could please help me with a small task for my website project. Basically, I need you to update the header on the home page, just make it blue, and keep the footer white. Please make sure that the page still works on mobile, and do not change the navigation links or the logo. Also, I would like you to add a short note under the header that says "Welcome back" and keep the existing sign-in button where it is. It is important to note that the page must load in under two seconds and must work in Chrome, Edge, and Firefox. Thank you in advance for your help!`;

const MESSY_RULE_OUTPUT = 'Help me with a small task for my website project. Update the header on the home page, make it blue, and keep the footer white. Ensure the page still works on mobile, and do not change the navigation links or the logo. Also, add a short note under the header that says "Welcome back" and keep the existing sign-in button where it is. The page must load in under two seconds and must work in Chrome, Edge, and Firefox.';

// Shorter than MESSY, keeps every requirement and the quoted text, and cuts
// less than 40% of the characters. This is what a good smart-mode reply looks like.
const SMART_CANDIDATE = 'Help with a small task for my website project. Update the header on the home page and make it blue, and keep the footer white. Ensure the page still works on mobile, and do not change the navigation links or the logo. Add a short note under the header that says "Welcome back" and keep the existing sign-in button where it is. The page must load in under two seconds and must work in Chrome, Edge, and Firefox.';

function setup({ config, configRaw, key, fetchImpl } = {}) {
  let handler = null;
  let catchHandler = null;
  const registrations = [];
  const on = (event, matcher, fn) => {
    let hook = fn;
    if (typeof matcher === 'function') hook = matcher;
    registrations.push({ event, matcher: typeof matcher === 'function' ? undefined : matcher });
    if (event === 'prompt.submit') handler = hook;
    return {
      catch(fn2) {
        if (event === 'prompt.submit') catchHandler = fn2;
      },
    };
  };

  register(on);

  const files = {};
  if (configRaw !== undefined) files[CONFIG_PATH] = configRaw;
  else if (config !== undefined) files[CONFIG_PATH] = JSON.stringify(config);

  const env = { USERPROFILE: HOME, HOME };
  if (key !== undefined) env.TRIMLY_API_KEY = key;

  const fetchCalls = [];
  const $ = {
    env: {
      async get(name) {
        return env[name];
      },
    },
    fs: {
      async read(path) {
        if (!(path in files)) throw new Error('ENOENT ' + path);
        return files[path];
      },
      async write(path, text) {
        files[path] = text;
      },
    },
    http: {
      async fetch(url, init) {
        fetchCalls.push({ url, init });
        if (!fetchImpl) throw new Error('unexpected fetch');
        return fetchImpl(url, init);
      },
    },
  };

  async function submit(text, extra = {}) {
    let passed = null;
    const event = { text, wait: false, origin: { kind: 'person' }, ...extra };
    const next = async (e) => {
      passed = e;
      return { text: e.text };
    };
    const result = await handler($, event, next);
    return { passed, result };
  }

  return { submit, $, files, fetchCalls, registrations, get catchHandler() { return catchHandler; } };
}

function chatResponse(content, ok = true, status = 200) {
  return {
    ok,
    status,
    text: JSON.stringify({ choices: [{ message: { content } }] }),
  };
}

function statsRecords(files) {
  if (!(STATS_PATH in files)) return [];
  return files[STATS_PATH].split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

test('registers one prompt.submit hook with a .catch fail-safe handler', () => {
  const h = setup();
  assert.equal(h.registrations.length, 1);
  assert.equal(h.registrations[0].event, 'prompt.submit');
  assert.equal(typeof h.catchHandler, 'function');
});

test('automatic mode shortens a long messy prompt, calls no network, and logs stats', async () => {
  const h = setup({ key: 'unused-key' });
  const { passed } = await h.submit(MESSY);

  assert.ok(passed);
  assert.equal(passed.text, MESSY_RULE_OUTPUT);
  assert.equal(passed.wait, false);
  assert.equal(h.fetchCalls.length, 0, 'rule mode must not use the network');

  const records = statsRecords(h.files);
  assert.equal(records.length, 1);
  assert.equal(records[0].mode, 'rules');
  assert.equal(records[0].originalChars, MESSY.length);
  assert.equal(records[0].trimmedChars, MESSY_RULE_OUTPUT.length);
  assert.equal(records[0].savedChars, MESSY.length - MESSY_RULE_OUTPUT.length);
  assert.match(records[0].ts, /^\d{4}-\d{2}-\d{2}T/);
});

test('passes slash commands, short prompts and command submissions through untouched', async () => {
  const h = setup();
  const longSlash = '/trimly:shorten ' + 'Please review this long prompt carefully. '.repeat(10);

  for (const [text, extra] of [
    [longSlash, {}],
    ['   \n' + longSlash, {}],
    ['Please fix the bug in src/app.js and keep the header blue.', {}],
    [MESSY, { command: { name: 'trimly:shorten', args: MESSY } }],
  ]) {
    const { passed } = await h.submit(text, extra);
    assert.equal(passed.text, text);
    if (extra.command) assert.deepEqual(passed.command, extra.command);
  }

  assert.equal(h.files[STATS_PATH], undefined);
  assert.equal(h.fetchCalls.length, 0);
});

test('stats can be turned off and an invalid config falls back to rule mode', async () => {
  const off = setup({ config: { stats: false } });
  assert.equal((await off.submit(MESSY)).passed.text, MESSY_RULE_OUTPUT);
  assert.equal(off.files[STATS_PATH], undefined);

  const invalid = setup({ configRaw: '{ this is not JSON', key: 'unused-key' });
  assert.equal((await invalid.submit(MESSY)).passed.text, MESSY_RULE_OUTPUT);
  assert.equal(invalid.fetchCalls.length, 0);
  assert.equal(statsRecords(invalid.files).length, 1);
});

test('smart mode is off by default even when an API key is set', async () => {
  const h = setup({ key: 'test-key' });
  const { passed } = await h.submit(MESSY);

  assert.equal(passed.text, MESSY_RULE_OUTPUT);
  assert.equal(h.fetchCalls.length, 0);
});

test('smart mode sends a strict request and uses a safe shorter rewrite', async () => {
  const h = setup({
    config: { smart: true, baseUrl: 'https://openrouter.ai/api/v1/', model: 'openai/gpt-4o-mini', timeoutMs: 9000, stats: true },
    key: 'test-key',
    fetchImpl: () => chatResponse(SMART_CANDIDATE),
  });

  const { passed } = await h.submit(MESSY);
  assert.equal(passed.text, SMART_CANDIDATE);
  assert.equal(h.fetchCalls.length, 1);

  const { url, init } = h.fetchCalls[0];
  assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(init.method, 'POST');
  assert.equal(init.headers.Authorization, 'Bearer test-key');
  assert.equal(init.headers['Content-Type'], 'application/json');
  assert.equal(init.timeoutMs, 5000, 'timeout is clamped to 5 seconds');
  assert.equal(JSON.parse(init.body).model, 'openai/gpt-4o-mini');

  const body = JSON.parse(init.body);
  assert.equal(body.messages.length, 2);
  assert.equal(body.messages[0].role, 'system');
  assert.match(body.messages[0].content, /Keep every requirement, step, constraint and example/);
  assert.match(body.messages[0].content, /code block/i);
  assert.match(body.messages[0].content, /never cut more than 40 percent/i);
  assert.equal(body.messages[1].role, 'user');
  assert.equal(body.messages[1].content, MESSY);
  assert.ok(body.max_tokens >= 512);

  const records = statsRecords(h.files);
  assert.equal(records.length, 1);
  assert.equal(records[0].mode, 'smart');
  assert.equal(records[0].trimmedChars, SMART_CANDIDATE.length);
});

test('smart mode uses the base URL, model and timeout from the config file', async () => {
  const h = setup({
    config: { smart: true, baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', timeoutMs: 2000, stats: false },
    key: 'another-key',
    fetchImpl: () => ({
      ok: true,
      status: 200,
      text: JSON.stringify({ choices: [{ message: { content: [{ type: 'text', text: SMART_CANDIDATE }] } }] }),
    }),
  });

  const { passed } = await h.submit(MESSY);
  assert.equal(passed.text, SMART_CANDIDATE);
  assert.equal(h.fetchCalls.length, 1);
  assert.equal(h.fetchCalls[0].url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(h.fetchCalls[0].init.timeoutMs, 2000);
  assert.equal(h.fetchCalls[0].init.headers.Authorization, 'Bearer another-key');

  const body = JSON.parse(h.fetchCalls[0].init.body);
  assert.equal(body.model, 'gpt-4o-mini');
  assert.equal(h.files[STATS_PATH], undefined, 'stats are off');
});

test('smart mode without a key falls back to rule mode', async () => {
  const h = setup({ config: { smart: true } });
  const { passed } = await h.submit(MESSY);

  assert.equal(passed.text, MESSY_RULE_OUTPUT);
  assert.equal(h.fetchCalls.length, 0);
  assert.equal(statsRecords(h.files)[0].mode, 'rules');
});

test('smart mode sends the original prompt when the call fails, times out or returns an unsafe rewrite', async () => {
  const failures = {
    'network timeout': () => {
      throw new Error('The request timed out');
    },
    'HTTP 429': () => ({ ok: false, status: 429, text: 'rate limited' }),
    'invalid JSON': () => ({ ok: true, status: 200, text: 'not json' }),
    'empty reply': () => chatResponse('   '),
    'missing quoted text': () => chatResponse(SMART_CANDIDATE.replace('"Welcome back"', 'Welcome back')),
    'too short (over 40% cut)': () => chatResponse('Help with a small website task and keep "Welcome back".'),
    'longer than original': () => chatResponse(MESSY + ' Extra words.'),
    'code fence wrapper': () => chatResponse('```\n' + SMART_CANDIDATE + '\n```'),
  };

  for (const [name, fetchImpl] of Object.entries(failures)) {
    const h = setup({ config: { smart: true }, key: 'test-key', fetchImpl });
    const { passed } = await h.submit(MESSY);
    assert.equal(passed.text, MESSY, name);
    assert.equal(h.fetchCalls.length, 1, name);
    assert.equal(h.fetchCalls[0].init.timeoutMs, 5000, name);
    assert.equal(h.files[STATS_PATH], undefined, name + ': no stats for an untouched prompt');
  }
});

test('the .catch handler passes the original prompt when the main hook fails', async () => {
  const h = setup();
  let passed = null;
  const next = async (e) => {
    passed = e;
    return { text: e.text };
  };
  next.called = false;

  const event = { text: MESSY, wait: false, origin: { kind: 'person' } };
  const result = await h.catchHandler(h.$, event, next);

  assert.equal(passed, event);
  assert.equal(result.text, MESSY);
});
