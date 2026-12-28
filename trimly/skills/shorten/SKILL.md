---
name: shorten
description: Compress the user's prompt with Trimly rules before doing the task. Use when the user runs /trimly:shorten, or when automatic prompt shortening is not available.
argument-hint: "<text to shorten>"
disable-model-invocation: true
---

The user wants this text compressed before you act on it:

$ARGUMENTS

If no text came after the command, ask the user to paste the text after `/trimly:shorten` and stop.

First, compress that text into a shorter prompt. Follow these rules exactly:

1. Remove only greetings ("Hi Claude", "Hello"), politeness ("please", "thank you", "I was wondering if you could", "I would like you to"), filler and hedging ("basically", "actually", "just", "I think"), and repetition. Collapse extra spaces and blank lines.
2. Keep every requirement, step, constraint and example. Never drop one.
3. Never change code blocks, inline code, file paths, URLs, commands, numbers, version numbers, quoted strings, error messages or product names. Copy them character for character.
4. Do not answer, explain, summarize, reorder or add anything.
5. Keep the user's language and the original structure (lines, lists, headings).
6. Leave the text unchanged if it is shorter than 200 characters or starts with `/`.
7. If the shortened prompt would be more than 40% shorter than the original, make a milder cut: remove only greetings, direct politeness such as "please", and extra whitespace. If that would still be more than 40% shorter, keep the original text.

Then:
- Print the heading `Trimly prompt:` on its own line.
- Print the compressed prompt exactly as it will be used. Do not wrap the whole prompt in a code fence.
- Carry out the task in the compressed prompt as the user's request. Do not ask for confirmation.
