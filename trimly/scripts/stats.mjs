#!/usr/bin/env node
// Print totals from the Trimly stats log: ~/.trimly/stats.jsonl

import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const logPath = join(homedir(), '.trimly', 'stats.jsonl');

let raw;
try {
  raw = await readFile(logPath, 'utf8');
} catch (error) {
  if (error && error.code === 'ENOENT') {
    console.log('No Trimly stats yet.');
    console.log('The log is created after Trimly trims its first prompt (200+ characters, no leading slash).');
    console.log('Log file: ' + logPath);
    process.exit(0);
  }
  console.error('Trimly: could not read ' + logPath + ': ' + (error && error.message ? error.message : error));
  process.exit(1);
}

const records = [];
for (const line of raw.split('\n')) {
  if (!line.trim()) continue;
  try {
    const record = JSON.parse(line);
    if (record && Number.isFinite(record.originalChars) && Number.isFinite(record.trimmedChars) && Number.isFinite(record.savedChars)) {
      records.push(record);
    }
  } catch {
    // Skip a damaged line and keep the rest.
  }
}

if (records.length === 0) {
  console.log('No Trimly stats yet. The log has no valid entries.');
  console.log('Log file: ' + logPath);
  process.exit(0);
}

const original = records.reduce((sum, r) => sum + r.originalChars, 0);
const trimmed = records.reduce((sum, r) => sum + r.trimmedChars, 0);
const saved = records.reduce((sum, r) => sum + r.savedChars, 0);
const percent = original > 0 ? ((saved / original) * 100).toFixed(1) : '0.0';
const modes = {};
for (const record of records) {
  const mode = typeof record.mode === 'string' ? record.mode : 'unknown';
  modes[mode] = (modes[mode] || 0) + 1;
}

console.log('Trimly stats');
console.log('  Prompts trimmed: ' + records.length);
console.log('  Original chars : ' + original);
console.log('  Trimmed chars  : ' + trimmed);
console.log('  Saved chars    : ' + saved + ' (' + percent + '%)');
console.log('  Modes          : ' + Object.entries(modes).map(([mode, count]) => mode + '=' + count).join(', '));
console.log('  Last ' + Math.min(5, records.length) + ':');
for (const record of records.slice(-5)) {
  console.log(
    '    ' + (record.ts || 'unknown time') + '  ' + record.originalChars + ' -> ' + record.trimmedChars +
      '  (saved ' + record.savedChars + ', ' + (record.mode || 'unknown') + ')',
  );
}
console.log('  Log file       : ' + logPath);
