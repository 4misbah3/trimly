# Trimly

You type a long prompt into Claude Code. It starts with "Hello Claude, I was wondering if you could please..." and ends with "Thank you in advance!" Every word of that politeness goes to Claude, costs tokens, and does not change the task. Trimly takes that padding out before Claude reads the prompt, and keeps every requirement exactly as you wrote it.

**Before (596 characters):**

> Hello Claude, I was wondering if you could please help me with a small task for my website project. Basically, I need you to update the header on the home page, just make it blue, and keep the footer white. Please make sure that the page still works on mobile, and do not change the navigation links or the logo. Also, I would like you to add a short note under the header that says "Welcome back" and keep the existing sign-in button where it is. It is important to note that the page must load in under two seconds and must work in Chrome, Edge, and Firefox. Thank you in advance for your help!

**After (416 characters, 30.2% smaller):**

> Help me with a small task for my website project. Update the header on the home page, make it blue, and keep the footer white. Ensure the page still works on mobile, and do not change the navigation links or the logo. Also, add a short note under the header that says "Welcome back" and keep the existing sign-in button where it is. The page must load in under two seconds and must work in Chrome, Edge, and Firefox.

That cut is 180 characters. The task, the quote, the numbers and the browser names are all still there. Claude reads the shorter prompt, and the shorter prompt is what your session history shows.

## What Trimly does

- **Automatic shortening.** When you press Enter, a Claude Code hook replaces your prompt with a shorter one before Claude reads it. Nothing to type or run.
- **Rule mode by default.** Trimly removes greetings, politeness, filler and hedging ("please", "I was wondering if you could", "basically", "just"), exact repeated lines or sentences, and extra whitespace. It runs offline. It needs no API key and no extra model call.
- **Optional smart mode.** If you turn it on and set an API key, a small, cheap model rewrites the prompt with the same rules. It is off by default.
- **Protected items.** Trimly never changes code blocks, inline code, file paths, URLs, commands, numbers, version numbers, quoted strings, error messages, or product names. It checks that every protected item is still in the result after the cut.
- **40% cap.** If a cut would remove more than 40% of the characters, Trimly tries a milder cut. If that is still over 40%, it sends your original prompt.
- **Fail-safe to the original.** If smart mode fails, times out, or returns an unsafe answer, the original prompt is sent. If the hook crashes or the module does not load, the original prompt is sent. You see no Trimly error either way.
- **Nothing dropped.** Trimly does not answer, summarize, reorder, or rewrite requirements. It removes only padding and exact duplicates.
- **Fallback command.** `/trimly:shorten <text>` asks Claude to compress the text before doing the task. Use it if automatic mode is not available.
- **Stats.** A small local log counts the characters saved. See totals with `/trimly:stats` or `node scripts/stats.mjs`.

Trimly shortens your prompt only. It does not change Claude Code's own instructions, tool output, or `CLAUDE.md`.

## How it works

1. You type a prompt and press Enter.
2. Trimly's hook runs at `prompt.submit`, before Claude receives the prompt.
3. Trimly skips the prompt if it has fewer than 200 characters (after trimming leading and trailing spaces) or if it starts with `/`. Slash commands go straight to Claude.
4. In rule mode (the default), Trimly hides protected items behind placeholders, then removes greetings, politeness, filler, hedging, wordy phrases, exact repeated lines or sentences, and extra whitespace.
5. Trimly puts the protected items back and checks that each one is still present. If the check fails, the original prompt is sent.
6. If the full cut removes more than 40% of the characters, Trimly runs a milder pass that removes only greetings, request openers, direct politeness, closing thanks, and extra whitespace. If that cut is also over 40%, Trimly sends the original prompt.
7. If smart mode is on and `TRIMLY_API_KEY` is set, Trimly sends the prompt to the model in your config file with a strict system prompt and a 5-second timeout (at most). It accepts the answer only if it is shorter, cuts no more than 40%, and keeps exactly the same protected items. On any failure, Trimly sends the original prompt and does not fall back to the rule cut. If smart mode is on but no key is set, Trimly uses rule mode.
8. The shorter text goes to Claude. The transcript and prompt history show the shorter text.
9. If stats are on, Trimly appends one line with the time, character counts, and mode. It stores no prompt text and no API key.

