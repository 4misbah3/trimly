// Trimly rule-based prompt shrinker.
// Pure JavaScript: no Node.js APIs, no network, no dependencies.
// It removes only filler, greetings, repetition and extra whitespace.
// Protected spans (code, paths, URLs, numbers, quoted text, errors) are
// swapped for placeholders before any rule runs, then restored unchanged.

export const SMALL_PROMPT_CHARS = 200;
export const MAX_REMOVAL_RATIO = 0.4;

// Placeholders use only private-use characters, so later rules that look for
// digits, dots, slashes or letters cannot touch them.
const PS = '\uE000';
const PE = '\uE001';
const PUA_RE = /[\uE000-\uF8FF]/;
const MARKER_RE = /\uE000([\uE100-\uE109]+)\uE001/g;
const WHOLE_PLACEHOLDER_RE = /^\uE000[\uE100-\uE109]+\uE001$/;

function makeMarker(index) {
  let digits = '';
  for (const ch of String(index)) digits += String.fromCharCode(0xE100 + Number(ch));
  return PS + digits + PE;
}

function markerIndex(encoded) {
  let value = 0;
  for (const ch of encoded) value = value * 10 + (ch.charCodeAt(0) - 0xE100);
  return value;
}

function createStore() {
  return {
    spans: [],
    put(snippet) {
      const marker = makeMarker(this.spans.length);
      this.spans.push(snippet);
      return marker;
    },
  };
}

function expandSpan(snippet, spans, depth = 0) {
  if (depth > 32) return snippet;
  return snippet.replace(MARKER_RE, (marker, encoded) => {
    const index = markerIndex(encoded);
    return index < spans.length ? expandSpan(spans[index], spans, depth + 1) : marker;
  });
}

function restore(text, spans) {
  let out = text;
  for (let i = spans.length - 1; i >= 0; i -= 1) {
    out = out.split(makeMarker(i)).join(spans[i]);
  }
  return out;
}

function normalizeText(text) {
  return text.replace(/\r\n?/g, '\n');
}

// ---------------------------------------------------------------------------
// 1. Protect what must never change
// ---------------------------------------------------------------------------

function isErrorLine(line) {
  const t = line.trim();
  if (!t) return false;
  if (/^(?:[A-Za-z_]*Error|Error|ERROR|Exception|Traceback|FATAL|Fatal|panic:|npm ERR!|error\[|error:|ENOENT:|EACCES:|EPERM:|ECONNREFUSED:|ECONNRESET:|ETIMEDOUT:|ERR_[A-Z0-9_]+:|Caused by:|Uncaught\b)/.test(t)) {
    return true;
  }
  if (/^at\s+\S+.*:\d+(?::\d+)?\)?$/.test(t)) return true;
  return false;
}

function protectFencedBlocks(text, store) {
  const lines = text.split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const open = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(lines[i]);
    if (!open) {
      out.push(lines[i]);
      i += 1;
      continue;
    }
    const fence = open[1];
    const fenceChar = fence[0] === '`' ? '`' : '~';
    const close = new RegExp('^\\s{0,3}' + fenceChar + '{' + fence.length + ',}\\s*$');
    let j = i + 1;
    while (j < lines.length && !close.test(lines[j])) j += 1;
    const end = Math.min(j, lines.length - 1);
    out.push(store.put(lines.slice(i, end + 1).join('\n')));
    i = end + 1;
  }
  return out.join('\n');
}

function protectErrorLines(text, store) {
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim() || WHOLE_PLACEHOLDER_RE.test(line.trim())) continue;
    if (isErrorLine(line)) lines[i] = store.put(line);
  }
  return lines.join('\n');
}

function protectMatches(text, regex, store, stripTrailingPunctuation = false) {
  return text.replace(regex, (match) => {
    if (!match) return match;
    if (!stripTrailingPunctuation) return store.put(match);
    const trailing = /[.,;:!?]+$/.exec(match);
    const tail = trailing ? trailing[0] : '';
    const core = tail ? match.slice(0, -tail.length) : match;
    return core ? store.put(core) + tail : match;
  });
}

