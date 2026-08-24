import * as path from 'node:path';
import chalk from 'chalk';
import {
  discoverVariables,
  findProjectRoot,
} from '../discovery/index.js';
import { loadCurrentEnv, loadExampleEnv } from '../parsers/dotenv.js';
import { loadContract } from '../parsers/contract.js';
import { runRules, type RuleContext } from '../rules/index.js';
import { explainDiagnostic } from '../reporters/terminal.js';

function maskValue(value: string): string {
  if (value.length <= 4) return '****';
  return value.substring(0, 2) + '*'.repeat(Math.min(value.length - 4, 8)) + value.substring(value.length - 2);
}

export async function explainCommand(ruleId: string, root?: string): Promise<void> {
  const projectRoot = root ? path.resolve(root) : findProjectRoot(process.cwd());

  // load contract
  const contract = loadContract(projectRoot);

  // discover variables
  const discovered = discoverVariables(projectRoot);

  // load env values
  const envValues = loadCurrentEnv(projectRoot);
  const exampleValues = loadExampleEnv(projectRoot);

  // build context and run rules
  const ctx: RuleContext = {
    contract,
    discovered,
    envValues,
    exampleValues,
  };

  const diagnostics = runRules(ctx);

  // find matching diagnostics
  const matching = diagnostics.filter((d) => d.rule === ruleId);

  if (matching.length === 0) {
    console.log(chalk.yellow(`\nNo diagnostics found for rule ${ruleId}.\n`));

    // show available rules
    const allRules = [...new Set(diagnostics.map((d) => d.rule))];
    if (allRules.length > 0) {
      console.log(chalk.bold('Available rules:'));
      for (const r of allRules) {
        console.log(chalk.gray('  ') + r);
      }
      console.log('');
    }
    return;
  }

  console.log(chalk.bold(`\nExplanation for ${ruleId}\n`));

  for (const diag of matching) {
    console.log(explainDiagnostic(diag));

    // show additional context
    if (diag.variable) {
      const contractVar = contract?.variables.find((v) => v.name === diag.variable);
      if (contractVar) {
        console.log(chalk.bold('Contract definition:'));
        console.log(chalk.gray(`  type: ${contractVar.type}`));
        console.log(chalk.gray(`  required: ${contractVar.required}`));
        if (contractVar.secret) console.log(chalk.gray(`  secret: true`));
        if (contractVar.default !== undefined) {
          const def = typeof contractVar.default === 'string' ? maskValue(contractVar.default) : contractVar.default;
          console.log(chalk.gray(`  default: ${def}`));
        }
        console.log('');
      }

      // show usage locations
      const discoveredVar = discovered.find((d) => d.name === diag.variable);
      if (discoveredVar && discoveredVar.locations.length > 0) {
        console.log(chalk.bold('Used in:'));
        for (const loc of discoveredVar.locations) {
          console.log(chalk.gray(`  ${loc.file}:${loc.line}`));
        }
        console.log('');
      }

      // show current value (redacted)
      if (envValues[diag.variable]) {
        console.log(chalk.bold('Current value:'));
        console.log(chalk.gray(`  ${maskValue(envValues[diag.variable])}`));
        console.log('');
      }

      // show example value
      if (exampleValues[diag.variable]) {
        console.log(chalk.bold('Example value:'));
        console.log(chalk.gray(`  ${exampleValues[diag.variable]}`));
        console.log('');
      }
    }
  }
}
