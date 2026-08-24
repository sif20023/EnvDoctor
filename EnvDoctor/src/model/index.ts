export type VarType = 'string' | 'integer' | 'number' | 'boolean' | 'url' | 'json' | 'enum' | 'port';

export type Severity = 'blocker' | 'warning' | 'info';

export interface VarRule {
  type: VarType;
  required?: boolean;
  secret?: boolean;
  public?: boolean;
  default?: string | number | boolean;
  values?: string[];
  schemes?: string[];
  min?: number;
  max?: number;
  pattern?: string;
  minLength?: number;
  description?: string;
}

export interface ContractVariable extends VarRule {
  name: string;
}

export interface Contract {
  version: number;
  service?: string;
  variables: ContractVariable[];
  policy?: {
    fail_on?: Severity;
    overrides?: Record<string, Severity>;
  };
}

export interface SourceLocation {
  file: string;
  line: number;
  column?: number;
}

export interface DiscoveredVar {
  name: string;
  locations: SourceLocation[];
  confidence: 'high' | 'medium' | 'low';
  inferredType?: VarType;
}

export interface EnvFile {
  path: string;
  variables: Record<string, string>;
}

export interface Diagnostic {
  rule: string;
  severity: Severity;
  message: string;
  variable?: string;
  location?: SourceLocation;
  fix?: string;
  details?: string;
}

export interface CheckResult {
  diagnostics: Diagnostic[];
  variables: {
    name: string;
    status: 'ok' | 'missing' | 'invalid' | 'unused' | 'undeclared';
    value?: string;
    source?: SourceLocation;
  }[];
  exitCode: number;
}

export interface ProjectInfo {
  root: string;
  language: string;
  framework?: string;
  hasEnvFiles: boolean;
  hasExampleFile: boolean;
  sourceFiles: string[];
}