const INLINE_CODE_RE = /`+[^`\n]+`+/g;
const INLINE_ERROR_RE = /\b(?:[A-Za-z_]*Error|error|exception|warning|traceback|fatal)[ \t]*:[ \t]*[^\n]+/gi;
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"'`)\]]+/gi;
const WIN_SPACE_DIR_RE = /[A-Za-z]:[\\/](?:Program Files \(x86\)|Program Files|Documents and Settings)(?:[\\/][^\s"'<>|?*]+)+/g;
const WIN_PATH_RE = /[A-Za-z]:[\\/][^\s"'<>|?*]+|\\\\[^\s"'<>|?*]+(?:\\[^\s"'<>|?*]+)*/g;
const UNIX_PATH_RE = /(?<![\w:./])\/(?:[A-Za-z0-9_.@+-]+\/)+[A-Za-z0-9_.@+-]*/g;
const DOT_PATH_RE = /\.{1,2}[\\/][A-Za-z0-9_.@+-]+(?:[\\/][A-Za-z0-9_.@+-]+)*/g;
const REL_PATH_RE = /(?<![\w/])(?:[A-Za-z0-9_.@-]+[\\/])+[A-Za-z0-9_.@-]+(?:[\\/][A-Za-z0-9_.@-]+)*/g;
// Bare file names, dotted product names (Node.js) and domains (example.com).
const DOTTED_NAME_RE = /(?<![\w/\\])(?:[A-Za-z0-9_-]+\.[A-Za-z][A-Za-z0-9]{0,11}|\.(?:env|gitignore|gitattributes|editorconfig|npmrc|nvmrc)|(?:Dockerfile|Makefile|README|LICENSE|CHANGELOG))(?![A-Za-z0-9_])/gi;
const CURLY_DOUBLE_RE = /“[^”\n]*”/g;
const DOUBLE_QUOTED_RE = /"(?:[^"\\\n]|\\.)*"/g;
const CURLY_SINGLE_RE = /‘[^’\n]*’/g;
const SINGLE_QUOTED_RE = /(?<![A-Za-z0-9])'(?:[^'\\\n]|\\.)*'(?![A-Za-z0-9])/g;
const NUMBER_RE = /\d+(?:[.,:]\d+)*/g;

function extractProtected(normalized, store) {
  let s = protectFencedBlocks(normalized, store);
  s = protectErrorLines(s, store);
  s = protectMatches(s, INLINE_ERROR_RE, store);
  s = protectMatches(s, INLINE_CODE_RE, store);
  s = protectMatches(s, URL_RE, store, true);
  s = protectMatches(s, WIN_SPACE_DIR_RE, store, true);
  s = protectMatches(s, WIN_PATH_RE, store, true);
  s = protectMatches(s, UNIX_PATH_RE, store, true);
  s = protectMatches(s, DOT_PATH_RE, store, true);
  s = protectMatches(s, REL_PATH_RE, store, true);
  s = protectMatches(s, DOTTED_NAME_RE, store);
  s = protectMatches(s, CURLY_DOUBLE_RE, store);
  s = protectMatches(s, DOUBLE_QUOTED_RE, store);
  s = protectMatches(s, CURLY_SINGLE_RE, store);
  s = protectMatches(s, SINGLE_QUOTED_RE, store);
  s = protectMatches(s, NUMBER_RE, store);
  return s;
}

/**
 * Every protected snippet in a prompt, expanded to its real text.
 * Used to check an optional smart-mode rewrite. Returns null for unsafe input.
 */
export function protectedSnippets(text) {
  if (typeof text !== 'string' || PUA_RE.test(text)) return null;
  const store = createStore();
  extractProtected(normalizeText(text), store);
  return [...new Set(store.spans.map((span) => expandSpan(span, store.spans)))];
}

/**
 * True only when a model rewrite is shorter, cuts no more than 40%, and keeps
 * exactly the same set of protected snippets as the original prompt.
 */
