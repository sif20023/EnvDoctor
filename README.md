# EnvDoctor

**Type-check your environment before your users do.**

EnvDoctor is a local-first developer utility that verifies whether your application's configuration is complete, valid, safe, and consistent before it reaches runtime. It discovers which configuration variables your code actually reads, lets you define types and rules in a contract, and then checks every environment — local, CI, staging, production — for drift.

---

## The Problem

Configuration failures are expensive because they're invisible until the app starts, a specific code path executes, or a deployment behaves differently from a developer's machine. A typical failure looks like:

```
Application failed to start.
Error: undefined is not a valid URL
```

The developer then searches through configuration files, source code, deployment settings, and CI logs to determine whether the problem is a missing variable, an incorrect variable name, an empty value, a type conversion issue, or an environment-specific mismatch.

EnvDoctor replaces this investigation with a preflight report:

```
✖ ENV001  DATABASE_URL is required but missing
  Used by: src/db/client.ts:12
  Declared in: .env.example:4
  Severity: blocker
  Suggested fix: add DATABASE_URL to the current environment

⚠ ENV003  ENABLE_CACHE is declared as a Boolean but currently has the string value "false"
  Risk: this may be interpreted as truthy by your runtime
  Suggested fix: normalize the value with env.boolean("ENABLE_CACHE")
```

---

## Features

- **Code Discovery** — Scans source code for `process.env.X`, `import.meta.env.X`, and common framework access patterns. Finds what your app actually uses, not just what's in `.env` files.

- **Type Validation** — Checks string, integer, number, boolean, URL, JSON, enum, and port types. Catches type mismatches before they cause runtime errors.

- **Drift Detection** — Compares `.env`, `.env.example`, source code, and the environment contract. Finds inconsistencies between what's declared and what's actually set.

- **Actionable Fixes** — Every diagnostic includes the file and line where the variable is used, why it failed, and a concrete suggestion to fix it.

- **Secret Safety** — Never prints environment values in full. Masks credentials in all output — terminal, JSON, CI logs, and web dashboard. Local-first by default: nothing leaves your machine.

- **CI Ready** — `--ci` flag for stable exit codes. JSON and compact output formats for integrations. Works in GitHub Actions, GitLab CI, and any CI that supports exit codes.

- **Web Dashboard** — Full SPA with a backend API. Load any project, run checks from the browser, edit contracts, and get detailed explanations for every finding.

- **10 Built-in Rules** — Covering missing variables, type validation, range checks, naming drift, secret exposure, incomplete examples, and cross-file inconsistencies. All rules are configurable.

---

## Installation

### Run without installing

```bash
npx envdoctor check
```

### Install globally

```bash
npm install -g envdoctor
```

### Install as a dev dependency

```bash
npm install -D envdoctor
```

Then add scripts to your `package.json`:

```json
{
  "scripts": {
    "env:check": "envdoctor check",
    "env:init": "envdoctor init",
    "env:serve": "envdoctor serve"
  }
}
```

---

## Quick Start

```bash
# Step 1: Generate a contract from your codebase
npx envdoctor init

# Step 2: Validate your current environment
npx envdoctor check

# Step 3: Launch the web dashboard
npx envdoctor serve
```

The `init` command scans your source code, discovers which environment variables you use, infers their types from `.env.example` values, and writes an `envdoctor.yml` contract. Review it, commit it, and your team shares the same source of truth.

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

**Example output:**
```
Discovered 5 environment variables from source code.

5 high-confidence variables:
  + PORT (required)
  + DATABASE_URL (required)
  + API_KEY (required, secret)
  + ENABLE_CACHE (required)
  + NODE_ENV (required)

Contract written to ./envdoctor.yml
```

### `envdoctor check`

Validates the current environment against the contract.

```bash
npx envdoctor check [root] [options]
```

**Options:**

| Flag | Description |
|------|-------------|
| `--ci` | CI mode: compact output, stable exit codes |
| `--format json` | Machine-readable JSON output |
| `--format compact` | Single-line summary format |
| `--no-color` | Disable colored output |

