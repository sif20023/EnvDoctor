import chalk from 'chalk';
import stripAnsi from 'strip-ansi';
import type { Diagnostic, Severity } from '../model/index.js';

const SEVERITY_COLORS: Record<Severity, typeof chalk.red> = {
  blocker: chalk.red,
  warning: chalk.yellow,
  info: chalk.blue,
};

const SEVERITY_ICONS: Record<Severity, string> = {
  blocker: '\u2716',  // ✖
  warning: '\u26A0',  // ⚠
  info: '\u2139',     // ℹ
};

const SEVERITY_LABELS: Record<Severity, string> = {
  blocker: 'BLOCKER',
  warning: 'WARNING',
  info: 'INFO',
};

const BOX_WIDTH = 68;
const H_LINE = '\u2500'; // ─
const V_LINE = '\u2502'; // │
const TOP_LEFT = '\u256D'; // ╭
const TOP_RIGHT = '\u256E'; // ╯
const BOT_LEFT = '\u2570'; // ╰
const BOT_RIGHT = '\u256F'; // ╯

function pad(str: string, width: number): string {
  const visible = stripAnsi(str);
  const padLen = Math.max(0, width - visible.length);
  return str + ' '.repeat(padLen);
}

function box(lines: string[], opts: { color?: typeof chalk.red; title?: string } = {}): string {
  const color = opts.color || chalk.gray;
  const inner = BOX_WIDTH - 4;
  const result: string[] = [];

  if (opts.title) {
    const titleStr = ` ${opts.title} `;
    const leftPad = Math.floor((inner - stripAnsi(titleStr).length) / 2);
    const rightPad = inner - leftPad - stripAnsi(titleStr).length;
    result.push(color(`${TOP_LEFT}${H_LINE.repeat(leftPad)}${chalk.bold(titleStr)}${H_LINE.repeat(rightPad)}${TOP_RIGHT}`));
  } else {
    result.push(color(`${TOP_LEFT}${H_LINE.repeat(inner)}${TOP_RIGHT}`));
  }

  for (const line of lines) {
    result.push(color(V_LINE) + ' ' + line + ' ' + color(V_LINE));
  }

  result.push(color(`${BOT_LEFT}${H_LINE.repeat(inner)}${BOT_RIGHT}`));
  return result.join('\n');
}

function divider(): string {
  return chalk.gray('  ' + H_LINE.repeat(BOX_WIDTH - 4));
}

export function renderBanner(project: string, env: string): string {
  const lines: string[] = [];
  lines.push('');
  lines.push(chalk.bold.cyan('  EnvDoctor') + chalk.gray(' v0.1.0'));
  lines.push(chalk.gray(`  project: ${project}  \u00B7  environment: ${env}`));
  lines.push('');
  return lines.join('\n');
}

export function renderHeader(project: string, env: string): string {
  const lines: string[] = [];
  lines.push('');
  lines.push(chalk.bold.cyan('  ╭──────────────────────────────────────────────────────────────╮'));
  lines.push(chalk.bold.cyan('  │') + chalk.bold.white('  EnvDoctor') + chalk.gray('  v0.1.0                                        ') + chalk.bold.cyan('│'));
  lines.push(chalk.bold.cyan('  │') + chalk.gray(`  project: ${pad(project, 50)}  `) + chalk.bold.cyan('│'));
  lines.push(chalk.bold.cyan('  │') + chalk.gray(`  env: ${pad(env, 55)}  `) + chalk.bold.cyan('│'));
  lines.push(chalk.bold.cyan('  ╰──────────────────────────────────────────────────────────────╯'));
  lines.push('');
  return lines.join('\n');
}

