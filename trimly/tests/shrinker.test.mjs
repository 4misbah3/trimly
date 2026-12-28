import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_REMOVAL_RATIO,
  SMALL_PROMPT_CHARS,
  isSafeSmartRewrite,
  shrinkPrompt,
} from '../hooks/shrinker.js';

const MESSY = `Hello Claude, I was wondering if you could please help me with a small task for my website project. Basically, I need you to update the header on the home page, just make it blue, and keep the footer white. Please make sure that the page still works on mobile, and do not change the navigation links or the logo. Also, I would like you to add a short note under the header that says "Welcome back" and keep the existing sign-in button where it is. It is important to note that the page must load in under two seconds and must work in Chrome, Edge, and Firefox. Thank you in advance for your help!`;

const MESSY_EXPECTED = 'Help me with a small task for my website project. Update the header on the home page, make it blue, and keep the footer white. Ensure the page still works on mobile, and do not change the navigation links or the logo. Also, add a short note under the header that says "Welcome back" and keep the existing sign-in button where it is. The page must load in under two seconds and must work in Chrome, Edge, and Firefox.';

const CODE_BLOCK = '```js\n// please just do not change this\nconst url = "https://example.com"; // just a comment\n```';

const PROTECTED_PROMPT = [
  `Hi Claude, I was basically wondering if you could please update the file C:\\Users\\me\\project\\src\\app.js and the docs at docs/guide.md so they mention version 2.1.287 and https://example.com/a?b=1&c=2. Use the "Save changes" button, the product Visual Studio Code, and keep the error message Error: ENOENT: no such file or directory, open 'C:\\tmp\\missing.txt' exactly as it is. Here is the code you must not change, please:`,
  '',
  CODE_BLOCK,
  '',
  'Also, please run npm test and check that 3 tests pass. Thanks in advance!',
].join('\n');

function assertWithinCap(result) {
  assert.ok(result.removedRatio >= 0, 'ratio is not negative');
  assert.ok(result.removedRatio <= MAX_REMOVAL_RATIO + 1e-12, `removed ${result.removedRatio}`);
  assert.equal(result.savedChars, result.originalChars - result.trimmedChars);
  assert.equal(result.trimmedChars, result.text.length);
}

test('long messy prompt: removes greetings, filler and hedging, keeps every requirement', () => {
  const result = shrinkPrompt(MESSY);

  assert.equal(result.changed, true);
  assert.equal(result.pass, 'full');
  assert.equal(result.reason, null);
  assert.equal(result.text, MESSY_EXPECTED);
  assertWithinCap(result);

  for (const removed of ['Hello Claude', 'I was wondering', 'Basically', 'please', 'Thank you', 'It is important to note']) {
    assert.equal(result.text.toLowerCase().includes(removed.toLowerCase()), false, `still contains: ${removed}`);
  }
  for (const kept of [
    'header on the home page',
    'keep the footer white',
    'page still works on mobile',
    'do not change the navigation links or the logo',
    'short note under the header',
    '"Welcome back"',
    'existing sign-in button',
    'load in under two seconds',
    'Chrome, Edge, and Firefox',
  ]) {
    assert.ok(result.text.includes(kept), `lost: ${kept}`);
  }
});

test('keeps "just" when it carries meaning, and removes it when it is filler', () => {
  const prompt = 'Please review the button. Just update the header and keep the footer. Do not change just the main page or the sidebar, and keep it just a test for now. It is just a small change, so just make it carefully. This must work not just on Chrome but also on Firefox, and the fix must be just enough to pass the tests without adding extra features.';
  const result = shrinkPrompt(prompt);

  assert.equal(result.pass, 'full');
  assert.equal(
    result.text,
    'Review the button. Update the header and keep the footer. Do not change just the main page or the sidebar, and keep it just a test for now. It is just a small change, so make it carefully. This must work not just on Chrome but also on Firefox, and the fix must be just enough to pass the tests without adding extra features.',
  );
  for (const kept of ['just the main page', 'just a test', 'It is just a small change', 'not just on Chrome', 'just enough']) {
    assert.ok(result.text.includes(kept), `lost constraint: ${kept}`);
  }
  assertWithinCap(result);
});