**Example output:**
```
  ╭──────────────────────────────────────────────────────────────╮
  │  EnvDoctor  v0.1.0                                        │
  │  project: express                                             │
  │  env: local                                                    │
  ╰──────────────────────────────────────────────────────────────╯

  ✖ 2 blockers  ·  ⚠ 1 warning

  BLOCKERS

  ✖  ENV001  NODE_ENV is required but missing
       → add NODE_ENV to your .env file or environment

  ✖  ENV003  PORT: expected integer, got "no********er"
       → ensure PORT is a valid integer

  WARNINGS

  ⚠  CFG001  PORT differs between .env and .env.example
     → ensure PORT has consistent values or use a placeholder in .env.example

  ────────────────────────────────────────────────────────────────
  Exit code: 1  ·  2 blockers found
```

### `envdoctor explain <rule>`

Shows a detailed explanation of a specific diagnostic rule.

```bash
npx envdoctor explain ENV003
```

**Example output:**
```
  ✖  ENV003  BLOCKER

  PORT: expected integer, got "no********er"

  Variable
    PORT

  Location
    src/server.ts:5

  Current value
    no********er

  Example value
    3000

  How to fix
    ensure PORT is a valid integer
```

### `envdoctor serve`

Launches the full web app with a backend API.

```bash
npx envdoctor serve [-p port]
```

Opens three endpoints:
- `http://localhost:3777` — Dashboard
- `http://localhost:3777/docs` — Documentation
- `http://localhost:3777/api/project` — API

### `envdoctor web`

Launches the static web dashboard (no API, reads from a pre-generated JSON).

```bash
npx envdoctor web [-p port]
```

### `envdoctor docs`

Opens the documentation in your browser.

```bash
npx envdoctor docs
```

---

## Environment Contract

The contract (`envdoctor.yml`) is a versioned file that describes the configuration your application expects. It should be readable by humans and straightforward for tools to consume.

### Full example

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

  NEXT_PUBLIC_API_URL:
    type: url
    required: true
    public: true

  API_KEY:
    type: string
    required: true
    secret: true
    minLength: 20

  LOG_LEVEL:
    type: enum
    required: false
    default: info
    values: [debug, info, warn, error]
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
| `type` | string | Data type (see above) |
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
| `description` | string | Human-readable description |

---

## Rules

Every diagnostic has a stable identifier, severity, explanation, and remediation. The same rule works in the terminal, CI logs, pull requests, and the web dashboard.

| Rule | Category | Description | Default Severity |
|------|----------|-------------|-----------------|
| `ENV001` | Requiredness | Required variable is missing from the environment | Blocker |
| `ENV002` | Unused | Declared in contract but never referenced in source code | Warning |
| `ENV003` | Type | Value cannot be parsed as the declared type | Blocker |
| `ENV004` | Range | Value outside min/max, not in allowed enum, or fails pattern | Blocker |
| `ENV005` | Undeclared | Used in code but missing from the contract | Warning |
| `ENV006` | Example | Variable missing from .env.example | Warning |
| `ENV007` | Spelling | Possible misspelling relative to another declaration | Warning |
| `ENV008` | Empty | Required variable exists but has empty value | Blocker |
| `ENV009` | Exposure | Public variable appears to contain a credential | Blocker |
| `CFG001` | Consistency | Same variable has different values in .env vs .env.example | Warning |

---

## Severity and Policy

Every rule has a default severity. You can override severity per-rule in the contract:

```yaml
policy:
  fail_on: blocker    # or "warning" to fail on warnings too
  overrides:
    SEC001: warning   # downgrade secret detection to warning
    ENV002: ignore    # suppress unused variable warnings
```

| Level | Effect |
|-------|--------|
| **blocker** | Fails the check (exit code 1) |
| **warning** | Reported but does not fail by default |
| **info** | Informational only |

Setting `fail_on: warning` means any warning will cause exit code 1 in CI. Use this for strict enforcement.

---

## CI Integration

### GitHub Actions

```yaml
- name: Check environment contract
  run: npx envdoctor check --ci
  env:
    DATABASE_URL: ${{ secrets.DATABASE_URL }}
    API_KEY: ${{ secrets.API_KEY }}
    NODE_ENV: production
```