export function renderTerminal(diagnostics: Diagnostic[], options: { useColor?: boolean; project?: string } = {}): string {
  const useColor = options.useColor !== false;
  const lines: string[] = [];

  const blockers = diagnostics.filter((d) => d.severity === 'blocker');
  const warnings = diagnostics.filter((d) => d.severity === 'warning');
  const infos = diagnostics.filter((d) => d.severity === 'info');

  // summary bar
  const total = diagnostics.length;
  const passed = Math.max(0, (options.project ? 20 : 10) - total); // rough estimate

  if (total > 0) {
    const summaryParts: string[] = [];
    if (blockers.length > 0) summaryParts.push(chalk.red(`✖ ${blockers.length} blocker${blockers.length > 1 ? 's' : ''}`));
    if (warnings.length > 0) summaryParts.push(chalk.yellow(`⚠ ${warnings.length} warning${warnings.length > 1 ? 's' : ''}`));
    if (infos.length > 0) summaryParts.push(chalk.blue(`ℹ ${infos.length} info`));

    lines.push('  ' + summaryParts.join(chalk.gray('  \u00B7  ')));
    lines.push('');
  }

  // blockers section
  if (blockers.length > 0) {
    const sectionLines: string[] = [];
    for (const d of blockers) {
      const icon = useColor ? chalk.red(SEVERITY_ICONS.blocker) : 'X';
      const rule = useColor ? chalk.red.bold(d.rule) : d.rule;
      sectionLines.push(`${icon}  ${rule}  ${d.message}`);
      if (d.fix) {
        sectionLines.push(chalk.gray(`     \u2192 ${d.fix}`));
      }
      if (d.location) {
        sectionLines.push(chalk.gray(`     at ${d.location.file}:${d.location.line}`));
      }
      sectionLines.push('');
    }
    // remove trailing empty line
    if (sectionLines[sectionLines.length - 1] === '') sectionLines.pop();

    const sectionHeader = useColor ? chalk.red.bold('  BLOCKERS') : '  BLOCKERS';
    lines.push(sectionHeader);
    lines.push('');
    for (const sl of sectionLines) {
      lines.push('  ' + sl);
    }
    lines.push('');
  }

  // warnings section
  if (warnings.length > 0) {
    const sectionLines: string[] = [];
    for (const d of warnings) {
      const icon = useColor ? chalk.yellow(SEVERITY_ICONS.warning) : '!';
      const rule = useColor ? chalk.yellow.bold(d.rule) : d.rule;
      sectionLines.push(`${icon}  ${rule}  ${d.message}`);
      if (d.fix) {
        sectionLines.push(chalk.gray(`     \u2192 ${d.fix}`));
      }
      sectionLines.push('');
    }
    if (sectionLines[sectionLines.length - 1] === '') sectionLines.pop();

    const sectionHeader = useColor ? chalk.yellow.bold('  WARNINGS') : '  WARNINGS';
    lines.push(sectionHeader);
    lines.push('');
    for (const sl of sectionLines) {
      lines.push('  ' + sl);
    }
    lines.push('');
  }

  // infos section
  if (infos.length > 0) {
    const sectionLines: string[] = [];
    for (const d of infos) {
      const icon = useColor ? chalk.blue(SEVERITY_ICONS.info) : 'i';
      const rule = useColor ? chalk.blue.bold(d.rule) : d.rule;
      sectionLines.push(`${icon}  ${rule}  ${d.message}`);
    }

    const sectionHeader = useColor ? chalk.blue.bold('  INFO') : '  INFO';
    lines.push(sectionHeader);
    lines.push('');
    for (const sl of sectionLines) {
      lines.push('  ' + sl);
    }
    lines.push('');
  }

  // success state
  if (diagnostics.length === 0) {
    const successBox = box(
      [
        '',
        '  ' + (useColor ? chalk.green.bold('\u2714 All checks passed') : 'V All checks passed'),
        '',
        '  ' + chalk.gray('Your environment looks good.'),
        '',
      ],
      { color: useColor ? chalk.green : undefined, title: 'SUCCESS' }
    );
    lines.push(successBox);
  }

  return lines.join('\n');
}

export function renderCompact(diagnostics: Diagnostic[], totalVars: number): string {
  const lines: string[] = [];
  const blockers = diagnostics.filter((d) => d.severity === 'blocker');
  const warnings = diagnostics.filter((d) => d.severity === 'warning');
  const passed = totalVars - blockers.length - warnings.length;

  if (blockers.length > 0) {
    lines.push(chalk.red(`✖ ${blockers.length} blocker(s)`));
    for (const d of blockers) {
      lines.push(chalk.red(`  ${d.rule}  ${d.message}`));
    }
  }

  if (warnings.length > 0) {
    lines.push(chalk.yellow(`⚠ ${warnings.length} warning(s)`));
    for (const d of warnings) {
      lines.push(chalk.yellow(`  ${d.rule}  ${d.message}`));
    }
  }

  if (passed > 0) {
    lines.push(chalk.green(`✔ ${passed} passed`));
  }

  return lines.join('\n');
}

export function renderExplainHeader(rule: string, severity: Severity): string {
  const color = SEVERITY_COLORS[severity];
  const icon = SEVERITY_ICONS[severity];
  const lines: string[] = [];

  lines.push('');
  lines.push(color(`  ${icon}  ${chalk.bold(rule)}  ${SEVERITY_LABELS[severity]}`));
  lines.push(divider());
  lines.push('');

  return lines.join('\n');
}

export function explainDiagnostic(diag: Diagnostic): string {
  const lines: string[] = [];
  const color = SEVERITY_COLORS[diag.severity];
  const icon = SEVERITY_ICONS[diag.severity];

  lines.push('');
  lines.push(color(`  ${icon}  ${chalk.bold(diag.rule)}  ${SEVERITY_LABELS[diag.severity]}`));
  lines.push('');
  lines.push('  ' + diag.message);

  if (diag.variable) {
    lines.push('');
    lines.push(chalk.bold('  Variable'));
    lines.push(chalk.gray(`    ${diag.variable}`));
  }
  if (diag.location) {
    lines.push('');
    lines.push(chalk.bold('  Location'));
    lines.push(chalk.gray(`    ${diag.location.file}:${diag.location.line}`));
  }
  if (diag.details) {
    lines.push('');
    lines.push(chalk.bold('  Details'));
    lines.push(chalk.gray(`    ${diag.details}`));
  }
  if (diag.fix) {
    lines.push('');
    lines.push(chalk.bold.green('  How to fix'));
    lines.push(chalk.green(`    ${diag.fix}`));
  }
  lines.push('');

  return lines.join('\n');
}

export function renderFooter(exitCode: number, blockers: number): string {
  const lines: string[] = [];
  lines.push(divider());

  if (exitCode !== 0) {
    lines.push('');
    lines.push(chalk.red.bold(`  Exit code: ${exitCode}`) + chalk.gray(`  \u00B7  ${blockers} blocker${blockers > 1 ? 's' : ''} found`));
  } else {
    lines.push('');
    lines.push(chalk.green.bold(`  Exit code: 0`) + chalk.gray('  \u00B7  all clear'));
  }
  lines.push('');

  return lines.join('\n');
}
