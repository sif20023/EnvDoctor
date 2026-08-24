import type { Diagnostic } from '../model/index.js';

export interface JsonReport {
  version: string;
  timestamp: string;
  summary: {
    total: number;
    blockers: number;
    warnings: number;
    infos: number;
    exitCode: number;
  };
  diagnostics: Diagnostic[];
}

export function renderJson(diagnostics: Diagnostic[], exitCode: number): string {
  const report: JsonReport = {
    version: '0.1.0',
    timestamp: new Date().toISOString(),
    summary: {
      total: diagnostics.length,
      blockers: diagnostics.filter((d) => d.severity === 'blocker').length,
      warnings: diagnostics.filter((d) => d.severity === 'warning').length,
      infos: diagnostics.filter((d) => d.severity === 'info').length,
      exitCode,
    },
    diagnostics: diagnostics.map((d) => ({
      rule: d.rule,
      severity: d.severity,
      message: d.message,
      variable: d.variable,
      location: d.location,
      fix: d.fix,
      details: d.details,
    })),
  };

  return JSON.stringify(report, null, 2);
}