### GitLab CI

```yaml
env-check:
  script:
    - npx envdoctor check --ci
```

### Exit codes

| Code | Meaning |
|------|---------|
| `0` | All checks passed |
| `1` | Blockers found (or warnings if configured) |

In `--ci` mode, EnvDoctor produces compact, stable output and never prints secret values.

---

## Web Dashboard

The web dashboard is a full SPA with a backend API that makes every command work from the browser.

### Starting the server

```bash
npx envdoctor serve
```

### Dashboard features

- **Project loader** — Enter any project path to load it
- **Run Check** — Execute validation from the browser, see live results
- **Generate Contract** — Create `envdoctor.yml` from source code
- **Variables tab** — Table view of all discovered variables with status dots
- **Contract tab** — Editor to view and edit the YAML, save changes
- **Explain tab** — Click any diagnostic to get a detailed explanation with fix

### API endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/project` | Detect project, scan vars, return full status |
| `POST` | `/api/project` | Set active project directory |
| `POST` | `/api/init` | Generate contract from source code |
| `POST` | `/api/check` | Run full validation, return diagnostics |
| `POST` | `/api/explain` | Explain a specific rule with context |
| `GET` | `/api/contract` | Read raw contract YAML |
| `PUT` | `/api/contract` | Save contract edits |
| `GET` | `/api/variables` | List all vars with contract/env/example status |
| `GET` | `/api/scan` | Browse filesystem for project picker |

---

## Secret Redaction

EnvDoctor is designed around the assumption that it will encounter secrets. It follows these safety principles:

- **Never prints values** — All output masks sensitive data (`sk-***ef`)
- **Local-first** — Nothing leaves your machine during a normal scan
- **No telemetry** — Telemetry is opt-in only. Off by default
- **No raw cache** — Cached data uses fingerprints, not values
- **CI safe** — Secrets are masked in CI logs automatically

---

## Monorepo Support

For monorepos, create a separate contract per service:

```
packages/
  web/
    envdoctor.yml
    src/
  api/
    envdoctor.yml
    src/
  shared/
    envdoctor.yml
    src/
```

Run checks per service:

```bash
npx envdoctor check packages/web
npx envdoctor check packages/api
```

---

## Project Structure

```
EnvDoctor/
├── src/
│   ├── cli.ts                  # CLI entry point
│   ├── model/index.ts          # Core types (Contract, Diagnostic, etc.)
│   ├── discovery/index.ts      # Source code scanning, project detection
│   ├── parsers/
│   │   ├── dotenv.ts           # .env file parsing
│   │   └── contract.ts         # YAML contract loading/writing
│   ├── rules/index.ts          # Validation engine (12 rules)
│   ├── reporters/
│   │   ├── terminal.ts         # Colored terminal output
│   │   └── json.ts             # Structured JSON output
│   ├── commands/
│   │   ├── init.ts             # Generate contract from codebase
│   │   ├── check.ts            # Validate environment
│   │   ├── explain.ts          # Explain a finding
│   │   ├── web.ts              # Static dashboard server
│   │   └── docs.ts             # Documentation server
│   ├── server/
│   │   ├── index.ts            # Express server
│   │   └── api.ts              # API routes
│   └── web/
│       ├── dashboard.html      # Dashboard SPA
│       └── docs.html           # Documentation site
├── public/                     # Cloudflare Pages deployment
│   ├── index.html              # Landing page
│   ├── dashboard.html
│   └── docs.html
├── package.json
├── tsconfig.json
└── wrangler.toml
```

---

## Tech Stack

- **Runtime** — Node.js (TypeScript)
- **CLI** — Commander.js
- **Parsing** — dotenv, js-yaml, fast-glob, regex-based AST extraction
- **Server** — Express.js
- **Frontend** — Vanilla JS SPA, Inter + JetBrains Mono fonts
- **Styling** — Custom CSS with CSS variables, dark mode
- **Deployment** — Cloudflare Pages

---

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run `npm run build` and `npm run lint`
5. Submit a pull request

---

## License

MIT
