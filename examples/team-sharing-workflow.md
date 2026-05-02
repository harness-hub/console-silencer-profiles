# Team sharing workflow

Build the CLI once before exporting or importing:

```bash
npm run build:cli
```

## 1. Maintainer exports shareable DevTools lists

```bash
node dist/cli/index.js export-devtools --profile profiles/react-team.json --out shared/react-team.devtools.txt
node dist/cli/index.js export-devtools --profile profiles/next-team.json --out shared/next-team.devtools.txt
node dist/cli/index.js export-devtools --profile profiles/vite-team.json --out shared/vite-team.devtools.txt
```

Artifacts produced:

- `shared/react-team.devtools.txt` - shareable plain-text DevTools filter list exported from `profiles/react-team.json`.
- `shared/next-team.devtools.txt` - shareable plain-text DevTools filter list exported from `profiles/next-team.json`.
- `shared/vite-team.devtools.txt` - shareable plain-text DevTools filter list exported from `profiles/vite-team.json`.

Each `.devtools.txt` file contains the exported `# name:` and `# description:` headers from the source profile, followed by one regex filter per line. A `# source:` header appears only when the source JSON includes it. Example shape:

```txt
# name: react-team
# description: Shared React console filters
/^Download the React DevTools for a better development experience:/
/^Warning: ReactDOM\.render is no longer supported in React 18\./
```

## 2. Teammate imports the shared files back into JSON profiles

```bash
node dist/cli/index.js import-devtools --input shared/react-team.devtools.txt --name react-team-roundtrip --out profiles/local/react-team-roundtrip.json
node dist/cli/index.js import-devtools --input shared/next-team.devtools.txt --name next-team-roundtrip --out profiles/local/next-team-roundtrip.json
node dist/cli/index.js import-devtools --input shared/vite-team.devtools.txt --name vite-team-roundtrip --out profiles/local/vite-team-roundtrip.json
```

Artifacts produced:

- `profiles/local/react-team-roundtrip.json` - teammate-local CLI profile rebuilt from `shared/react-team.devtools.txt`.
- `profiles/local/next-team-roundtrip.json` - teammate-local CLI profile rebuilt from `shared/next-team.devtools.txt`.
- `profiles/local/vite-team-roundtrip.json` - teammate-local CLI profile rebuilt from `shared/vite-team.devtools.txt`.

Roundtrip expectations for each imported JSON file:

- `version` is `"1"`.
- `metadata.name` is the exact `--name` value used at import time (for example, `react-team-roundtrip`).
- `metadata.description` is copied from the shared file's `# description:` header when present.
- `metadata.source` comes from `# source:` when present; otherwise it becomes `"imported"`.
- The regex expressions from the `.devtools.txt` file are preserved, but the imported rules are normalized for DevTools imports: `action: "drop"` and `methods: ["log"]`.

In this flow, the `.devtools.txt` files are the teammate-shareable artifacts, and the `.json` files are the teammate's local CLI-ready copies reconstructed from them.