test('never changes code blocks, inline code, paths, URLs, numbers, quotes, errors or product names', () => {
  const result = shrinkPrompt(PROTECTED_PROMPT);

  assert.equal(result.pass, 'full');
  assert.equal(result.changed, true);
  assert.ok(result.text.startsWith('Update the file C:\\Users\\me\\project\\src\\app.js'));
  assert.ok(result.text.includes(CODE_BLOCK), 'code block changed');
  assert.ok(result.text.includes('docs/guide.md'));
  assert.ok(result.text.includes('2.1.287'));
  assert.ok(result.text.includes('https://example.com/a?b=1&c=2'));
  assert.ok(result.text.includes('"Save changes"'));
  assert.ok(result.text.includes('Visual Studio Code'));
  assert.ok(result.text.includes("Error: ENOENT: no such file or directory, open 'C:\\tmp\\missing.txt'"));
  assert.ok(result.text.includes('npm test'));
  assert.ok(result.text.includes('3 tests'));
  assert.equal(result.text.includes('Hi Claude'), false);
  assert.equal(result.text.includes('Thanks in advance'), false);
  assertWithinCap(result);

  const inline = 'Please run `npm run build -- --mode production` in C:\\work\\app and open https://example.com/docs/v2?x=1. Keep version 1.2.3 and the text "Do not change" exactly. Also make sure the setup works for users on Windows 10 and Windows 11 without extra tools, and keep the README.md examples the same. Thank you!';
  const second = shrinkPrompt(inline);
  assert.equal(second.changed, true);
  assert.ok(second.text.startsWith('Run `npm run build -- --mode production` in C:\\work\\app'));
  for (const kept of [
    '`npm run build -- --mode production`',
    'C:\\work\\app',
    'https://example.com/docs/v2?x=1',
    '1.2.3',
    '"Do not change"',
    'Windows 10 and Windows 11',
    'README.md',
  ]) {
    assert.ok(second.text.includes(kept), `lost: ${kept}`);
  }
  assertWithinCap(second);
});

test('leaves prompts shorter than the 200-character threshold untouched', () => {
  assert.equal(SMALL_PROMPT_CHARS, 200);
  const prompt = 'Please fix the bug in src/app.js and keep the header blue.';
  assert.ok(prompt.length < SMALL_PROMPT_CHARS);
  const result = shrinkPrompt(prompt);

  assert.equal(result.text, prompt);
  assert.equal(result.changed, false);
  assert.equal(result.pass, null);
  assert.equal(result.reason, 'short');
  assert.equal(result.savedChars, 0);
});

test('never touches slash commands, even long ones', () => {
  const long = '/trimly:shorten ' + 'Please fix this long prompt. '.repeat(12);
  assert.ok(long.length > SMALL_PROMPT_CHARS);

  for (const prompt of [long, '   \n  ' + long, '/help me please '.repeat(30)]) {
    const result = shrinkPrompt(prompt);
    assert.equal(result.text, prompt);
    assert.equal(result.changed, false);
    assert.equal(result.pass, null);
    assert.equal(result.reason, 'slash-command');
  }

  const empty = shrinkPrompt('   ');
  assert.equal(empty.reason, 'empty');
  assert.equal(empty.text, '   ');
  assert.equal(shrinkPrompt(null).reason, 'not-text');
});

test('collapses repeated lines and repeated sentences', () => {
  const line = 'Please add a test for the login page and make sure it covers the empty password case.';
  const repeatedLines = [
    line,
    line,
    line,
    'Also update README.md so a new user can install the app on Windows, start the server, and open the login page without reading the source code. Keep every existing section and every example.',
    'Finally, check that all tests pass and that no error message changes. Keep the text "Invalid password" as it is.',
  ].join('\n');
  const result = shrinkPrompt(repeatedLines);

  assert.equal(result.pass, 'full');
  assert.equal(
    result.text,
    [
      'Add a test for the login page and make sure it covers the empty password case.',
      'Also update README.md so a new user can install the app on Windows, start the server, and open the login page without reading the source code. Keep every existing section and every example.',
      'Finally, check that all tests pass and that no error message changes. Keep the text "Invalid password" as it is.',
    ].join('\n'),
  );
  assert.equal((result.text.match(/Add a test for the login page/g) || []).length, 1);
  assertWithinCap(result);

  const repeatedSentences = 'Please add a test for the empty password case and keep it simple. Please add a test for the empty password case and keep it simple. Also update README.md so a new user can install the app on Windows and start the server without reading the source code. Keep every existing section and every example. Finally, check that all tests pass.';
  const second = shrinkPrompt(repeatedSentences);
  assert.equal(second.pass, 'full');
  assert.equal(
    second.text,
    'Add a test for the empty password case and keep it simple. Also update README.md so a new user can install the app on Windows and start the server without reading the source code. Keep every existing section and every example. Finally, check that all tests pass.',
  );
  assert.equal((second.text.match(/Add a test for the empty password case/g) || []).length, 1);
  assertWithinCap(second);
});

test('collapses extra whitespace and blank lines but keeps a blank line between sections', () => {
  const prompt = '   Please update the header on the home page.      Keep the footer white.   \n\n\n\nAlso add a short note that says "Welcome back" and keep the sign-in button where it is.   \n\n   Make sure that the page still loads in under two seconds on mobile and on desktop.   ';
  const result = shrinkPrompt(prompt);

  assert.equal(result.pass, 'full');
  assert.equal(
    result.text,
    'Update the header on the home page. Keep the footer white.\n\nAlso add a short note that says "Welcome back" and keep the sign-in button where it is.\n\nEnsure the page still loads in under two seconds on mobile and on desktop.',
  );
  assert.equal(result.text.includes('  '), false);
  assert.equal(result.text.includes('\n\n\n'), false);
  assertWithinCap(result);
});

