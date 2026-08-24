import * as fs from 'node:fs';
import * as path from 'node:path';
import type { EnvFile } from '../model/index.js';

export function parseDotenv(filePath: string): EnvFile | null {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const variables: Record<string, string> = {};

    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();

      // skip empty lines and comments
      if (!line || line.startsWith('#')) continue;

      // skip export prefix
      const effective = line.startsWith('export ') ? line.slice(7) : line;

      const eqIndex = effective.indexOf('=');
      if (eqIndex === -1) continue;

      const key = effective.substring(0, eqIndex).trim();
      let value = effective.substring(eqIndex + 1).trim();

      // remove surrounding quotes
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }

      // handle inline comments (only if value doesn't contain spaces before #)
      const hashIndex = value.indexOf(' #');
      if (hashIndex !== -1 && !value.startsWith('"') && !value.startsWith("'")) {
        value = value.substring(0, hashIndex).trim();
      }

      // handle multiline values
      if (value.endsWith('\\')) {
        let multiline = value.slice(0, -1);
        i++;
        while (i < lines.length) {
          const nextLine = lines[i].trim();
          if (nextLine.endsWith('\\')) {
            multiline += nextLine.slice(0, -1) + '\n';
            i++;
          } else {
            multiline += nextLine;
            break;
          }
        }
        value = multiline;
      }

      variables[key] = value;
    }

    return { path: filePath, variables };
  } catch {
    return null;
  }
}

export function loadCurrentEnv(root: string): Record<string, string> {
  const env: Record<string, string> = {};

  // load .env file if it exists
  const envPath = path.join(root, '.env');
  if (fs.existsSync(envPath)) {
    const parsed = parseDotenv(envPath);
    if (parsed) {
      Object.assign(env, parsed.variables);
    }
  }

  // also include actual process.env values (highest priority)
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      env[key] = value;
    }
  }

  return env;
}

export function loadExampleEnv(root: string): Record<string, string> {
  const exampleFiles = ['.env.example', '.env.sample', '.env.local.example'];
  for (const file of exampleFiles) {
    const filePath = path.join(root, file);
    if (fs.existsSync(filePath)) {
      const parsed = parseDotenv(filePath);
      if (parsed) return parsed.variables;
    }
  }
  return {};
}
