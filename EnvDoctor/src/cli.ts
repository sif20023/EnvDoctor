#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { initCommand } from './commands/init.js';
import { checkCommand } from './commands/check.js';
import { explainCommand } from './commands/explain.js';
import { webCommand } from './commands/web.js';
import { docsCommand } from './commands/docs.js';
import { startServer } from './server/index.js';

function showWelcome(): void {
  console.log('');
  console.log(chalk.bold.cyan('  ╭──────────────────────────────────────────────────────────────╮'));
  console.log(chalk.bold.cyan('  │') + chalk.bold.white('                                                              ') + chalk.bold.cyan('│'));
  console.log(chalk.bold.cyan('  │') + chalk.bold.white('  ') + chalk.bold.green('EnvDoctor') + chalk.gray('  v0.1.0                                             ') + chalk.bold.cyan('│'));
  console.log(chalk.bold.cyan('  │') + chalk.gray('  Type-check your environment before your users do.            ') + chalk.bold.cyan('│'));
  console.log(chalk.bold.cyan('  │') + chalk.bold.white('                                                              ') + chalk.bold.cyan('│'));
  console.log(chalk.bold.cyan('  ╰──────────────────────────────────────────────────────────────╯'));
  console.log('');
  console.log(chalk.bold('  Quick Start'));
  console.log('');
  console.log(chalk.gray('    ') + chalk.white('npx envdoctor init') + chalk.gray('        Generate a contract from your codebase'));
  console.log(chalk.gray('    ') + chalk.white('npx envdoctor check') + chalk.gray('       Validate your current environment'));
  console.log(chalk.gray('    ') + chalk.white('npx envdoctor web') + chalk.gray('          Launch the web dashboard'));
  console.log('');
  console.log(chalk.bold('  All Commands'));
  console.log('');
  console.log(chalk.gray('    ') + chalk.green('init') + chalk.gray('      Discover environment variables and generate a contract'));
  console.log(chalk.gray('    ') + chalk.green('check') + chalk.gray('     Validate the current environment against the contract'));
  console.log(chalk.gray('    ') + chalk.green('explain') + chalk.gray('   Explain a specific diagnostic rule'));
  console.log(chalk.gray('    ') + chalk.green('serve') + chalk.gray('      Launch the full web app with API backend'));
  console.log(chalk.gray('    ') + chalk.green('web') + chalk.gray('        Launch the static web dashboard'));
  console.log(chalk.gray('    ') + chalk.green('docs') + chalk.gray('        Open the documentation'));
  console.log('');
  console.log(chalk.bold('  Flags'));
  console.log('');
  console.log(chalk.gray('    ') + chalk.white('--ci') + chalk.gray('             CI mode with stable exit codes'));
  console.log(chalk.gray('    ') + chalk.white('--format json') + chalk.gray('     Machine-readable output'));
  console.log(chalk.gray('    ') + chalk.white('--format compact') + chalk.gray('  Single-line summary'));
  console.log(chalk.gray('    ') + chalk.white('-p, --port') + chalk.gray('        Custom port for web dashboard'));
  console.log('');
  console.log(chalk.gray('  Run ') + chalk.white('npx envdoctor docs') + chalk.gray(' to open the full documentation.'));
  console.log('');
}

const program = new Command();

program
  .name('envdoctor')
  .description('Type-check your environment before your users do.')
  .version('0.1.0')
  .action(() => {
    showWelcome();
  });

program
  .command('init')
  .description('Discover environment variables and generate a contract')
  .argument('[root]', 'project root directory')
  .action(async (root?: string) => {
    try {
      await initCommand(root);
    } catch (err) {
      console.error('Error:', err instanceof Error ? err.message : err);
      process.exit(1);
    }
  });

program
  .command('check')
  .description('Validate the current environment against the contract')
  .argument('[root]', 'project root directory')
  .option('--ci', 'CI mode: stable exit codes and machine-readable output')
  .option('--format <format>', 'output format: terminal, json, compact', 'terminal')
  .option('--no-color', 'disable colored output')
  .action(async (root?: string, options?: { ci?: boolean; format?: string; color?: boolean }) => {
    try {
      await checkCommand(root, {
        ci: options?.ci,
        format: (options?.format as 'terminal' | 'json' | 'compact') || 'terminal',
        color: options?.color,
      });
    } catch (err) {
      console.error('Error:', err instanceof Error ? err.message : err);
      process.exit(1);
    }
  });

program
  .command('explain')
  .description('Explain a specific diagnostic rule')
  .argument('<rule>', 'rule identifier (e.g., ENV001)')
  .argument('[root]', 'project root directory')
  .action(async (rule: string, root?: string) => {
    try {
      await explainCommand(rule, root);
    } catch (err) {
      console.error('Error:', err instanceof Error ? err.message : err);
      process.exit(1);
    }
  });

program
  .command('web')
  .description('Launch the web dashboard with latest check results')
  .argument('[root]', 'project root directory')
  .option('-p, --port <port>', 'port to serve on', '3777')
  .action(async (root?: string, options?: { port?: string }) => {
    try {
      await webCommand(root, { port: options?.port ? parseInt(options.port) : 3777 });
    } catch (err) {
      console.error('Error:', err instanceof Error ? err.message : err);
      process.exit(1);
    }
  });

program
  .command('docs')
  .description('Open the documentation in your browser')
  .action(async () => {
    try {
      await docsCommand();
    } catch (err) {
      console.error('Error:', err instanceof Error ? err.message : err);
      process.exit(1);
    }
  });

program
  .command('serve')
  .description('Launch the full web app with API backend')
  .option('-p, --port <port>', 'port to serve on', '3777')
  .action(async (options?: { port?: string }) => {
    try {
      await startServer({ port: options?.port ? parseInt(options.port) : 3777 });
    } catch (err) {
      console.error('Error:', err instanceof Error ? err.message : err);
      process.exit(1);
    }
  });

program.parse();
