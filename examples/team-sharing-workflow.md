# Team sharing workflow

Build the CLI once before exporting or importing:

```bash
npm run build:cli
```

Assume the shared pack already exists locally as:

- `profiles/team-pack/react-team.json`
- `profiles/team-pack/next-team.json`
- `profiles/team-pack/vite-team.json`

## 1. Maintainer exports shareable DevTools lists

```bash
node dist/cli/index.js export-devtools --profile profiles/team-pack/react-team.json --out shared/react-team.devtools.txt
node dist/cli/index.js export-devtools --profile profiles/team-pack/next-team.json --out shared/next-team.devtools.txt
node dist/cli/index.js export-devtools --profile profiles/team-pack/vite-team.json --out shared/vite-team.devtools.txt
```

Artifacts produced:

- `shared/react-team.devtools.txt` - shareable plain-text DevTools filter list for the React profile.
- `shared/next-team.devtools.txt` - shareable plain-text DevTools filter list for the Next.js profile.
- `shared/vite-team.devtools.txt` - shareable plain-text DevTools filter list for the Vite profile.

Each `.devtools.txt` file contains comment headers when the source JSON has them (`# name:`, `# description:`, and optionally `# source:`), followed by one regex filter per line. Example shape:

```txt
# name: react-team
# description: Shared React console filters
# source: team-pack/v1

/^Download the React DevTools for a better development experience:/
/^Warning: ReactDOM\.render is no longer supported in React 18\./
```

## 2. Teammate imports the shared files back into JSON profiles

```bash
node dist/cli/index.js import-devtools --input shared/react-team.devtools.txt --name react-team --out profiles/local/react-team.json
node dist/cli/index.js import-devtools --input shared/next-team.devtools.txt --name next-team --out profiles/local/next-team.json
node dist/cli/index.js import-devtools --input shared/vite-team.devtools.txt --name vite-team --out profiles/local/vite-team.json
```

Artifacts produced:

- `profiles/local/react-team.json` - teammate-local CLI profile rebuilt from `shared/react-team.devtools.txt`.
- `profiles/local/next-team.json` - teammate-local CLI profile rebuilt from `shared/next-team.devtools.txt`.
- `profiles/local/vite-team.json` - teammate-local CLI profile rebuilt from `shared/vite-team.devtools.txt`.

Roundtrip expectations for each imported JSON file:

- `version` is `"1"`.
- `metadata.name` is the exact `--name` value used at import time.
- `metadata.description` comes from the shared file's `# description:` header when present.
- `metadata.source` comes from `# source:` when present; otherwise it becomes `"imported"`.
- The regex expressions from the `.devtools.txt` file are preserved, but the imported rules are normalized for DevTools imports: `action: "drop"` and `methods: ["log"]`.

In this flow, the `.devtools.txt` files are the teammate-shareable artifacts, and the `.json` files are the teammate's local CLI-ready copies reconstructed from them.