export function isSafeSmartRewrite(original, candidate) {
  if (typeof original !== 'string' || typeof candidate !== 'string') return false;
  const before = protectedSnippets(original);
  const after = protectedSnippets(candidate);
  if (!before || !after || before.length !== after.length) return false;
  const afterSet = new Set(after);
  for (const snippet of before) {
    if (!afterSet.has(snippet)) return false;
  }
  const withoutFence = candidate.trim();
  if (!withoutFence) return false;
  if (withoutFence.length >= original.length) return false;
  const ratio = (original.length - withoutFence.length) / original.length;
  if (ratio > MAX_REMOVAL_RATIO + 1e-12) return false;
  if (/^\s*```/.test(withoutFence) && !/^\s*```/.test(original)) return false;
  return true;
}

// ---------------------------------------------------------------------------
// 2. Filler rules (English only; other languages pass through unchanged)
// ---------------------------------------------------------------------------

const GREETING_RE = /^(?:(?:hi|hello|hey)(?:[ \t]*[,!.:\-–—]?[ \t]*(?:claude|there|ai|assistant))?|good[ \t]+(?:morning|afternoon|evening)(?:[ \t]*[,!.:\-–—]?[ \t]*(?:claude|there))?|dear[ \t]+(?:claude|assistant))(?=[\s,!.:\-–—]|$)[ \t]*[,!.:\-–—]*[ \t]*/i;

const THANKS_CORE = '(?:thanks|thank you)\\b(?:[ \\t]+(?:so|very)[ \\t]+much|[ \\t]+a[ \\t]+lot)?(?:[ \\t]+in[ \\t]+advance)?(?:[ \\t]+for[ \\t]+your[ \\t]+(?:help|assistance|time))?(?:[ \\t]+in[ \\t]+advance)?';
const APPRECIATION_CORE = '(?:i[ \\t]+(?:really[ \\t]+)?appreciate[ \\t]+(?:it|your[ \\t]+(?:help|time|assistance))|(?:i[\'’]d|i[ \\t]+would)[ \\t]+appreciate[ \\t]+(?:it|your[ \\t]+(?:help|time|assistance)))';
const POLITE_TAIL = '(?:[ \\t]*[,!.:;\\-–—]+[ \\t]*|[ \\t]+(?=\\S)|[ \\t]*$)';
const START_THANKS_RE = new RegExp('^' + THANKS_CORE + '(?![ \\t]+to\\b)' + POLITE_TAIL, 'i');
const START_APPRECIATION_RE = new RegExp('^' + APPRECIATION_CORE + POLITE_TAIL, 'i');
const START_DISCOURSE_RE = /^(?:sure|certainly|of course|okay|ok|alright|got it|understood|as you know|to be honest|to be frank|in my opinion|as far as i know)[ \t]*[,!.:;\-–—]+[ \t]*/i;

const TRAILING_POLITE_RE = new RegExp(
  '(?:[ \\t]*,[ \\t\\n]*|[ \\t\\n]+)(?:' +
    THANKS_CORE +
    '(?![ \\t]+to\\b)|many[ \\t]+thanks\\b(?:[ \\t]+in[ \\t]+advance)?|' +
    APPRECIATION_CORE +
    '|looking[ \\t]+forward[ \\t]+to[ \\t]+(?:your[ \\t]+(?:reply|response|help)|hearing[ \\t]+from[ \\t]+you)\\b)' +
    '(?:[ \\t]*[,!.:;\\-–—]*[ \\t]*[.!?…]*)?[ \\t]*$',
  'i',
);