In one line:

```text
your prompt -> skip checks (short? starts with /?) -> rule cut or smart rewrite -> 40% and protected-item checks -> original or shorter prompt -> Claude
```

## Requirements

- **Claude Code v2.1.287 or later** for automatic mode. Trimly was built and validated with Claude Code **v2.1.358**. Run `claude --version` to check, and `claude update` to update.
- **Node.js 18 or later** only for `/trimly:stats`, `scripts/stats.mjs`, `scripts/trimly.mjs`, and the tests. Automatic mode and `/trimly:shorten` do **not** need Node.js; Claude Code runs the hook itself.
- **Git** only if you use the GitHub marketplace install below (Claude Code clones the repo with Git). The download-and-unzip install needs no Git.

## Install

The plugin source is in the [`trimly/`](trimly/) folder of this repository. The repository root has a `.claude-plugin/marketplace.json` catalog that points to it. That lets Claude Code install the plugin straight from GitHub, or from a copy you download.

### Step 1: Install Claude Code (skip if you already have it)

#### Windows

1. Open **PowerShell**. Press the Windows key, type `PowerShell`, and press Enter.
2. Paste this command and press Enter:

   ```powershell
   irm https://claude.ai/install.ps1 | iex
   ```

   The installer shows little or no progress while it downloads. Wait for it to finish.
3. Close PowerShell, open a new PowerShell window, and check the version:

   ```powershell
   claude --version
   ```

   You should see a version number such as `2.1.358 (Claude Code)`. If it is below `2.1.287`, run `claude update`.
4. Start Claude Code once and sign in:

   ```powershell
   claude
   ```

   Follow the sign-in steps on screen, then type `/exit` to leave.

#### macOS

1. Open **Terminal** (press `Cmd + Space`, type `Terminal`, press Enter).
2. Paste this command and press Enter:

   ```bash
   curl -fsSL https://claude.ai/install.sh | bash
   ```

3. Close Terminal, open a new Terminal window, and check the version:

   ```bash
   claude --version
   ```

   If it is below `2.1.287`, run `claude update`.
4. Start Claude Code once and sign in:

   ```bash
   claude
   ```

   Follow the sign-in steps on screen, then type `/exit` to leave.

#### Linux

1. Open a terminal.
2. Paste this command and press Enter:

   ```bash
   curl -fsSL https://claude.ai/install.sh | bash
   ```

   Claude Code supports Ubuntu 20.04 or later, Debian 10 or later, and Alpine Linux 3.19 or later.
3. Close the terminal, open a new one, and check the version:

   ```bash
   claude --version
   ```

   If it is below `2.1.287`, run `claude update`.
4. Start Claude Code once and sign in:

   ```bash
   claude
   ```

   Follow the sign-in steps on screen, then type `/exit` to leave.

If the terminal says `claude` is not recognized or not found, close the window, open a new one, and try again. If it still fails, restart the computer.

### Step 2: Install Trimly

Use **one** of the two ways below.

#### Way A: Install from GitHub (needs Git)

Run these commands in PowerShell (Windows) or in your terminal (macOS and Linux):

```bash
claude plugin marketplace add 4misbah3/trimly
claude plugin install trimly@trimly
claude plugin list
```

- `marketplace add 4misbah3/trimly` clones the public repository and reads its catalog.
- `install trimly@trimly` installs the plugin named `trimly` from the catalog named `trimly`.
- `list` should show `trimly@trimly`, version `1.0.0`, and `Status: enabled`.

If `git` is missing, use Way B instead.

#### Way B: Download, unzip and install from a folder (no Git)

**Windows (PowerShell):**

```powershell
Invoke-WebRequest -Uri "https://github.com/4misbah3/trimly/archive/refs/heads/main.zip" -OutFile "$env:USERPROFILE\Downloads\trimly.zip"
Expand-Archive -Path "$env:USERPROFILE\Downloads\trimly.zip" -DestinationPath "$env:USERPROFILE" -Force
cd "$env:USERPROFILE\trimly-main"
claude plugin marketplace add "$PWD"
claude plugin install trimly@trimly
claude plugin list
```

