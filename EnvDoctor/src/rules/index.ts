import type {
  Contract,
  ContractVariable,
  Diagnostic,
  DiscoveredVar,
  Severity,
  SourceLocation,
  VarType,
} from '../model/index.js';

export interface RuleContext {
  contract: Contract | null;
  discovered: DiscoveredVar[];
  envValues: Record<string, string>;
  exampleValues: Record<string, string>;
}

function maskValue(value: string): string {
  if (value.length <= 4) return '****';
  return value.substring(0, 2) + '*'.repeat(Math.min(value.length - 4, 8)) + value.substring(value.length - 2);
}

function inferType(value: string): VarType {
  if (/^\d+$/.test(value)) return 'integer';
  if (/^\d+\.\d+$/.test(value)) return 'number';
  if (/^(true|false|yes|no|1|0)$/i.test(value)) return 'boolean';
  if (/^https?:\/\//.test(value)) return 'url';
  if (/^[{\[]/.test(value)) return 'json';
  if (/^\d{1,5}$/.test(value)) return 'port';
  return 'string';
}

function validateType(value: string, expected: VarType): { valid: boolean; detail?: string } {
  switch (expected) {
    case 'string':
      return { valid: true };
    case 'integer':
      if (/^-?\d+$/.test(value)) return { valid: true };
      return { valid: false, detail: `expected integer, got "${maskValue(value)}"` };
    case 'number':
      if (/^-?\d+(\.\d+)?$/.test(value)) return { valid: true };
      return { valid: false, detail: `expected number, got "${maskValue(value)}"` };
    case 'boolean':
      if (/^(true|false|yes|no|1|0)$/i.test(value)) return { valid: true };
      return { valid: false, detail: `expected boolean, got "${maskValue(value)}"` };
    case 'url':
      try {
        new URL(value);
        return { valid: true };
      } catch {
        return { valid: false, detail: `expected valid URL, got "${maskValue(value)}"` };
      }
    case 'json':
      try {
        JSON.parse(value);
        return { valid: true };
      } catch {
        return { valid: false, detail: `expected valid JSON, got "${maskValue(value)}"` };
      }
    case 'enum':
      return { valid: true }; // checked separately with values array
    case 'port': {
      const num = parseInt(value, 10);
      if (num >= 1 && num <= 65535) return { valid: true };
      return { valid: false, detail: `expected port (1-65535), got ${value}` };
    }
    default:
      return { valid: true };
  }
}

function checkSecretExposure(name: string, value: string): boolean {
  const secretPatterns = [
    /sk[-_]/i,
    /api[-_]?key/i,
    /secret/i,
    /password/i,
    /token/i,
    /private[-_]?key/i,
    /credential/i,
  ];
  const nameLooksSecret = secretPatterns.some((p) => p.test(name));
  if (!nameLooksSecret) return false;

  // check if value looks like it was committed (not a placeholder)
  const placeholderPatterns = [/^\$\{/, /^<.*>$/, /^your-/, /^xxx+/i, /^changeme/i, /^example/i, /^placeholder/i, /^TODO/i];
  return !placeholderPatterns.some((p) => p.test(value));
}

function findSimilarName(name: string, knownNames: string[]): string | undefined {
  for (const known of knownNames) {
    if (known === name) continue;
    // simple similarity: same length and at most 2 different chars
    if (Math.abs(known.length - name.length) <= 2) {
      let diff = 0;
      const maxLen = Math.max(known.length, name.length);
      for (let i = 0; i < maxLen; i++) {
        if (known[i] !== name[i]) diff++;
      }
      if (diff <= 2 && diff > 0) return known;
    }
    // one is a substring of the other
    if (known.includes(name) || name.includes(known)) {
      if (Math.abs(known.length - name.length) <= 4) return known;
    }
  }
  return undefined;
}

function getSeverityForRule(
  ruleId: string,
  contract: Contract | null,
  defaultSeverity: Severity
): Severity {
  if (!contract?.policy) return defaultSeverity;
  if (contract.policy.overrides?.[ruleId]) return contract.policy.overrides[ruleId];
  return defaultSeverity;
}

function locToSource(loc: SourceLocation | undefined): SourceLocation | undefined {
  return loc;
}

export function runRules(ctx: RuleContext): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const contractVars = new Map<string, ContractVariable>();
  const contractVarNames: string[] = [];

  if (ctx.contract) {
    for (const v of ctx.contract.variables) {
      contractVars.set(v.name, v);
      contractVarNames.push(v.name);
    }
  }

  const discoveredNames = new Set(ctx.discovered.map((d) => d.name));
  const envKeys = new Set(Object.keys(ctx.envValues));
  const exampleKeys = new Set(Object.keys(ctx.exampleValues));

  // --- ENV001: Required variable is missing ---
  for (const [name, varDef] of contractVars) {
    if (varDef.required && !envKeys.has(name)) {
      diagnostics.push({
        rule: 'ENV001',
        severity: getSeverityForRule('ENV001', ctx.contract, 'blocker'),
        message: `${name} is required but missing`,
        variable: name,
        fix: `add ${name} to your .env file or environment`,
      });
    }
  }

  // --- ENV002: Variable is declared but never used ---
  for (const [name] of contractVars) {
    if (!discoveredNames.has(name)) {
      diagnostics.push({
        rule: 'ENV002',
        severity: getSeverityForRule('ENV002', ctx.contract, 'warning'),
        message: `${name} is declared in contract but never used in source code`,
        variable: name,
        fix: `remove ${name} from the contract or add usage in source code`,
      });
    }
  }

  // --- ENV003: Value cannot be parsed as the declared type ---
  for (const [name, varDef] of contractVars) {
    const value = ctx.envValues[name];
    if (value === undefined) continue;

    const result = validateType(value, varDef.type);
    if (!result.valid) {
      diagnostics.push({
        rule: 'ENV003',
        severity: getSeverityForRule('ENV003', ctx.contract, 'blocker'),
        message: `${name}: ${result.detail}`,
        variable: name,
        fix: `ensure ${name} is a valid ${varDef.type}`,
      });
    }
  }

  // --- ENV004: Value is outside the permitted range ---
  for (const [name, varDef] of contractVars) {
    const value = ctx.envValues[name];
    if (value === undefined) continue;

    if (varDef.type === 'port') {
      const num = parseInt(value, 10);
      if (varDef.min !== undefined && num < varDef.min) {
        diagnostics.push({
          rule: 'ENV004',
          severity: getSeverityForRule('ENV004', ctx.contract, 'blocker'),
          message: `${name} value ${num} is below minimum ${varDef.min}`,
          variable: name,
          fix: `set ${name} to at least ${varDef.min}`,
        });
      }
      if (varDef.max !== undefined && num > varDef.max) {
        diagnostics.push({
          rule: 'ENV004',
          severity: getSeverityForRule('ENV004', ctx.contract, 'blocker'),
          message: `${name} value ${num} is above maximum ${varDef.max}`,
          variable: name,
          fix: `set ${name} to at most ${varDef.max}`,
        });
      }
    }

    if (varDef.type === 'integer' || varDef.type === 'number') {
      const num = parseFloat(value);
      if (varDef.min !== undefined && num < varDef.min) {
        diagnostics.push({
          rule: 'ENV004',
          severity: getSeverityForRule('ENV004', ctx.contract, 'blocker'),
          message: `${name} value ${num} is below minimum ${varDef.min}`,
          variable: name,
          fix: `set ${name} to at least ${varDef.min}`,
        });
      }
      if (varDef.max !== undefined && num > varDef.max) {
        diagnostics.push({
          rule: 'ENV004',
          severity: getSeverityForRule('ENV004', ctx.contract, 'blocker'),
          message: `${name} value ${num} is above maximum ${varDef.max}`,
          variable: name,
          fix: `set ${name} to at most ${varDef.max}`,
        });
      }
    }

    // enum check
    if (varDef.type === 'enum' && varDef.values && !varDef.values.includes(value)) {
      diagnostics.push({
        rule: 'ENV004',
        severity: getSeverityForRule('ENV004', ctx.contract, 'blocker'),
        message: `${name} value "${maskValue(value)}" is not in allowed values: ${varDef.values.join(', ')}`,
        variable: name,
        fix: `set ${name} to one of: ${varDef.values.join(', ')}`,
      });
    }

    // url scheme check
    if (varDef.type === 'url' && varDef.schemes) {
      try {
        const url = new URL(value);
        if (!varDef.schemes.includes(url.protocol.replace(':', ''))) {
          diagnostics.push({
            rule: 'ENV004',
            severity: getSeverityForRule('ENV004', ctx.contract, 'blocker'),
            message: `${name} URL scheme "${url.protocol.replace(':', '')}" is not allowed. Allowed: ${varDef.schemes.join(', ')}`,
            variable: name,
            fix: `change ${name} to use one of the allowed schemes: ${varDef.schemes.join(', ')}`,
          });
        }
      } catch {
        // already caught by type validation
      }
    }

    // pattern check
    if (varDef.pattern && !new RegExp(varDef.pattern).test(value)) {
      diagnostics.push({
        rule: 'ENV004',
        severity: getSeverityForRule('ENV004', ctx.contract, 'blocker'),
        message: `${name} does not match required pattern: ${varDef.pattern}`,
        variable: name,
        fix: `ensure ${name} matches the pattern ${varDef.pattern}`,
      });
    }

    // minLength check
    if (varDef.minLength !== undefined && value.length < varDef.minLength) {
      diagnostics.push({
        rule: 'ENV004',
        severity: getSeverityForRule('ENV004', ctx.contract, 'blocker'),
        message: `${name} is shorter than minimum length ${varDef.minLength} (got ${value.length})`,
        variable: name,
        fix: `ensure ${name} is at least ${varDef.minLength} characters`,
      });
    }
  }

  // --- ENV005: Variable is used in code but absent from contract ---
  for (const d of ctx.discovered) {
    if (!contractVars.has(d.name)) {
      diagnostics.push({
        rule: 'ENV005',
        severity: getSeverityForRule('ENV005', ctx.contract, 'warning'),
        message: `${d.name} is used in source code but not declared in the contract`,
        variable: d.name,
        location: d.locations[0],
        fix: `add ${d.name} to envdoctor.yml`,
      });
    }
  }

  // --- ENV006: .env.example is incomplete ---
  for (const d of ctx.discovered) {
    if (!exampleKeys.has(d.name)) {
      diagnostics.push({
        rule: 'ENV006',
        severity: getSeverityForRule('ENV006', ctx.contract, 'warning'),
        message: `.env.example is missing ${d.name}`,
        variable: d.name,
        location: d.locations[0],
        fix: `add ${d.name} to .env.example`,
      });
    }
  }

  // --- ENV007: Variable name appears misspelled ---
  const allKnownNames = [...contractVarNames, ...Array.from(exampleKeys)];
  for (const d of ctx.discovered) {
    const similar = findSimilarName(d.name, allKnownNames);
    if (similar && similar !== d.name) {
      diagnostics.push({
        rule: 'ENV007',
        severity: getSeverityForRule('ENV007', ctx.contract, 'warning'),
        message: `${d.name} may be misspelled (did you mean ${similar}?)`,
        variable: d.name,
        location: d.locations[0],
        fix: `check if ${d.name} should be ${similar}`,
      });
    }
  }

  // --- ENV008: Required variable has an empty value ---
  for (const [name, varDef] of contractVars) {
    if (varDef.required && envKeys.has(name)) {
      const value = ctx.envValues[name];
      if (value === '') {
        diagnostics.push({
          rule: 'ENV008',
          severity: getSeverityForRule('ENV008', ctx.contract, 'blocker'),
          message: `${name} is required but has an empty value`,
          variable: name,
          fix: `set ${name} to a non-empty value`,
        });
      }
    }
  }

  // --- ENV009: A public variable appears to contain a private credential ---
  for (const [name, varDef] of contractVars) {
    if (varDef.public && envKeys.has(name)) {
      const value = ctx.envValues[name];
      if (checkSecretExposure(name, value)) {
        diagnostics.push({
          rule: 'ENV009',
          severity: getSeverityForRule('ENV009', ctx.contract, 'blocker'),
          message: `${name} is marked as public but appears to contain a secret`,
          variable: name,
          fix: `remove secrets from public variables or mark ${name} as secret`,
        });
      }
    }
  }

  // --- CFG001: Incompatible definitions across files ---
  // (check if variable exists in both env and example with different values that aren't placeholders)
  for (const name of envKeys) {
    if (exampleKeys.has(name)) {
      const envVal = ctx.envValues[name];
      const exVal = ctx.exampleValues[name];
      const placeholderPatterns = [/^your-/, /^xxx+/i, /^changeme/i, /^example/i, /^placeholder/i, /^\$\{/];
      const isPlaceholder = placeholderPatterns.some((p) => p.test(exVal));
      if (!isPlaceholder && envVal !== exVal && envVal !== '' && exVal !== '') {
        diagnostics.push({
          rule: 'CFG001',
          severity: getSeverityForRule('CFG001', ctx.contract, 'warning'),
          message: `${name} differs between .env and .env.example`,
          variable: name,
          details: `.env: ${maskValue(envVal)} vs .env.example: ${maskValue(exVal)}`,
          fix: `ensure ${name} has consistent values or use a placeholder in .env.example`,
        });
      }
    }
  }

  return diagnostics;
}

export function buildCheckResult(diagnostics: Diagnostic[], ctx: RuleContext): {
  exitCode: number;
  blockers: number;
  warnings: number;
} {
  const failOn = ctx.contract?.policy?.fail_on ?? 'blocker';
  let blockers = 0;
  let warnings = 0;

  for (const d of diagnostics) {
    if (d.severity === 'blocker') blockers++;
    if (d.severity === 'warning') warnings++;
  }

  let exitCode = 0;
  if (failOn === 'blocker' && blockers > 0) exitCode = 1;
  if (failOn === 'warning' && (blockers > 0 || warnings > 0)) exitCode = 1;

  return { exitCode, blockers, warnings };
}