const REQUEST_OPENERS = [
  'i[ \\t]+was[ \\t]+(?:just[ \\t]+)?wondering[ \\t]+(?:if|whether)[ \\t]+you[ \\t]+(?:could|can|would|will|might)[ \\t]+(?:(?:please|kindly|possibly)[ \\t]+)?',
  'i[ \\t]+am[ \\t]+(?:just[ \\t]+)?wondering[ \\t]+(?:if|whether)[ \\t]+you[ \\t]+(?:could|can|would|will|might)[ \\t]+(?:(?:please|kindly|possibly)[ \\t]+)?',
  'i[\'’]m[ \\t]+(?:just[ \\t]+)?wondering[ \\t]+(?:if|whether)[ \\t]+you[ \\t]+(?:could|can|would|will|might)[ \\t]+(?:(?:please|kindly|possibly)[ \\t]+)?',
  'i[ \\t]+was[ \\t]+(?:just[ \\t]+)?hoping[ \\t]+(?:that[ \\t]+)?you[ \\t]+(?:could|can|would|will)[ \\t]+(?:(?:please|kindly|possibly)[ \\t]+)?',
  'i[ \\t]+would[ \\t]+appreciate[ \\t]+it[ \\t]+if[ \\t]+you[ \\t]+(?:could|can|would)[ \\t]+(?:(?:please|kindly|possibly)[ \\t]+)?',
  '(?:would|will)[ \\t]+you[ \\t]+be[ \\t]+able[ \\t]+to[ \\t]+(?:(?:please|kindly)[ \\t]+)?',
  '(?:i[ \\t]+just[ \\t]+wanted|i[ \\t]+wanted|i[ \\t]+just[ \\t]+want|i[ \\t]+want|i[ \\t]+just[ \\t]+need|i[ \\t]+need|i[\'’]d[ \\t]+like|i[ \\t]+would[ \\t]+like)[ \\t]+you[ \\t]+to[ \\t]+',
  '(?:i[ \\t]+just[ \\t]+wanted|i[ \\t]+wanted|i[ \\t]+just[ \\t]+want|i[ \\t]+want|i[ \\t]+just[ \\t]+need|i[ \\t]+need)[ \\t]+to[ \\t]+(?:ask|request)[ \\t]+you[ \\t]+to[ \\t]+',
  '(?:i[ \\t]+just[ \\t]+wanted|i[ \\t]+wanted|i[ \\t]+just[ \\t]+want|i[ \\t]+want|i[ \\t]+just[ \\t]+need|i[ \\t]+need)[ \\t]+to[ \\t]+(?:ask|request)[ \\t]+(?:you[ \\t]+)?(?:a[ \\t]+quick[ \\t]+)?(?:question|favor)[ \\t]*[:,;.\\-–—]*[ \\t]*',
  '(?:could|can|would|will)[ \\t]+you[ \\t]+(?:(?:please|kindly|possibly)[ \\t]+)?',
  'i[ \\t]+have[ \\t]+a[ \\t]+(?:quick[ \\t]+)?(?:question|request|favor)(?:[ \\t]+for[ \\t]+you)?[ \\t]*[:,;.\\-–—]*[ \\t]*',
];

const WORDY_REPLACEMENTS = [
  ['in[ \\t]+order[ \\t]+to', 'to'],
  ['so[ \\t]+as[ \\t]+to', 'to'],
  ['due[ \\t]+to[ \\t]+the[ \\t]+fact[ \\t]+that', 'because'],
  ['owing[ \\t]+to[ \\t]+the[ \\t]+fact[ \\t]+that', 'because'],
  ['because[ \\t]+of[ \\t]+the[ \\t]+fact[ \\t]+that', 'because'],
  ['in[ \\t]+spite[ \\t]+of[ \\t]+the[ \\t]+fact[ \\t]+that', 'although'],
  ['despite[ \\t]+the[ \\t]+fact[ \\t]+that', 'although'],
  ['at[ \\t]+this[ \\t]+point[ \\t]+in[ \\t]+time', 'now'],
  ['at[ \\t]+the[ \\t]+present[ \\t]+time', 'now'],
  ['in[ \\t]+the[ \\t]+event[ \\t]+that', 'if'],
  ['for[ \\t]+the[ \\t]+purpose[ \\t]+of', 'for'],
  ['a[ \\t]+large[ \\t]+number[ \\t]+of', 'many'],
  ['a[ \\t]+small[ \\t]+number[ \\t]+of', 'a few'],
  ['the[ \\t]+majority[ \\t]+of', 'most'],
  ['make[ \\t]+use[ \\t]+of', 'use'],
  ['take[ \\t]+into[ \\t]+consideration', 'consider'],
  ['has[ \\t]+the[ \\t]+ability[ \\t]+to', 'can'],
  ['have[ \\t]+the[ \\t]+ability[ \\t]+to', 'can'],
  ['is[ \\t]+able[ \\t]+to', 'can'],
  ['are[ \\t]+able[ \\t]+to', 'can'],
  ['with[ \\t]+regard[ \\t]+to', 'about'],
  ['with[ \\t]+respect[ \\t]+to', 'about'],
  ['make[ \\t]+sure[ \\t]+that', 'ensure'],
  ['whether[ \\t]+or[ \\t]+not', 'whether'],
  ['each[ \\t]+and[ \\t]+every', 'every'],
  ['first[ \\t]+and[ \\t]+foremost', 'first'],
  ['prior[ \\t]+to', 'before'],
  ['subsequent[ \\t]+to', 'after'],
  ['on[ \\t]+a[ \\t]+regular[ \\t]+basis', 'regularly'],
  ['on[ \\t]+a[ \\t]+daily[ \\t]+basis', 'daily'],
];

