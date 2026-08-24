# EnvDoctor

Type-check your environment before your users do.

EnvDoctor is a local-first developer utility that verifies whether your application's configuration is complete, valid, safe, and consistent before it reaches runtime.

## Quick Start

```bash
# Generate a contract from your codebase
npx envdoctor init

# Validate your current environment
npx envdoctor check

# Launch the web dashboard
npx envdoctor serve
```

## Features

- **Code Discovery** — Scans source code for `process.env.X` and `import.meta.env.X`
- **Type Validation** — Checks integer, boolean, URL, JSON, enum, port
- **Drift Detection** — Compares .env, .env.example, source code, and contract
- **Actionable Fixes** — Every diagnostic includes file location, cause, and a suggested fix
- **Secret Safety** — Never prints values. Masks credentials in all output
- **CI Ready** — `--ci` flag for stable exit codes, JSON output for integrations

## Commands

| Command | Description |
|---------|-------------|
| `envdoctor init` | Discover environment variables and generate a contract |
| `envdoctor check` | Validate the current environment against the contract |
| `envdoctor explain <rule>` | Explain a specific diagnostic rule |
| `envdoctor serve` | Launch the web dashboard with API backend |
| `envdoctor web` | Launch the static web dashboard |
| `envdoctor docs` | Open the documentation |

## Flags

| Flag | Description |
|------|-------------|
| `--ci` | CI mode with stable exit codes |
| `--format json` | Machine-readable output |
| `--format compact` | Single-line summary |
| `--no-color` | Disable colored output |
| `-p, --port` | Custom port for web server |

## Rules

| Rule | Description | Default |
|------|-------------|---------|
| ENV001 | Required variable is missing | Blocker |
| ENV002 | Variable declared but never used | Warning |
| ENV003 | Value doesn't match declared type | Blocker |
| ENV004 | Value outside permitted range | Blocker |
| ENV005 | Used in code but not in contract | Warning |
| ENV006 | .env.example is incomplete | Warning |
| ENV007 | Possible misspelling detected | Warning |
| ENV008 | Required variable has empty value | Blocker |
| ENV009 | Public variable contains secret | Blocker |
| CFG001 | Inconsistent values across files | Warning |

## Environment Contract

Create an `envdoctor.yml` in your project root:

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
```

## CI Integration

### GitHub Actions

```yaml
- name: Check environment contract
  run: npx envdoctor check --ci
  env:
    DATABASE_URL: ${{ secrets.DATABASE_URL }}
    API_KEY: ${{ secrets.API_KEY }}
```

### GitLab CI

```yaml
env-check:
  script:
    - npx envdoctor check --ci
```

## Web Dashboard

```bash
# Start the backend server
npx envdoctor serve

# Open http://localhost:3777
```

The dashboard lets you:
- Load any project directory
- Run environment checks from the browser
- Generate and edit contracts
- View all discovered variables
- Get detailed explanations for each diagnostic

## License

MIT
