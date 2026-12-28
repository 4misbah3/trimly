# Trimly usage

- **Automatic:** type a normal prompt of 200 characters or more. Trimly shortens it before Claude reads it. The shortened text is what appears in the transcript and prompt history. Prompts under 200 characters and anything that starts with `/` are not changed.
- **Manual:** `/trimly:shorten <text>` asks Claude to compress the text first, then do the task. Use this on older Claude Code versions, or when automatic mode is off.
- **Stats:** `/trimly:stats` (needs Node.js 18+), or run `node scripts/stats.mjs` in the `trimly` plugin folder.
- **Offline test of the rules:** `node scripts/trimly.mjs "your long prompt"` or `node scripts/trimly.mjs --file prompt.txt`, in the `trimly` plugin folder.
- **Smart mode:** off by default. To turn it on, set the `TRIMLY_API_KEY` environment variable and create a config file with `"smart": true` at `C:\Users\<YourName>\.trimly\config.json` (Windows) or `~/.trimly/config.json` (macOS and Linux). See `README.md`.
- **Smart mode failure:** if the API call fails, times out after 5 seconds, or returns an unsafe rewrite, the original prompt is sent.
- **Install:** `claude plugin marketplace add 4misbah3/trimly`, then `claude plugin install trimly@trimly`, then `/reload-plugins` in Claude Code. Full steps for Windows, macOS, and Linux are in `README.md`.