// These clauses carry no requirement of their own. The clause after them stays.
const REMOVED_PHRASES_FULL = [
  'please[ \\t]+note[ \\t]+that',
  'please[ \\t]+keep[ \\t]+in[ \\t]+mind[ \\t]+that',
  'please[ \\t]+be[ \\t]+aware[ \\t]+that',
  'it[ \\t]+is[ \\t]+important[ \\t]+to[ \\t]+note[ \\t]+that',
  'it[ \\t]+is[ \\t]+worth[ \\t]+noting[ \\t]+that',
  'it[ \\t]+should[ \\t]+be[ \\t]+noted[ \\t]+that',
  'i[ \\t]+would[ \\t]+like[ \\t]+to[ \\t]+point[ \\t]+out[ \\t]+that',
  'for[ \\t]+your[ \\t]+information[ \\t]*,?',
  'just[ \\t]+so[ \\t]+you[ \\t]+know[ \\t]*,?',
  'just[ \\t]+to[ \\t]+be[ \\t]+clear[ \\t]*,?',
  'just[ \\t]+for[ \\t]+clarity[ \\t]*,?',
  'if[ \\t]+that[ \\t]+makes[ \\t]+sense[ \\t]*,?',
  'if[ \\t]+you[ \\t]+know[ \\t]+what[ \\t]+i[ \\t]+mean[ \\t]*,?',
];

const JUST_VERBS = 'make|do|fix|update|change|add|remove|delete|create|write|give|tell|show|check|run|use|keep|put|set|move|rename|replace|refactor|clean|help|need|want|wonder|wanted|asking|ask|confirm|verify|ensure|review|read|look|send|build|test|install|open|edit|try|go|start|stop|finish|complete|adjust|modify|improve|simplify|shorten|explain|list|find|get|take|turn|copy|paste|call|print|return|reply|answer|choose|pick|apply|follow|implement|design|rewrite|generate|provide|include|drop|ignore|continue|proceed';

const FILLER_SOURCES = [
  '(?:basically|actually|literally|honestly|essentially)[ \\t]*,?',
  'i[ \\t]+(?:just[ \\t]+)?(?:think|believe|guess|suppose)(?:[ \\t]+that)?',
  'just(?=[ \\t]+(?:' + JUST_VERBS + ')\\b)',
];

