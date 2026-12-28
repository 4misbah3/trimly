---
name: stats
description: Show how many characters Trimly has saved. Use only when the user runs /trimly:stats.
disable-model-invocation: true
---

Run this command with the Bash tool:

`node "${CLAUDE_PLUGIN_ROOT}/scripts/stats.mjs"`

Show the command output to the user as it is. Do not edit files and do not do any other task.

If the command fails because `node` is not found, tell the user: "Trimly stats need Node.js. Install it from https://nodejs.org, or open the log file `.trimly\\stats.jsonl` in your Windows user folder." Then stop.
