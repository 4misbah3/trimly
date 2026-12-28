#!/usr/bin/env node
// Offline Trimly shrinker. It uses the same rule engine as the plugin hook.
// Usage:
//   node scripts/trimly.mjs "prompt text"
//   node scripts/trimly.mjs --file prompt.txt

import { readFile } from 'node:fs/promises';
import { shrinkPrompt } from '../hooks/shrinker.js';

function usage() {
  console.error('Usage:');
  console.error('  node scripts/trimly.mjs "prompt text"');
  console.error('  node scripts/trimly.mjs --file prompt.txt');
  console.error('  node scripts/stats.mjs');
}

const args = process.argv.slice(2);
if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
  usage();
  process.exit(args.length === 0 ? 1 : 0);
}

let text;
const fileIndex = args.indexOf('--file');
if (fileIndex !== -1) {
  const file = args[fileIndex + 1];
  if (!file) {
    console.error('Trimly: --file needs a path after it.');
    process.exit(1);
  }
  text = await readFile(file, 'utf8');
} else {
  text = args.join(' ');
}

const result = shrinkPrompt(text);
process.stdout.write(result.text + (result.text.endsWith('\n') ? '' : '\n'));

const label = result.pass ? result.pass + ' pass' : result.reason || 'unchanged';
const percent = (result.removedRatio * 100).toFixed(1);
process.stderr.write(
  'Trimly: ' + result.originalChars + ' -> ' + result.trimmedChars + ' characters (' + percent + '% saved, ' + label + ')\n',
);
