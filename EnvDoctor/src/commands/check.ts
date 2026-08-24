import * as path from 'node:path';
import {
  discoverVariables,
  findProjectRoot,
  analyzeProject,
} from '../discovery/index.js';
import { loadCurrentEnv, loadExampleEnv } from '../parsers/dotenv.js';
import { loadContract } from '../parsers/contract.js';
import { runRules, buildCheckResult, type RuleContext } from '../rules/index.js';
import { renderHeader, renderTerminal, renderCompact, renderFooter } from '../reporters/terminal.js';
import { renderJson } from '../reporters/json.js';

export interface CheckOptions {
  ci?: boolean;
  format?: 'terminal' | 'json' | 'compact';
  color?: boolean;
}

export async function checkCommand(root?: string, options: CheckOptions = {}): Promise<void> {
  const projectRoot = root ? path.resolve(root) : findProjectRoot(process.cwd());
  const project = analyzeProject(projectRoot);

  // load contract
  const contract = loadContract(projectRoot);

  // discover variables from source code
  const discovered = discoverVariables(projectRoot);

  // load environment values
  const envValues = loadCurrentEnv(projectRoot);

  // load example values
  const exampleValues = loadExampleEnv(projectRoot);

  // build context
  const ctx: RuleContext = {
    contract,
    discovered,
    envValues,
    exampleValues,
  };

  // run rules
  const diagnostics = runRules(ctx);

  // build result
  const result = buildCheckResult(diagnostics, ctx);

  // render output
  const useColor = options.color !== false && !options.ci;
  const projectName = contract?.service || project.root.split(path.sep).pop() || 'unknown';

  if (options.format === 'json') {
    const jsonOutput = renderJson(diagnostics, result.exitCode);
    console.log(jsonOutput);
  } else if (options.format === 'compact' || options.ci) {
    console.log(`\nEnvDoctor v0.1.0 \u00B7 project: ${projectName}\n`);
    console.log(renderCompact(diagnostics, discovered.length));
    console.log(renderFooter(result.exitCode, result.blockers));
  } else {
    console.log(renderHeader(projectName, 'local'));
    console.log(renderTerminal(diagnostics, { useColor, project: projectName }));
    console.log(renderFooter(result.exitCode, result.blockers));
  }

  // exit code
  process.exit(result.exitCode);
}