function matchCase(sample, replacement) {
  const letters = sample.replace(/[^A-Za-z]/g, '');
  if (letters && letters === letters.toUpperCase()) return replacement.toUpperCase();
  const first = sample[0];
  if (first && first === first.toUpperCase() && first !== first.toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

/**
 * Remove a regex source wherever it occurs. At the start of the text, a line
 * or a sentence, the next lowercase letter is capitalized so the result reads
 * normally. This helper and the regex sources never cross a newline.
 */
function removePattern(text, source, { sentenceStart = true } = {}) {
  let s = text;
  if (sentenceStart) {
    const atStart = new RegExp('(^|[.!?][ \\t]+|\\n)(?:' + source + ')[ \\t]*([a-z])', 'gi');
    s = s.replace(atStart, (match, before, first) => before + first.toUpperCase());
  }
  const anywhere = new RegExp('(?:' + source + ')[ \\t]*', 'gi');
  return s.replace(anywhere, '');
}

function stripLeading(text) {
  let s = text;
  let capitalizeFirst = false;
  for (let n = 0; n < 12; n += 1) {
    s = s.replace(/^[ \t\n]+/, '');
    let changed = false;
    for (const regex of [GREETING_RE, START_THANKS_RE, START_APPRECIATION_RE, START_DISCOURSE_RE]) {
      const match = regex.exec(s);
      if (match && match[0].length > 0) {
        const rest = s.slice(match[0].length);
        if (rest.trim()) {
          s = rest;
          capitalizeFirst = true;
          changed = true;
          break;
        }
      }
    }
    if (!changed) break;
  }
  return { text: s, capitalizeFirst };
}

function stripTrailing(text) {
  let s = text.replace(/[ \t\n]+$/, '');
  for (let n = 0; n < 6; n += 1) {
    const match = TRAILING_POLITE_RE.exec(s);
    if (!match || match.index === 0) break;
    const before = s.slice(0, match.index).replace(/[ \t\n]+$/, '');
    if (!before) break;
    s = before;
  }
  return s;
}

// ---------------------------------------------------------------------------
// 3. Whitespace, repeated lines and repeated sentences
// ---------------------------------------------------------------------------

function tidyLine(line) {
  let s = line.replace(/[ \t]+/g, ' ').trim();
  s = s.replace(/[ \t]+([,.;:!?])/g, '$1');
  s = s.replace(/,([ \t]*[.!?])/g, '$1');
  s = s.replace(/([.!?])[ \t]*,/g, '$1');
  s = s.replace(/,[ \t]*,+/g, ',');
  s = s.replace(/^[ \t]*[,;:][ \t]*/, '');
  s = s.replace(/[ \t]*[,;][ \t]*$/, '');
  s = s.replace(/\([ \t]+/g, '(').replace(/[ \t]+\)/g, ')');
  s = s.replace(/\([ \t]*\)/g, '');
  return s.trim();
}

function dedupeSentencesInLine(line) {
  if (!/[.!?][ \t]/.test(line)) return line;
  const parts = line.split(/(?<=[.!?])[ \t]+/);
  const seen = new Set();
  const kept = [];
  for (const part of parts) {
    const key = part.trim();
    if (key.length >= 8) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    kept.push(part);
  }
  return kept.join(' ');
}

function postProcess(text, full) {
  let lines = text.split('\n').map(tidyLine);

  if (full) {
    const seenLines = new Set();
    const kept = [];
    for (const line of lines) {
      if (!line) {
        kept.push('');
        continue;
      }
      // A whole-line placeholder is a code block or an error line: keep it.
      if (WHOLE_PLACEHOLDER_RE.test(line)) {
        kept.push(line);
        continue;
      }
      const deduped = dedupeSentencesInLine(line);
      if (seenLines.has(deduped)) continue;
      seenLines.add(deduped);
      kept.push(deduped);
    }
    lines = kept;
  }

  const out = [];
  for (const line of lines) {
    if (line === '') {
      if (out.length > 0 && out[out.length - 1] !== '') out.push('');
    } else {
      out.push(line);
    }
  }
  while (out.length > 0 && out[out.length - 1] === '') out.pop();
  return out.join('\n');
}

// ---------------------------------------------------------------------------
// 4. Passes and the public API
// ---------------------------------------------------------------------------

function removeFillers(text, store) {
  // "not just X" and "only just X" are constraints, not filler.
  let s = text.replace(/\b(?:not|only)[ \t]+just\b/gi, (match) => store.put(match));
  for (const source of FILLER_SOURCES) {
    s = removePattern(s, source);
  }
  return s;
}

function compressProtected(extracted, store, full) {
  let s = extracted;

  if (full) {
    for (const [source, replacement] of WORDY_REPLACEMENTS) {
      const regex = new RegExp('\\b(?:' + source + ')\\b', 'gi');
      s = s.replace(regex, (match) => matchCase(match, replacement));
    }
    s = removePattern(s, REMOVED_PHRASES_FULL.join('|'));
  }

  // Remove fillers once before the request openers, so "I was basically
  // wondering if you could" still matches, and once after, to catch fillers
  // that the removed opener or greeting uncovered.
  if (full) s = removeFillers(s, store);

  for (const source of REQUEST_OPENERS) {
    s = removePattern(s, source);
  }

  const lead = stripLeading(s);
  s = lead.text;

  // "please" and "kindly" are pure politeness. The requirement after them stays.
  s = removePattern(s, '(?:please|kindly),?');

  if (full) s = removeFillers(s, store);

  s = stripTrailing(s);
  let out = postProcess(s, full);
  if (lead.capitalizeFirst && /^[a-z]/.test(out)) {
    out = out[0].toUpperCase() + out.slice(1);
  }
  return out;
}

function runPass(normalized, mode) {
  const full = mode === 'full';
  const store = createStore();
  const extracted = extractProtected(normalized, store);
  const transformed = compressProtected(extracted, store, full);
  const snippets = [...new Set(store.spans.map((span) => expandSpan(span, store.spans)))];
  const candidate = restore(transformed, store.spans);

  if (!candidate || PUA_RE.test(candidate)) return null;
  for (const snippet of snippets) {
    if (!candidate.includes(snippet)) return null;
  }
  return candidate;
}

/**
 * Why a prompt is left alone, or null when it can be shortened.
 */
export function skipReason(text) {
  if (typeof text !== 'string') return 'not-text';
  const trimmed = text.trim();
  if (!trimmed) return 'empty';
  if (trimmed.startsWith('/')) return 'slash-command';
  if (trimmed.length < SMALL_PROMPT_CHARS) return 'short';
  if (PUA_RE.test(text)) return 'private-use-characters';
  return null;
}

function unchanged(original, reason) {
  const length = typeof original === 'string' ? original.length : 0;
  return {
    text: original,
    changed: false,
    originalChars: length,
    trimmedChars: length,
    savedChars: 0,
    removedRatio: 0,
    pass: null,
    reason,
  };
}

function trimmedResult(original, candidate, pass, reason = null) {
  const savedChars = original.length - candidate.length;
  return {
    text: candidate,
    changed: savedChars > 0,
    originalChars: original.length,
    trimmedChars: candidate.length,
    savedChars,
    removedRatio: savedChars / original.length,
    pass,
    reason,
  };
}

/**
 * Shrink a prompt with rules only.
 *
 * Result: { text, changed, originalChars, trimmedChars, savedChars,
 *           removedRatio, pass: 'full' | 'mild' | null, reason }
 *
 * - Prompts under 200 characters and anything starting with "/" are untouched.
 * - The full pass runs first. If it removes more than 40% of the characters,
 *   the mild pass runs. If that also removes more than 40%, the original is
 *   returned. The output is never more than 40% shorter than the input.
 */
export function shrinkPrompt(text) {
  const skip = skipReason(text);
  if (skip) return unchanged(text, skip);

  const original = text;
  const normalized = normalizeText(original);
  const full = runPass(normalized, 'full');

  if (full !== null) {
    if (full.length >= original.length) return unchanged(original, 'unchanged');
    const fullRatio = (original.length - full.length) / original.length;
    if (fullRatio <= MAX_REMOVAL_RATIO + 1e-12) {
      return trimmedResult(original, full, 'full');
    }
  }

  const mild = runPass(normalized, 'mild');
  if (mild !== null) {
    const mildRatio = (original.length - mild.length) / original.length;
    if (mild.length < original.length && mildRatio <= MAX_REMOVAL_RATIO + 1e-12) {
      return trimmedResult(original, mild, 'mild', full === null ? 'full-pass-rejected' : 'full-pass-too-aggressive');
    }
    if (mildRatio > MAX_REMOVAL_RATIO + 1e-12) {
      return unchanged(original, 'reduction-too-large');
    }
    if (full === null) return unchanged(original, 'mild-pass-rejected');
    return unchanged(original, full.length >= original.length ? 'unchanged' : 'reduction-too-large');
  }

  return unchanged(original, full === null ? 'pass-rejected' : 'reduction-too-large');
}
