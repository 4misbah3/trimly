// Trimly hooks module for Claude Code mods.
// It shortens a plain-text prompt on prompt.submit, before Claude sees it.
// If anything here fails, the .catch handler passes the original prompt on.

import { shrinkPrompt, skipReason, isSafeSmartRewrite } from './shrinker.js';

const DEFAULT_BASE_URL = 'https://openrouter.ai/api/v1';
const DEFAULT_MODEL = 'openai/gpt-4o-mini';
const DEFAULT_TIMEOUT_MS = 5000;
const MIN_TIMEOUT_MS = 1000;
const MAX_TIMEOUT_MS = 5000;
const CONFIG_PATH = '/.trimly/config.json';
const STATS_PATH = '/.trimly/stats.jsonl';
const STATS_LIMIT = 500;

const EMPTY_CONFIG = Object.freeze({
  smart: false,
  baseUrl: DEFAULT_BASE_URL,
  model: DEFAULT_MODEL,
  timeoutMs: DEFAULT_TIMEOUT_MS,
  stats: true,
});

const SMART_SYSTEM_PROMPT = [
  'You compress a user prompt for a coding assistant. Rewrite the prompt to use as few words and characters as possible without losing any information.',
  '',
  'Hard rules:',
  '- Keep every requirement, step, constraint and example.',
  '- Keep every code block, inline code span, file path, URL, command, number, version number, quoted string, error message and product name exactly as written, character for character.',
  '- Remove only greetings, politeness, filler, hedging and repetition.',
  '- Do not add, answer, explain, summarize, reorder or omit anything.',
  '- Keep the original language and the original structure (lines, lists, headings).',
  '- Output only the rewritten prompt. No preamble, no notes, and no code fence around the whole answer.',
  '- Never make the prompt longer than the original. Aim to cut 20 to 40 percent of the characters, and never cut more than 40 percent.',
].join('\n');

function homePath(home, suffix) {
  return home.replace(/[\\/]+$/, '') + suffix;
}

// Each env name is a string literal, as the mods API requires.
async function getHome($) {
  try {
    const profile = await $.env.get('USERPROFILE');
    if (typeof profile === 'string' && profile.trim()) return profile.trim();
  } catch {
    // Try HOME below.
  }
  try {
    const home = await $.env.get('HOME');
    if (typeof home === 'string' && home.trim()) return home.trim();
  } catch {
    // No home directory known.
  }
  return null;
}

async function readApiKey($) {
  try {
    const key = await $.env.get('TRIMLY_API_KEY');
    return typeof key === 'string' && key.trim() ? key.trim() : null;
  } catch {
    return null;
  }
}

async function readConfig($) {
  const home = await getHome($);
  const config = { ...EMPTY_CONFIG };
  if (!home) return { config, home: null };

  let parsed = null;
  try {
    const raw = await $.fs.read(homePath(home, CONFIG_PATH));
    const value = JSON.parse(raw);
    if (value && typeof value === 'object' && !Array.isArray(value)) parsed = value;
  } catch {
    // A missing or invalid config means defaults (rule-based, stats on).
  }

  if (parsed) {
    config.smart = parsed.smart === true;
    if (typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim()) {
      config.baseUrl = parsed.baseUrl.trim();
    }
    if (typeof parsed.model === 'string' && parsed.model.trim() && parsed.model.trim().length <= 200) {
      config.model = parsed.model.trim();
    }
    if (typeof parsed.timeoutMs === 'number' && Number.isFinite(parsed.timeoutMs)) {
      config.timeoutMs = Math.min(MAX_TIMEOUT_MS, Math.max(MIN_TIMEOUT_MS, Math.floor(parsed.timeoutMs)));
    }
    if (typeof parsed.stats === 'boolean') config.stats = parsed.stats;
  }

  return { config, home };
}

function endpointFor(baseUrl) {
  let url;
  try {
    url = new URL(baseUrl);
  } catch {
    return null;
  }
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '::1' || url.hostname === '[::1]';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) return null;
  if (url.username || url.password || url.search || url.hash) return null;
  const base = baseUrl.replace(/\/+$/, '');
  return base.endsWith('/chat/completions') ? base : base + '/chat/completions';
}

function readMessageText(data) {
  const message = data && Array.isArray(data.choices) && data.choices[0] ? data.choices[0].message : null;
  const content = message ? message.content : null;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        return part && typeof part.text === 'string' ? part.text : '';
      })
      .join('');
  }
  return '';
}

async function smartRewrite($, config, key, original) {
  const endpoint = endpointFor(config.baseUrl);
  if (!endpoint) return null;

  const body = {
    model: config.model,
    max_tokens: Math.min(8192, Math.max(512, Math.ceil(original.length * 0.2))),
    messages: [
      { role: 'system', content: SMART_SYSTEM_PROMPT },
      { role: 'user', content: original },
    ],
  };

  let response;
  try {
    response = await $.http.fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + key,
      },
      body: JSON.stringify(body),
      timeoutMs: config.timeoutMs,
    });
  } catch {
    return null;
  }

  if (!response || !response.ok) return null;

  let data;
  try {
    data = JSON.parse(response.text);
  } catch {
    return null;
  }

  const candidate = readMessageText(data).trim();
  if (!candidate) return null;
  if (!isSafeSmartRewrite(original, candidate)) return null;
  return candidate;
}

// Best effort. A stats failure must never affect the prompt.
async function appendStats($, home, record) {
  if (!home) return;
  const path = homePath(home, STATS_PATH);
  let lines = [];
  try {
    const old = await $.fs.read(path);
    lines = old.split('\n').filter(Boolean).slice(-(STATS_LIMIT - 1));
  } catch {
    // First stat, or the log cannot be read yet.
  }
  lines.push(JSON.stringify(record));
  await $.fs.write(path, lines.join('\n') + '\n');
}

export function register(on) {
  on('prompt.submit', async ($, e, next) => {
    if (!e || typeof e.text !== 'string' || e.command) return next(e);
    const original = e.text;

    // Short prompts, slash commands and empty prompts pass through untouched.
    if (skipReason(original)) return next(e);

    const { config, home } = await readConfig($);

    let output = null;
    let mode = null;

    if (config.smart) {
      const key = await readApiKey($);
      if (key) {
        // Smart mode is on and a key is set. If the call fails, times out or
        // returns an unsafe rewrite, send the original prompt, not a rule cut.
        const smart = await smartRewrite($, config, key, original);
        if (!smart) return next(e);
        output = smart;
        mode = 'smart';
      }
    }

    if (output === null) {
      const result = shrinkPrompt(original);
      if (!result.changed) return next(e);
      output = result.text;
      mode = 'rules';
    }

    const result = await next({ ...e, text: output });

    if (config.stats && result && !result.drop) {
      try {
        await appendStats($, home, {
          ts: new Date().toISOString(),
          originalChars: original.length,
          trimmedChars: output.length,
          savedChars: original.length - output.length,
          mode,
        });
      } catch {
        // The prompt was already sent. Ignore stats errors.
      }
    }

    return result;
  }).catch(($, e, next) => next(e));
}
