import * as fs from 'node:fs';
import * as path from 'node:path';
import chalk from 'chalk';
import { discoverVariables, findProjectRoot, findExampleFiles, analyzeProject } from '../discovery/index.js';
import { loadExampleEnv } from '../parsers/dotenv.js';
import { writeContract, loadContract } from '../parsers/contract.js';
import type { Contract, ContractVariable, VarType } from '../model/index.js';

function inferType(value: string): VarType {
  if (/^\d+$/.test(value)) return 'integer';
  if (/^\d+\.\d+$/.test(value)) return 'number';
  if (/^(true|false|yes|no|1|0)$/i.test(value)) return 'boolean';
  if (/^https?:\/\//.test(value)) return 'url';
  if (/^[{\[]/.test(value)) return 'json';
  if (/^\d{1,5}$/.test(value)) return 'port';
  return 'string';
}

function inferRequiredness(name: string, exampleValue?: string): boolean {
  const optionalPatterns = [/^DEBUG/i, /^LOG_/i, /^VERBOSE/i, /^TIMEOUT/i, /^RETRY/i];
  if (optionalPatterns.some((p) => p.test(name))) return false;
  if (exampleValue === '' || exampleValue === undefined) return false;
  return true;
}

function inferSecret(name: string): boolean {
  const patterns = [
    /secret/i,
    /password/i,
    /token/i,
    /api[-_]?key/i,
    /private[-_]?key/i,
    /credential/i,
    /auth/i,
  ];
  return patterns.some((p) => p.test(name));
}

export async function initCommand(root?: string): Promise<void> {
  const projectRoot = root ? path.resolve(root) : findProjectRoot(process.cwd());
  const project = analyzeProject(projectRoot);

  console.log(chalk.bold('\nEnvDoctor Init\n'));
  console.log(`Project: ${project.root}`);
  console.log(`Language: ${project.language}`);
  if (project.framework) console.log(`Framework: ${project.framework}`);
  console.log(`Source files: ${project.sourceFiles.length}\n`);

  // check for existing contract
  const existing = loadContract(projectRoot);
  if (existing) {
    console.log(chalk.yellow('Contract already exists. Reviewing...\n'));
  }

  // discover variables from source code
  const discovered = discoverVariables(projectRoot);
  console.log(chalk.bold(`Discovered ${discovered.length} environment variables from source code.\n`));

  // load example values
  const exampleValues = loadExampleEnv(projectRoot);

  // build proposed contract
  const variables: ContractVariable[] = [];
  const highConfidence: string[] = [];
  const lowConfidence: string[] = [];

  for (const d of discovered) {
    const exampleValue = exampleValues[d.name];
    const variable: ContractVariable = {
      name: d.name,
      type: d.inferredType || (exampleValue ? inferType(exampleValue) : 'string'),
      required: inferRequiredness(d.name, exampleValue),
      secret: inferSecret(d.name),
    };

    if (exampleValue) {
      variable.default = exampleValue;
    }

    variables.push(variable);

    if (d.confidence === 'high') {
      highConfidence.push(d.name);
    } else {
      lowConfidence.push(d.name);
    }
  }

  if (highConfidence.length > 0) {
    console.log(chalk.green(`${highConfidence.length} high-confidence variables:`));
    for (const name of highConfidence) {
      const v = variables.find((x) => x.name === name);
      const tags = [];
      if (v?.required) tags.push('required');
      if (v?.secret) tags.push('secret');
      const tagStr = tags.length > 0 ? chalk.gray(` (${tags.join(', ')})`) : '';
      console.log(chalk.gray('  + ') + name + tagStr);
    }
    console.log('');
  }

  if (lowConfidence.length > 0) {
    console.log(chalk.yellow(`${lowConfidence.length} variables require review:`));
    for (const name of lowConfidence) {
      const d = discovered.find((x) => x.name === name);
      console.log(chalk.gray('  ? ') + name + chalk.gray(` — ${d?.locations[0]?.file || 'unknown source'}`));
    }
    console.log('');
  }

  // show what will be written
  const contract: Contract = {
    version: 1,
    service: project.framework || project.language,
    variables,
  };

  console.log(chalk.bold('Proposed envdoctor.yml:'));
  console.log(chalk.gray('─'.repeat(50)));

  const yamlContent = generateYamlPreview(contract);
  console.log(yamlContent);

  console.log(chalk.gray('─'.repeat(50)));
  console.log('');

  // write the contract
  const contractPath = writeContract(projectRoot, contract);
  console.log(chalk.green(`✔ Contract written to ${contractPath}`));
  console.log(chalk.gray('  Review and commit envdoctor.yml to share with your team.\n'));
}

function generateYamlPreview(contract: Contract): string {
  const lines: string[] = [];
  lines.push(`version: ${contract.version}`);
  if (contract.service) lines.push(`service: ${contract.service}`);
  lines.push('variables:');

  for (const v of contract.variables) {
    lines.push(`  ${v.name}:`);
    lines.push(`    type: ${v.type}`);
    if (v.required === true) lines.push('    required: true');
    if (v.required === false) lines.push('    required: false');
    if (v.secret) lines.push('    secret: true');
    if (v.default !== undefined) {
      const val = typeof v.default === 'string' ? `"${v.default}"` : v.default;
      lines.push(`    default: ${val}`);
    }
  }

  return lines.join('\n');
}
