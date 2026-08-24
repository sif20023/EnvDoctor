import * as fs from 'node:fs';
import * as path from 'node:path';
import * as yaml from 'js-yaml';
import type { Contract, ContractVariable, Severity, VarType } from '../model/index.js';

const CONTRACT_FILES = ['envdoctor.yml', 'envdoctor.yaml', '.envdoctor.yml', '.envdoctor.yaml'];

function parseType(value: unknown): VarType {
  const valid: VarType[] = ['string', 'integer', 'number', 'boolean', 'url', 'json', 'enum', 'port'];
  const t = String(value).toLowerCase() as VarType;
  return valid.includes(t) ? t : 'string';
}

function parseSeverity(value: unknown): Severity | undefined {
  if (!value) return undefined;
  const valid: Severity[] = ['blocker', 'warning', 'info'];
  const s = String(value).toLowerCase() as Severity;
  return valid.includes(s) ? s : undefined;
}

export function loadContract(root: string): Contract | null {
  for (const file of CONTRACT_FILES) {
    const filePath = path.join(root, file);
    if (fs.existsSync(filePath)) {
      try {
        const content = fs.readFileSync(filePath, 'utf-8');
        const raw = yaml.load(content) as Record<string, unknown>;

        if (!raw || typeof raw !== 'object') return null;

        const variables: ContractVariable[] = [];
        const rawVars = raw.variables as Record<string, unknown> | undefined;

        if (rawVars && typeof rawVars === 'object') {
          for (const [name, def] of Object.entries(rawVars)) {
            if (!def || typeof def !== 'object') continue;
            const d = def as Record<string, unknown>;

            variables.push({
              name,
              type: parseType(d.type),
              required: d.required !== false,
              secret: d.secret === true,
              public: d.public === true,
              default: d.default as string | number | boolean | undefined,
              values: Array.isArray(d.values) ? d.values.map(String) : undefined,
              schemes: Array.isArray(d.schemes) ? d.schemes.map(String) : undefined,
              min: typeof d.min === 'number' ? d.min : undefined,
              max: typeof d.max === 'number' ? d.max : undefined,
              pattern: typeof d.pattern === 'string' ? d.pattern : undefined,
              minLength: typeof d.minLength === 'number' ? d.minLength : undefined,
              description: typeof d.description === 'string' ? d.description : undefined,
            });
          }
        }

        const policy = raw.policy as Record<string, unknown> | undefined;
        const overrides = policy?.overrides as Record<string, string> | undefined;

        return {
          version: typeof raw.version === 'number' ? raw.version : 1,
          service: typeof raw.service === 'string' ? raw.service : undefined,
          variables,
          policy: policy
            ? {
                fail_on: parseSeverity(policy.fail_on),
                overrides: overrides
                  ? Object.fromEntries(
                      Object.entries(overrides)
                        .map(([k, v]) => [k, parseSeverity(v)])
                        .filter((entry): entry is [string, Severity] => entry[1] !== undefined)
                    )
                  : undefined,
              }
            : undefined,
        };
      } catch {
        // try next file
      }
    }
  }
  return null;
}

export function writeContract(root: string, contract: Contract): string {
  const filePath = path.join(root, 'envdoctor.yml');
  const doc: Record<string, unknown> = {
    version: contract.version,
  };

  if (contract.service) doc.service = contract.service;

  const vars: Record<string, unknown> = {};
  for (const v of contract.variables) {
    const entry: Record<string, unknown> = { type: v.type };
    if (v.required === true) entry.required = true;
    if (v.required === false) entry.required = false;
    if (v.secret) entry.secret = true;
    if (v.public) entry.public = true;
    if (v.default !== undefined) entry.default = v.default;
    if (v.values) entry.values = v.values;
    if (v.schemes) entry.schemes = v.schemes;
    if (v.min !== undefined) entry.min = v.min;
    if (v.max !== undefined) entry.max = v.max;
    if (v.pattern) entry.pattern = v.pattern;
    if (v.minLength !== undefined) entry.minLength = v.minLength;
    if (v.description) entry.description = v.description;
    vars[v.name] = entry;
  }
  doc.variables = vars;

  fs.writeFileSync(filePath, yaml.dump(doc, { lineWidth: 120, noRefs: true }), 'utf-8');
  return filePath;
}