test('falls back to a mild pass when the full pass would remove more than 40%', () => {
  const line = 'Please add a test for the login page and make sure it covers the empty password case. ';
  const prompt = line.repeat(5) + 'Update the README.md and keep every example.';
  const result = shrinkPrompt(prompt);

  assert.equal(result.pass, 'mild');
  assert.equal(result.reason, 'full-pass-too-aggressive');
  assert.ok(result.changed);
  assert.ok(result.removedRatio > 0);
  assertWithinCap(result);
  // The mild pass does not remove repeated lines, so the cut stays under 40%.
  assert.equal((result.text.match(/Add a test for the login page/g) || []).length, 5);
  assert.equal(result.text.includes('Please'), false);
  assert.ok(result.text.includes('Update the README.md and keep every example.'));
});

test('sends the original when even the mild pass would remove more than 40%', () => {
  const prompt = 'Please kindly ' + 'Please '.repeat(30) + 'update the header on the home page, keep the footer white, and make sure the page works on mobile.';
  assert.ok(prompt.length > SMALL_PROMPT_CHARS);
  const result = shrinkPrompt(prompt);

  assert.equal(result.text, prompt);
  assert.equal(result.changed, false);
  assert.equal(result.pass, null);
  assert.equal(result.reason, 'reduction-too-large');
  assert.equal(result.removedRatio, 0);
});

test('keeps another language, removes only an exact repeated sentence, and keeps numbers and paths', () => {
  const prompt = `Hola, por favor necesito que hagas ajustes en el archivo src/app.js y que cambies el botón de guardar para que sea azul. La aplicación debe funcionar en Windows 11 y conservar la versión 2.1.287. El botón de guardar debe ser azul. El botón de guardar debe ser azul. Gracias de antemano.\n\nAdemás, quiero que agregues una prueba que confirme que el botón de guardar sigue funcionando cuando el usuario no tiene conexión a Internet y que el mensaje de error se muestre en español sin cambiar el texto original del mensaje. Por favor, no cambies el resto de la interfaz ni los textos que ya existen.`;
  const result = shrinkPrompt(prompt);

  assert.equal(result.pass, 'full');
  assert.equal(
    result.text,
    'Hola, por favor necesito que hagas ajustes en el archivo src/app.js y que cambies el botón de guardar para que sea azul. La aplicación debe funcionar en Windows 11 y conservar la versión 2.1.287. El botón de guardar debe ser azul. Gracias de antemano.\n\nAdemás, quiero que agregues una prueba que confirme que el botón de guardar sigue funcionando cuando el usuario no tiene conexión a Internet y que el mensaje de error se muestre en español sin cambiar el texto original del mensaje. Por favor, no cambies el resto de la interfaz ni los textos que ya existen.',
  );
  assert.equal((result.text.match(/El botón de guardar debe ser azul\./g) || []).length, 1);
  for (const kept of ['Hola, por favor', 'ajustes', 'Gracias de antemano', 'Por favor', 'Windows 11', '2.1.287', 'src/app.js', 'español']) {
    assert.ok(result.text.includes(kept), `lost: ${kept}`);
  }
  assertWithinCap(result);
});

test('smart rewrite guard accepts a safe shorter rewrite and rejects unsafe ones', () => {
  const good = PROTECTED_PROMPT
    .replace('Hi Claude, I was basically wondering if you could please update', 'Update')
    .replace('Also, please run', 'Run')
    .replace(' Thanks in advance!', '');

  assert.ok(good.length < PROTECTED_PROMPT.length);
  assert.equal(isSafeSmartRewrite(PROTECTED_PROMPT, good), true);
  assert.equal(isSafeSmartRewrite(PROTECTED_PROMPT, PROTECTED_PROMPT), false, 'not shorter');
  assert.equal(isSafeSmartRewrite(PROTECTED_PROMPT, good.replace('docs/guide.md', 'the docs')), false, 'path removed');
  assert.equal(isSafeSmartRewrite(PROTECTED_PROMPT, good.replace('2.1.287', '2.1')), false, 'version changed');
  assert.equal(isSafeSmartRewrite(PROTECTED_PROMPT, good.replace(CODE_BLOCK, '```js\nconst url = "x";\n```')), false, 'code block changed');
  assert.equal(isSafeSmartRewrite(PROTECTED_PROMPT, 'Update the file; keep 3 tests.'), false, 'too short and missing spans');
  assert.equal(isSafeSmartRewrite(PROTECTED_PROMPT, good + ' Extra words to make it longer than the original.'.repeat(12)), false, 'longer');
  assert.equal(isSafeSmartRewrite(PROTECTED_PROMPT, '```\n' + good + '\n```'), false, 'added an outer code fence');
});
