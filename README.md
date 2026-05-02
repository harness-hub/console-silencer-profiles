# Console Silencer Profiles

Your dev console is usually loud long before it is useful.

Vite HMR banners, React migration warnings, Next.js startup chatter, and repeated cache/worker logs bury the line you actually care about. **Console Silencer Profiles** turns that repeatable noise into explicit filter rules you can generate from logs, validate as JSON, share with your team, and apply in a browser extension.

**Before**

```txt
[vite] hmr update /src/App.tsx?t=1715054401
[vite] hmr update /src/App.tsx?t=1715054428
[vite] hmr update /src/App.tsx?t=1715054499
cache miss for request 550e8400-e29b-41d4-a716-446655440000 build deadbeef after 12ms
worker shard=4 heartbeat seq=101 token=ab12cd34
```

**After**

```txt
rules_generated=3 estimated_noise_lines_matched=9
```

The MVP ships four connected pieces:

- **CLI generation** with `generate`, which clusters repeated log lines and generalizes numbers, hex strings, and UUIDs into regex rules.
- **DevTools bridge** with `import-devtools` and `export-devtools`, so profiles can round-trip between JSON and newline-delimited DevTools filter expressions.
- **Browser extension runtime** that applies `drop`, `dim`, and `tag` actions to `console.log|warn|error|info|debug` on live pages.
- **Team-shareable profiles** stored in-repo under `profiles/`, with schema-backed validation and built-in `react`, `next`, and `vite` presets.

## What is implemented today

- `generate --input --output [--preset react|next|vite] [--min-count N]`
- `import-devtools --input --name --out`
- `export-devtools --profile --out`
- JSON schema validation for profile shape, plus regex compilation checks before a profile is accepted
- Built-in presets for common React, Next.js, and Vite development noise
- Runtime rule actions: `drop`, `dim`, `tag`
- Extension popup controls for enable/disable, preset switching, JSON import, and JSON export refresh
- Storage that prefers browser sync storage and falls back to local storage when sync is unavailable
- Deterministic demo artifacts in `examples/demo-output/`

## Architecture

| Piece | Location | What it does |
| --- | --- | --- |
| CLI | `src/cli/` | Parses commands, validates flags, and runs `generate`, `import-devtools`, and `export-devtools`. |
| Core profile logic | `src/core/` | Generates regex rules, normalizes profiles, validates schema, compiles regexes, and converts DevTools filter lists. |
| Presets | `src/presets/` | Built-in `react`, `next`, and `vite` rule sets reused by the CLI. |
| Schema | `schemas/filter-profile.schema.json` | Defines profile version `1`, required fields, allowed methods, allowed actions, and metadata/rule constraints. |
| Extension | `extension/src/` | Background worker stores state, popup edits state, content script mirrors state into the page, and runtime filter wraps console methods. |
| Shared profiles | `profiles/` | Repo-stored JSON profiles such as `react-team.json`, `next-team.json`, and `vite-team.json`. |

The profile format is intentionally small:

```json
{
  "version": "1",
  "metadata": {
    "name": "React Team Dev Noise",
    "description": "Shared React development profile"
  },
  "rules": [
    {
      "id": "react-team.devtools-prompt",
      "pattern": "^Download the React DevTools for a better development experience:",
      "flags": "",
      "methods": ["log", "info"],
      "action": "drop",
      "tags": ["react", "devtools", "noise"]
    }
  ]
}
```

## Quickstart

This repo is local-first. All examples below use the built files directly instead of assuming a global install.

```bash
npm ci
npm run build
```

Generate a profile from repeated log lines:

```bash
node dist/cli/index.js generate \
  --input fixtures/logs/sample-observed.log \
  --output profiles/generated.sample.json \
  --preset react \
  --min-count 2
```

Export a profile to a DevTools-style filter list:

```bash
node dist/cli/index.js export-devtools \
  --profile profiles/generated.sample.json \
  --out profiles/generated-devtools.txt
```

Import a DevTools-style filter list back into profile JSON:

```bash
node dist/cli/index.js import-devtools \
  --input profiles/generated-devtools.txt \
  --name team-roundtrip \
  --out profiles/imported.json
```

Useful help output:

```bash
node dist/cli/index.js help
node dist/cli/index.js help generate
```

## Demo walkthrough

Run the full happy path:

```bash
npm run demo
```

Expected output:

```txt
rules_generated=3 estimated_noise_lines_matched=9
```

What `npm run demo` actually does:

1. Builds the CLI.
2. Generates a profile from `fixtures/logs/demo-input.log`.
3. Exports that profile to a DevTools filter list.
4. Imports the filter list back into JSON.
5. Re-runs the flow to verify deterministic artifacts.

Artifacts written by the demo:

- `examples/demo-output/generated.profile.json`
- `examples/demo-output/generated-devtools.txt`
- `examples/demo-output/imported.profile.json`

The demo input is deliberately simple and repeatable:

```txt
[vite] hmr update /src/App.tsx?t=1715054401
cache miss for request 550e8400-e29b-41d4-a716-446655440000 build deadbeef after 12ms
worker shard=4 heartbeat seq=101 token=ab12cd34
```

## Load the extension in Chrome or Edge

Build the extension first:

```bash
npm run build
```

Then load the unpacked build:

1. Open `chrome://extensions` or `edge://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Select `extension/dist`.

What the extension supports right now:

- Toggle filtering on or off
- Switch between built-in `react`, `next`, and `vite` presets
- Paste profile JSON into the popup and apply it immediately
- Refresh/export the current profile JSON from the popup
- Persist state in sync storage when available, otherwise local storage

Runtime flow:

1. The **background service worker** owns the active profile and enabled state.
2. The **content script** mirrors that state into the page as JSON.
3. The **runtime filter** wraps console methods at `document_start`.
4. Matching rules either **drop** the log, **dim** it with a marker, or **tag** it with a prefix.

## Team sharing

Use **JSON in the repo as the source of truth**, and export DevTools text only when someone needs a plain-text filter list.

Canonical shared profiles already live here:

- `profiles/react-team.json`
- `profiles/next-team.json`
- `profiles/vite-team.json`

Export one for sharing:

```bash
node dist/cli/index.js export-devtools \
  --profile profiles/react-team.json \
  --out shared/react-team.devtools.txt
```

That output is a newline-delimited filter list with optional metadata headers:

```txt
# name: React Team Dev Noise
# description: Shared React development profile that drops repeatable DevTools prompts, React 18 migration warnings, and strict-mode deprecation chatter.

/^Download the React DevTools for a better development experience:/
/^Warning: ReactDOM\.render is no longer supported in React 18\./
```

A teammate can then:

1. **Paste the repo JSON directly into the extension popup** to use the exact profile, including `drop|dim|tag`, multi-method rules, tags, framework, and notes.
2. **Import the shared DevTools text back into JSON** with the CLI:

```bash
node dist/cli/index.js import-devtools \
  --input shared/react-team.devtools.txt \
  --name react-team-roundtrip \
  --out profiles/local/react-team-roundtrip.json
```

Important detail: the DevTools text format only preserves regex expressions. On import, rules are normalized to `action: "drop"` and `methods: ["log"]`, because DevTools filters do not carry richer rule metadata.

## Testing

Local validation commands:

```bash
npm run build
npm run demo
npm run typecheck
npm test
python3 -m pytest tests/test_smoke.py
```

What the automated tests cover:

- generator stability and `--min-count` behavior
- preset registry behavior
- DevTools import/export round-tripping and malformed input diagnostics
- schema validation and regex validation
- extension storage behavior, including sync-to-local fallback

## CI

GitHub Actions is configured in `.github/workflows/ci.yml` and runs on every push and pull request.

Current CI steps:

```bash
npm ci
npm run build
npm test
```

## Limitations

- The extension popup imports **pasted JSON**, not files from disk.
- The popup exports **profile JSON**, not DevTools filter text.
- DevTools import/export intentionally loses richer rule metadata like `dim`, `tag`, extra console methods, tags, framework, and notes.
- Extension content scripts only target `http://*/*` and `https://*/*`.
- The preset picker only exposes the built-in `react`, `next`, and `vite` presets.
- This repo is an MVP scaffold, not a packaged browser-store release.

## Roadmap

- File-based import/export in the popup
- More built-in presets and broader framework coverage
- Stronger end-to-end extension tests
- Packaged release flow for Chrome/Edge distribution
- **Optional cloud sync** for team-managed profiles (explicitly deferred for now)

## Repo layout

```txt
src/                  CLI, generators, schema helpers, profile IO
extension/            Browser extension source and compiled dist output
profiles/             Shared JSON profiles for teams
fixtures/logs/        Sample observed logs used by CLI tests and demo
examples/demo-output/ Deterministic demo artifacts
tests/                Vitest suite plus a Python smoke test
```