**macOS and Linux (terminal):**

```bash
curl -fsSL -o ~/Downloads/trimly.zip https://github.com/4misbah3/trimly/archive/refs/heads/main.zip
unzip -o ~/Downloads/trimly.zip -d ~
cd ~/trimly-main
claude plugin marketplace add "$PWD"
claude plugin install trimly@trimly
claude plugin list
```

If `unzip` is not installed on Linux, install it with your package manager (for example `sudo apt install unzip`), or unzip the file with your file manager.

**With the mouse (any system):** open <https://github.com/4misbah3/trimly>, select **Code > Download ZIP**, and extract it. The extracted folder is named `trimly-main` and holds `README.md`, `USAGE.md`, `trimly/`, and `.claude-plugin/`. Windows: right-click the zip, select **Extract All...**, set the destination to `C:\Users\<YourName>`, then run:

```powershell
cd "$env:USERPROFILE\trimly-main"
claude plugin marketplace add "$PWD"
claude plugin install trimly@trimly
claude plugin list
```

The plugin itself is the `trimly` folder inside `trimly-main`. You can check it with:

```bash
claude plugin validate "<path-to-trimly-main>/trimly"
```

The last line should say `Validation passed`. The only warning it may show is the optional plugin icon.

Do not move or delete the extracted `trimly-main` folder after you install from it. The catalog points to it. If you move it, remove the catalog and add it again from the new path.

### Step 3: Reload and confirm

The plugin is loaded when you start a new Claude Code session. To reload without restarting, open Claude Code in any project and run:

```text
/reload-plugins
```

Then run:

```text
/plugin
```

Look for a line like `1 mod active · trimly`, or `mods active` with `trimly` in the list. That line means automatic mode is loaded. `claude plugin details trimly` lists the two skills (`shorten` and `stats`), but it does not list mods; use `/plugin` for that.

