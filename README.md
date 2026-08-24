# EnvDoctor

**Type-check your environment before your users do.**

EnvDoctor is an open-source, local-first CLI that discovers the environment variables your code uses, validates their values, detects configuration drift, and warns when sensitive configuration could be exposed to clients or logs.

```bash
git clone https://github.com/sif20023/EnvDoctor.git
cd EnvDoctor
npm install
npm run build
node dist/cli.js init
node dist/cli.js check
```

```
✖ ENV001  DATABASE_URL is required but missing
  Used by: src/db/client.ts:12
  Fix: add DATABASE_URL to your environment

✖ ENV003  PORT expected integer, got "not-a-number"
  Fix: set PORT to a valid number
```

No account required. Runs locally by default. Repository contents and environment values stay on your machine during normal checks.

[Get Started](#installation) · [Documentation](https://envdoctor.pages.dev/docs) · [GitHub](https://github.com/sif20023/EnvDoctor)

---

## Installation

### Install from source

```bash
git clone https://github.com/sif20023/EnvDoctor.git
cd EnvDoctor
npm install
npm run build
```

For development, link the CLI globally so `envdoctor` commands work anywhere:

```bash
npm link
```

Then use the commands directly:

```bash
envdoctor init
envdoctor check
envdoctor serve
```

Alternatively, run from the project directory without linking:

```bash
node dist/cli.js init
node dist/cli.js check
```

### Once published to npm

```bash
# Run without installing
npx envdoctor check

# Install globally
npm install -g envdoctor

# Install as a dev dependency
npm install -D envdoctor
```

---

## Quick Start

```bash
# Step 1: Generate a contract from your codebase
node dist/cli.js init

# Step 2: Validate your current environment
node dist/cli.js check

# Step 3: Launch the local web dashboard
node dist/cli.js serve
```

If you ran `npm link` during installation, replace `node dist/cli.js` with `envdoctor`.

The `init` command scans your source code, discovers which environment variables you use, infers their types from `.env.example` values, and writes an `envdoctor.yml` contract. Review it, commit it, and your team shares the same source of truth.

---

## Features

- **Code Discovery** — Scans source code for `process.env.X`, `import.meta.env.X`, and common framework access patterns. Finds what your app actually uses, not just what's in `.env` files.

- **Type Validation** — Checks string, integer, number, boolean, URL, JSON, enum, and port types. Catches type mismatches before they cause runtime errors.

- **Drift Detection** — Compares `.env`, `.env.example`, source code, and the environment contract. Finds inconsistencies between what's declared and what's actually set.

- **Actionable Fixes** — Every diagnostic includes the file and line where the variable is used, why it failed, and a concrete suggestion to fix it.

- **Secret Safety** — Sensitive values are redacted in all output. Ordinary non-secret values may be shown or safely summarized for diagnostics. No repository contents or environment values are uploaded during the default local workflow.

- **CI Ready** — `--ci` flag for stable exit codes. JSON and compact output formats for integrations. Works with any CI system that supports exit codes.

- **Optional Local Dashboard** — Run the dashboard locally with `envdoctor serve`; project files and environment values stay on your machine.

---

## Commands

### `envdoctor init`

Scans your codebase and generates an `envdoctor.yml` environment contract.

```bash
npx envdoctor init [root]
```

**What it does:**
1. Detects your project type (package.json, tsconfig.json)
2. Identifies the framework (Next.js, Express, NestJS, etc.)
3. Scans all `.ts`, `.tsx`, `.js`, `.jsx` files for env var reads
4. Infers types from `.env.example` values
5. Flags variables with secret-like names (`*_SECRET`, `*_KEY`, `*_TOKEN`)
6. Writes `envdoctor.yml` with all discovered variables

### `envdoctor check`

Validates the current environment against the contract.

```bash
npx envdoctor check [root] [options]
```

| Flag | Description |
|------|-------------|
| `--ci` | CI mode: compact output, stable exit codes |
| `--format json` or `--format=json` | Machine-readable JSON output |
| `--format compact` or `--format=compact` | Single-line summary format |
| `--no-color` | Disable colored output |

### `envdoctor explain <rule-id>`

Shows a detailed explanation of a specific diagnostic rule, including all findings that match it, where the variable is used, the contract definition, and how to fix it.

```bash
node dist/cli.js explain ENV003
```

### `envdoctor serve`

Launches the local web dashboard with a backend API.

```bash
node dist/cli.js serve [-p port]
```

- `http://localhost:3777` — Dashboard
- `http://localhost:3777/docs` — Documentation
- `http://localhost:3777/api/project` — API

### `envdoctor docs`

Opens the documentation in your browser.

```bash
node dist/cli.js docs
```

---

## Rules

Every diagnostic has a stable identifier, severity, explanation, and remediation.

| Rule | Category | Description | Severity |
|------|----------|-------------|----------|
| `ENV001` | Requiredness | Required variable is missing from the environment | Blocker |
| `ENV002` | Unused | Declared in contract but never referenced in source code | Warning |
| `ENV003` | Type | Value cannot be parsed as the declared type | Blocker |
| `ENV004` | Range | Value outside min/max, not in allowed enum, or fails pattern | Blocker |
| `ENV005` | Undeclared | Used in code but missing from the contract | Warning |
| `ENV006` | Example | Variable missing from .env.example | Warning |
| `ENV007` | Spelling | Possible misspelling relative to another declaration | Warning |
| `ENV008` | Empty | Required variable exists but has empty value | Blocker |
| `ENV009` | Exposure | Public variable appears to contain a credential | Blocker |
| `CFG001` | Consistency | Variable has incompatible declarations or conflicting configuration across files | Warning |

---

## Severity and Policy

Every rule has a default severity. You can override severity per-rule in the contract:

```yaml
policy:
  fail_on: blocker    # or "warning" to fail on warnings too
  overrides:
    ENV002: ignore    # suppress unused variable warnings
    ENV007: warning   # keep spelling as warning, not blocker
```

| Level | Effect |
|-------|--------|
| **blocker** | Fails the check (exit code 1) |
| **warning** | Reported but does not fail by default |
| **info** | Informational only |

---

## CI Integration

EnvDoctor works with any CI system that supports exit codes.

### GitHub Actions

```yaml
- name: Check environment contract
  run: npx envdoctor check --ci
  env:
    DATABASE_URL: ${{ secrets.DATABASE_URL }}
    API_KEY: ${{ secrets.API_KEY }}
    NODE_ENV: production
```

### Exit codes

| Code | Meaning |
|------|---------|
| `0` | All checks passed |
| `1` | Blockers found (or warnings if configured) |

In `--ci` mode, EnvDoctor produces compact, stable output. Sensitive values are redacted from diagnostics and logs.

---

## Environment Contract

The contract (`envdoctor.yml`) describes the configuration your application expects.

```yaml
version: 1
service: web
variables:
  DATABASE_URL:
    type: url
    required: true
    secret: true
    schemes: [postgres, postgresql]

  PORT:
    type: integer
    required: false
    default: 3000
    min: 1
    max: 65535

  NODE_ENV:
    type: enum
    required: true
    values: [development, test, staging, production]

  ENABLE_CACHE:
    type: boolean
    required: false
    default: false

  API_KEY:
    type: string
    required: true
    secret: true
    minLength: 20
```

### Supported types

| Type | Validates | Example |
|------|-----------|---------|
| `string` | Any text | `hello` |
| `integer` | Whole numbers | `3000` |
| `number` | Decimals allowed | `3.14` |
| `boolean` | true/false/yes/no/1/0 | `true` |
| `url` | Valid URL format | `https://example.com` |
| `json` | Valid JSON | `{"key":"val"}` |
| `enum` | One of allowed values | `development` |
| `port` | 1-65535 | `3000` |

### Variable options

| Option | Type | Description |
|--------|------|-------------|
| `type` | string | Data type |
| `required` | boolean | Whether the variable must be set |
| `secret` | boolean | Mark as sensitive (redacted in output) |
| `public` | boolean | Mark as client-facing (warns if secret-like) |
| `default` | any | Default value if not set |
| `values` | string[] | Allowed values (for enum type) |
| `schemes` | string[] | Allowed URL schemes (for url type) |
| `min` | number | Minimum value |
| `max` | number | Maximum value |
| `pattern` | string | Regex pattern to match |
| `minLength` | number | Minimum string length |

---

## Security Model

EnvDoctor is designed around the assumption that it will encounter secrets.

- **Sensitive values are redacted** — Output masks credentials (`sk-***ef`). Ordinary non-secret values may be shown for diagnostics.
- **Local-first** — EnvDoctor runs locally by default. Repository contents and environment values are not uploaded to a hosted service.
- **No telemetry** — Telemetry is opt-in only. Off by default.
- **CI-friendly** — Sensitive values are redacted from diagnostics and logs.

---

## Architecture

```
CLI (commander.js)
  → Discovery (source scanning, project detection)
  → Parsers (.env, YAML contracts)
  → Rules engine (built-in diagnostic rules)
  → Reporters (terminal, JSON, compact)
  → Server (Express API + local dashboard)
```

The scanner uses static source analysis with regex-based extraction for `process.env.X` and `import.meta.env.X` patterns. It falls back to heuristic matching for unsupported syntax and labels uncertain findings accordingly.

The web dashboard runs entirely on `localhost`. The Cloudflare Pages deployment hosts the static landing page and documentation only — no secrets are processed by the hosted version.

---

## Development

```bash
git clone https://github.com/sif20023/EnvDoctor.git
cd EnvDoctor
npm install
npm run build
npm run lint
```

Before opening a pull request, please:

1. Add or update tests for changed validation behavior
2. For changed rules, include a valid case, an invalid case, and tests for redaction or severity behavior
3. Run `npm run build` and `npm run lint` to verify

### Adding a rule

1. Add the rule definition and stable diagnostic code in `src/rules/index.ts`
2. Add fixtures for passing and failing values
3. Verify that sensitive values never appear in terminal, JSON, or CI output
4. Update the rules table in this README and in `src/web/docs.html`
5. Run the full build and lint commands

---

## License

MIT