If automatic mode does not load on your Claude Code version, `/trimly:shorten` still works as a fallback. See [Troubleshooting](#troubleshooting).

### Step 4: Try it

Start Claude Code in any project:

```bash
claude
```

Paste this prompt (it is longer than 200 characters) and press Enter:

```text
Hello Claude, I was wondering if you could please help me with a small task for my website project. Basically, I need you to update the header on the home page, just make it blue, and keep the footer white. Please make sure that the page still works on mobile, and do not change the navigation links or the logo. Also, I would like you to add a short note under the header that says "Welcome back" and keep the existing sign-in button where it is. It is important to note that the page must load in under two seconds and must work in Chrome, Edge, and Firefox. Thank you in advance for your help!
```

The message shown in the conversation should be the shortened version:

```text
Help me with a small task for my website project. Update the header on the home page, make it blue, and keep the footer white. Ensure the page still works on mobile, and do not change the navigation links or the logo. Also, add a short note under the header that says "Welcome back" and keep the existing sign-in button where it is. The page must load in under two seconds and must work in Chrome, Edge, and Firefox.
```

A prompt that starts with `/` is not changed by the hook. For example, `/trimly:shorten please fix the header` goes to the skill.

To test the fallback skill, type this in Claude Code:

```text
/trimly:shorten Hello Claude, I was wondering if you could please update the header on the home page. Make it blue and keep the footer white. Please make sure that the page still works on mobile, and keep every existing test passing. Thank you in advance!
```

Claude should print a `Trimly prompt:` heading, show the shorter text, and then do the task. This path costs Claude output tokens for the shorter text, so use it as a fallback. Automatic mode is cheaper.

## Optional: Node.js for stats, scripts and tests

Automatic mode and `/trimly:shorten` do **not** use Node.js. Install **Node.js 18 or later** only if you want `/trimly:stats`, the scripts in `trimly/scripts/`, or the tests.

- **Windows:** install the LTS version from <https://nodejs.org>, or run `winget install OpenJS.NodeJS.LTS` in PowerShell. Close and reopen PowerShell.
- **macOS:** install the LTS version from <https://nodejs.org>, or run `brew install node` if you use Homebrew.
- **Linux:** install Node.js 18 or later from <https://nodejs.org> or your package manager.

Check it:

```bash
node --version
```

### Check stats

After Trimly trims at least one prompt, it writes a line to the stats log. In Claude Code, run:

```text
/trimly:stats
```

Or run the script yourself from the `trimly` plugin folder:

```bash
cd "<path-to-trimly-main>/trimly"
node scripts/stats.mjs
```

On Windows the plugin folder is usually `C:\Users\<YourName>\trimly-main\trimly`, so:

```powershell
cd "$env:USERPROFILE\trimly-main\trimly"
node scripts\stats.mjs
```

### Test the rules offline

From the `trimly` plugin folder:

```bash
node scripts/trimly.mjs "Please fix the header on the home page. Just make it blue and keep the footer white. Make sure that the page still works on mobile and do not change the navigation links or the logo. Thank you in advance!"
```

The shortened text goes to standard output. A summary line goes to standard error, for example `Trimly: 204 -> 162 characters (20.6% saved, full pass)`.

For a long prompt, save it in a UTF-8 text file and run:

```bash
node scripts/trimly.mjs --file ./my-prompt.txt
```

### Run the test suite

From the `trimly` plugin folder:

```bash
node --test
```

You should see **21 passing tests** and **0 failures**. The suite has no network calls. It checks the shrinker (messy prompt, protected code and paths, short prompt, slash command, repeated lines, repeated sentences, whitespace, 40% fallback, another language, smart-rewrite checks) and the hook (automatic mode, pass-through cases, smart mode with a fake server, fail-safe fallback, stats).

`npm test` runs the same command.

## Smart mode (optional, off by default)

Rule mode works offline. Smart mode sends your prompt to a small, cheap model and asks it to cut only words. It is **off by default**.

### Default provider and model

| Setting | Default |
| --- | --- |
| Provider | OpenRouter (<https://openrouter.ai>) |
| API style | OpenAI-compatible chat completions: `POST <baseUrl>/chat/completions` |
| Base URL | `https://openrouter.ai/api/v1` |
| Model | `openai/gpt-4o-mini` |
| API key variable | `TRIMLY_API_KEY` |
| Request timeout | 5000 ms (1000 to 5000 ms; larger or smaller values are clamped) |
| Config file (Windows) | `C:\Users\<YourName>\.trimly\config.json` |
| Config file (macOS and Linux) | `~/.trimly/config.json` |

`openai/gpt-4o-mini` is a small, low-cost model. OpenRouter lists other models too, such as `openai/gpt-5-nano`. You can change the base URL and model in the config file. Any provider that accepts OpenAI-style chat completions, a Bearer token, and the `max_tokens` field can be used. Examples:

- OpenRouter: `"baseUrl": "https://openrouter.ai/api/v1"`, `"model": "openai/gpt-4o-mini"`
- OpenAI: `"baseUrl": "https://api.openai.com/v1"`, `"model": "gpt-4o-mini"`

The base URL must use `https://`. Plain `http://` is allowed only for `localhost`, `127.0.0.1`, or `::1`. It must not contain a user name, password, query string, or `#` fragment.

### Turn smart mode on

1. **Get an API key.** For OpenRouter, sign in at <https://openrouter.ai>, open <https://openrouter.ai/keys>, create a key, and add a small amount of credit. Copy the key. Treat it like a password and do not share it.

2. **Set the `TRIMLY_API_KEY` environment variable.**

   **Windows (PowerShell):**

   ```powershell
   setx TRIMLY_API_KEY "your-openrouter-key"
   ```

   `setx` saves the value for your Windows user. It does **not** change the current window. Close every PowerShell and Claude Code window, then open a new PowerShell and check that the value is present without printing it:

   ```powershell
   if ($env:TRIMLY_API_KEY) { "key is set" } else { "key is missing" }
   ```

   For a one-time test, use `$env:TRIMLY_API_KEY = "your-openrouter-key"` and start `claude` from the same PowerShell window. The key is gone when that window closes.

   **macOS (zsh, the default shell):**

   ```bash
   echo 'export TRIMLY_API_KEY="your-openrouter-key"' >> ~/.zshrc
   source ~/.zshrc
   ```

   **Linux (bash):**

   ```bash
   echo 'export TRIMLY_API_KEY="your-openrouter-key"' >> ~/.bashrc
   source ~/.bashrc
   ```

   Check it without printing the key:

   ```bash
   if [ -n "$TRIMLY_API_KEY" ]; then echo "key is set"; else echo "key is missing"; fi
   ```

   Restart Claude Code after you change the environment variable. A new value is read in a new session.

3. **Create the config file.**

   Use this content:

   ```json
   {
     "smart": true,
     "baseUrl": "https://openrouter.ai/api/v1",
     "model": "openai/gpt-4o-mini",
     "timeoutMs": 5000,
     "stats": true
   }
   ```

   Do not put the API key in this file.

   **Windows (PowerShell):**

   ```powershell
   New-Item -ItemType Directory -Force "$env:USERPROFILE\.trimly" | Out-Null
   notepad "$env:USERPROFILE\.trimly\config.json"
   ```

   **macOS and Linux:**

   ```bash
   mkdir -p ~/.trimly
   nano ~/.trimly/config.json
   ```

   In `nano`, paste the JSON, then press `Ctrl + O`, press Enter to save, and press `Ctrl + X` to exit.

   You can also copy `trimly/config.example.json` from the plugin folder to that location and change `"smart"` from `false` to `true`.

4. **Start Claude Code and send a long prompt.** Trimly reads the config file on every prompt it handles, so a change to `smart`, `baseUrl`, `model`, `timeoutMs`, or `stats` applies to the next prompt. A change to `TRIMLY_API_KEY` needs a new session.

### What happens when smart mode fails

If smart mode is on and a key is set, Trimly sends your original prompt unchanged when:

- the API call fails or returns an error status;
- the call takes longer than the timeout (at most 5 seconds);
- the reply is empty or is not valid JSON;
- the reply is longer than your prompt, cuts more than 40%, or misses or adds any protected item (a code block, path, URL, number, quoted string, error message, and so on).

In those cases Trimly does **not** use the rule-based cut; it sends your original prompt. If smart mode is on but no key is found, Trimly uses rule mode.

The API key is sent only in the `Authorization` header to the base URL in your config. It is never written to the stats log or printed in the transcript. In smart mode your prompt text **is** sent to that provider, so do not use smart mode for prompts you cannot share with that provider.

### Turn smart mode off

Edit the config file and set `"smart": false`, or delete the file. The next prompt uses rule mode.

- **Windows:**

  ```powershell
  Remove-Item "$env:USERPROFILE\.trimly\config.json"
  [Environment]::SetEnvironmentVariable("TRIMLY_API_KEY", $null, "User")
  ```

- **macOS:** delete `~/.trimly/config.json`, and remove the `export TRIMLY_API_KEY=...` line from `~/.zshrc`. Then run `source ~/.zshrc`.
- **Linux:** delete `~/.trimly/config.json`, and remove the `export TRIMLY_API_KEY=...` line from `~/.bashrc`. Then run `source ~/.bashrc`.

Close and reopen Claude Code after removing the key.

## Config options

The config file is optional. It lives at `C:\Users\<YourName>\.trimly\config.json` on Windows and `~/.trimly/config.json` on macOS and Linux. If the file is missing or is not valid JSON, Trimly uses the defaults (rule mode, stats on).

| Key | Type | Default | What it does |
| --- | --- | --- | --- |
| `smart` | boolean | `false` | Set to `true` to use smart mode when `TRIMLY_API_KEY` is set. Any other value means rule mode. |
| `baseUrl` | string | `https://openrouter.ai/api/v1` | Base URL for an OpenAI-compatible chat completions API. Must be `https://`, or `http://` only for `localhost`, `127.0.0.1`, or `::1`. Trimly adds `/chat/completions`, unless the URL already ends with `/chat/completions`. |
| `model` | string | `openai/gpt-4o-mini` | Model name sent to the provider. Up to 200 characters. |
| `timeoutMs` | number | `5000` | Request timeout in milliseconds. Values below 1000 become 1000; values above 5000 become 5000. Decimals are rounded down. |
| `stats` | boolean | `true` | Set to `false` to stop writing the local stats log. |

The API key is read only from the `TRIMLY_API_KEY` environment variable, never from the config file. Leading and trailing spaces are trimmed.

## Commands

### Inside Claude Code

| Command | What it does |
| --- | --- |
| *(just type a prompt)* | Automatic mode shortens prompts of 200 characters or more before Claude reads them. |
| `/trimly:shorten <text>` | Compress `<text>` before doing the task. Fallback for automatic mode. Prints `Trimly prompt:` and then does the task. |
| `/trimly:stats` | Show totals from the stats log. Needs Node.js 18+. |
| `/reload-plugins` | Reload installed plugins after an install or update. |
| `/plugin` | Open the plugin screen. Check for `mods active` and `trimly` here. |

### In PowerShell or a terminal

| Command | What it does |
| --- | --- |
| `claude --version` | Show the Claude Code version. Automatic mode needs v2.1.287 or later. |
| `claude update` | Update Claude Code. |
| `claude plugin marketplace add 4misbah3/trimly` | Add the Trimly catalog from GitHub. |
| `claude plugin marketplace add "<path-to-trimly-main>"` | Add the catalog from a downloaded copy. |
| `claude plugin install trimly@trimly` | Install Trimly. |
| `claude plugin list` | Check that `trimly@trimly` is enabled. |
| `claude plugin details trimly` | Show the skills and their always-on cost. Mods are shown in `/plugin`, not here. |
| `claude plugin validate "<path>/trimly"` | Check the plugin files. |
| `claude plugin uninstall trimly@trimly` | Uninstall Trimly. |
| `claude plugin marketplace remove trimly` | Remove the catalog. |
| `claude --plugin-dir "<path>/trimly"` | Try Trimly for one session without installing it. |

### In the `trimly` plugin folder (needs Node.js 18+)

| Command | What it does |
| --- | --- |
| `node scripts/trimly.mjs "text"` | Run the rule shrinker offline on a prompt. |
| `node scripts/trimly.mjs --file prompt.txt` | Run the rule shrinker on a UTF-8 text file. |
| `node scripts/stats.mjs` | Print totals from the stats log. |
| `node --test` | Run the test suite (21 tests, no network). |
| `npm test` | Same as `node --test`. |

## Stats and privacy

Stats are on by default and are small. After Trimly shortens a prompt, it adds one line to `C:\Users\<YourName>\.trimly\stats.jsonl` on Windows or `~/.trimly/stats.jsonl` on macOS and Linux:

```json
{"ts":"2026-12-27T10:00:00.000Z","originalChars":596,"trimmedChars":416,"savedChars":180,"mode":"rules"}
```

It stores only the time, character counts, and mode (`rules` or `smart`). It does not store your prompt text or your API key. The log keeps the newest 500 lines. Skipped prompts, slash commands, and prompts that no rule can shorten are not logged.

- Turn stats off: set `"stats": false` in the config file.
- Clear stats: delete `stats.jsonl` in the `.trimly` folder.
- See totals: `/trimly:stats` inside Claude Code, or `node scripts/stats.mjs` in the plugin folder.
- You can also open the log in a text editor. Each line is one trimmed prompt.

## Uninstall

First uninstall the plugin and remove the catalog (PowerShell or terminal):

```bash
claude plugin uninstall trimly@trimly
claude plugin marketplace remove trimly
```

If you used Way B (download and unzip), you can now delete the `trimly-main` folder.

Optional: remove the config, stats, and API key.

**Windows (PowerShell):**

```powershell
Remove-Item -Recurse -Force "$env:USERPROFILE\.trimly" -ErrorAction SilentlyContinue
[Environment]::SetEnvironmentVariable("TRIMLY_API_KEY", $null, "User")
```

**macOS and Linux:**

```bash
rm -rf ~/.trimly
```

Then remove the `export TRIMLY_API_KEY=...` line from `~/.zshrc` (macOS) or `~/.bashrc` (Linux).

After uninstalling, start a new Claude Code session or run `/reload-plugins`.

## Troubleshooting

**Automatic mode does not shorten my prompt.**

Check these in order:

1. Run `claude --version`. Automatic mode needs v2.1.287 or later. Run `claude update` if it is older.
2. Run `/plugin` in Claude Code and look for `mods active` with `trimly` in the list. If Trimly is not there, the mod did not load. Run `claude plugin validate "<path>/trimly"` in PowerShell or a terminal.
3. Your prompt must be at least 200 characters after trimming leading and trailing spaces, and must not start with `/`.
4. Mods do not run with `--safe-mode` or `--bare`, when `disableAllHooks` is set in Claude Code settings, in some organization-managed setups, or when Anthropic's rollout switch is off. They also do not run in a Desktop app WSL session.
5. Look at the stats log (`C:\Users\<YourName>\.trimly\stats.jsonl` on Windows, `~/.trimly/stats.jsonl` on macOS and Linux). If a new line appeared, the hook ran. If the prompt was sent unchanged, it was either shorter than 200 characters, a slash command, unchanged by the rules, or over the safe cut limit.
6. If automatic mode is not available on your version, use `/trimly:shorten <text>`.

**`claude` is not recognized or not found.**

Open a new terminal window. If that does not help, restart the computer so the PATH updates.

**`4misbah3/trimly` cannot be added as a marketplace.**

Way A needs Git. Check with `git --version`. If Git is missing, install it from <https://git-scm.com/downloads> or use Way B (download and unzip). If the repo was added before but the downloaded folder moved, remove the catalog with `claude plugin marketplace remove trimly` and add it again from the new path.

**`/trimly:shorten` or `/trimly:stats` does not appear.**

Run `claude plugin list` and check that `trimly@trimly` is enabled. Inside Claude Code, run `/plugin` and check the Installed tab. If you added the catalog from a folder that you later moved, remove and re-add it:

```bash
claude plugin marketplace remove trimly
claude plugin marketplace add "<path-to-trimly-main>"
claude plugin install trimly@trimly
```

**The `trimly` folder inside a download has a different path.**

Way B downloads a folder named `trimly-main`. The plugin inside it is named `trimly`. Do not run the marketplace command inside the inner `trimly` folder; run it in `trimly-main` (the folder that holds `.claude-plugin`, `trimly/`, and this README), unless you want the local catalog named `trimly-local` instead. If you use the inner folder, the install command is `claude plugin install trimly@trimly-local`.

**Smart mode does nothing.**

Check the key in the **same window** that started Claude Code. `setx` on Windows and edits to `~/.zshrc` or `~/.bashrc` only affect new windows. Check that the config file is valid JSON (commas and quotes matter) and that `"smart"` is `true`. Check that the provider account has credit. If smart mode fails, Trimly sends your original prompt without showing an error. Remember that smart mode only applies to prompts of 200 characters or more that do not start with `/`.

**`/trimly:stats` says Node.js is missing.**

Install Node.js 18 or later from <https://nodejs.org>, reopen the terminal, and start a new Claude Code session. Or open the stats log in a text editor and add the numbers yourself.

**I see a long error line in my prompt and some filler after it was not removed.**

Trimly protects the rest of a line after an error label such as `Error:` so the error message stays exactly as written. Filler on that line may stay. Move the error to its own line or put it in quotes if you want the rest of the sentence shortened.

## Limits and design notes

- **Mods are new.** The mods API and `prompt.submit` replacement are documented for Claude Code v2.1.287 and later. This plugin was validated with Claude Code **v2.1.358**. On an older version, the module does not load, the original prompt goes through, and no Trimly error appears.
- **40% maximum cut.** A full pass removes greetings, politeness, fillers, hedging, wordy phrases, exact repeated lines, exact repeated sentences on the same line, and extra whitespace. If that removes more than 40% of the characters, a mild pass runs. The mild pass removes only greetings, request openers, direct politeness such as "please" and "kindly", trailing thanks, and extra whitespace. If the mild pass also removes more than 40%, the original is sent. Prompts made mostly of repeated lines or filler therefore get a smaller cut than the full pass could make.
- **English rules only.** Other languages are not translated or rewritten. They only get whitespace cleanup and exact repeated-sentence or repeated-line removal. Exact duplicate sentences are removed only inside the same line, so a repeated "Click Save." in two different steps is not dropped.
- **Ambiguous words are protected.** "just the main page", "just a test", "just enough", "not just", and "only just" keep "just". "Thanks to ..." is not treated as a closing thanks.
- **Error labels protect the rest of the line.** A trailing `please` after an inline error may remain. A fenced code block or a line that starts with an error is kept whole.
- **Not a semantic rewriter in rule mode.** Rule mode does not understand meaning; it removes a fixed list of filler words and exact duplicates. It never renames or edits the remaining content. Smart mode can cut more wording, but it is checked against protected items and the 40% limit.
- **The fallback skill uses Claude tokens.** `/trimly:shorten` makes Claude print the shorter prompt and then do the task, so it costs output tokens. Automatic mode does not.
- **The skill descriptions add a small always-on cost.** `claude plugin details trimly` estimates about 69 tokens per session for the two skill descriptions (`shorten` and `stats`). Rule-mode shortening itself adds no tokens. The savings come from shorter prompts. You can remove the `trimly/skills/stats` folder if you do not want `/trimly:stats` and want to cut that always-on cost.
- **No dependencies.** The plugin has no npm packages. The hook uses only the mods API. Node.js is only for the tests, `scripts/trimly.mjs`, and `scripts/stats.mjs`.
- **Not tested against a live smart-mode provider.** The request shape and all failure branches were tested with a fake HTTP response. No real API key was available during the build. Start with the default OpenRouter URL and `openai/gpt-4o-mini`, and check that your first smart-mode prompt still has every requirement.
- **Windows commands were not run on a real Windows machine.** The Windows steps follow Claude Code's official setup, plugin, and mods docs, checked on 2026-12-27 and 2026-12-28. The rule shrinker, hook, and CLI were tested on Linux.

## Repository layout

```text
.
├── .claude-plugin/
│   └── marketplace.json     GitHub catalog (plugin "trimly" from ./trimly)
├── trimly/                  plugin source
│   ├── .claude-plugin/
│   │   ├── plugin.json      plugin manifest (name, version, description, author)
│   │   └── marketplace.json local catalog named "trimly-local"
│   ├── hooks/
│   │   ├── hooks.json       points Claude Code at the hooks module
│   │   ├── register.js      prompt.submit hook, config, smart mode, stats
│   │   └── shrinker.js      pure rule-based shrinker and smart-rewrite guard
│   ├── skills/
│   │   ├── shorten/SKILL.md /trimly:shorten fallback
│   │   └── stats/SKILL.md   /trimly:stats command
│   ├── scripts/
│   │   ├── trimly.mjs       offline shrinker CLI
│   │   └── stats.mjs        print totals from the stats log
│   ├── tests/
│   │   ├── shrinker.test.mjs 11 shrinker tests
│   │   └── hooks.test.mjs    10 hook tests
│   ├── config.example.json  copy to ~/.trimly/config.json and set "smart": true
│   └── package.json         "type": "module" and npm test script
├── README.md                this guide
└── USAGE.md                 short usage note
```

## Checks done and what was not tested

- `node --test`: **21 passed, 0 failed**. Smart mode was tested with fake HTTP replies only, not a live provider.
- `claude plugin validate .` with Claude Code **v2.1.358** (on a Linux machine): passed. It lists `prompt.submit`, the `.catch` handler, and calls to `$.env.get`, `$.fs.read`, `$.fs.write`, and `$.http.fetch`.
- Local marketplace add, install `trimly@trimly-local`, list, and uninstall with Claude Code v2.1.358: passed.
- Native `claude plugin test` on a temporary copy with Claude Code v2.1.358: 2 passed, 0 failed. It fired `prompt.submit` through the real engine with fake config and file calls.
- GitHub install with Claude Code v2.1.358 on a Linux machine (isolated profile, not signed in to Claude): `claude plugin marketplace add 4misbah3/trimly`, `claude plugin install trimly@trimly`, `claude plugin list`, `claude plugin uninstall trimly@trimly`, and `claude plugin marketplace remove trimly` all passed. The 21 tests also passed on a fresh download of the repository.
- **Not tested:** a live smart-mode API call, a signed-in interactive Claude Code session, and the steps on a real Windows or macOS machine.

Sources for the Claude Code behavior used here: <https://code.claude.com/docs/en/plugins/mods/create>, <https://code.claude.com/docs/en/plugins/mods/events>, <https://code.claude.com/docs/en/plugins/install>, <https://code.claude.com/docs/en/setup>.
