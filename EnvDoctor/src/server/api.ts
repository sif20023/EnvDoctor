import { Router } from 'express';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { discoverVariables, findProjectRoot, analyzeProject, findSourceFiles } from '../discovery/index.js';
import { loadCurrentEnv, loadExampleEnv, parseDotenv } from '../parsers/dotenv.js';
import { loadContract, writeContract } from '../parsers/contract.js';
import { runRules, buildCheckResult, type RuleContext } from '../rules/index.js';
import type { Contract, ContractVariable, Diagnostic, VarType } from '../model/index.js';

const router = Router();

// store the active project path
let activeProject: string | null = null;

function getProject(root?: string): string {
  if (root) return path.resolve(root);
  if (activeProject) return activeProject;
  return process.cwd();
}

// GET /api/project - detect project info
router.get('/api/project', (req, res) => {
  try {
    const root = getProject(req.query.root as string);
    const project = analyzeProject(root);
    const contract = loadContract(root);
    const discovered = discoverVariables(root);
    const envValues = loadCurrentEnv(root);
    const exampleValues = loadExampleEnv(root);

    res.json({
      root,
      project,
      hasContract: contract !== null,
      contract,
      discoveredCount: discovered.length,
      discovered: discovered.map(d => ({
        name: d.name,
        confidence: d.confidence,
        locations: d.locations,
        inContract: contract?.variables.some(v => v.name === d.name) ?? false,
        inEnv: d.name in envValues,
        inExample: d.name in exampleValues,
      })),
      envKeys: Object.keys(envValues),
      exampleKeys: Object.keys(exampleValues),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/project - set active project
router.post('/api/project', (req, res) => {
  const { root } = req.body;
  if (!root) return res.status(400).json({ error: 'root is required' });
  if (!fs.existsSync(root)) return res.status(400).json({ error: 'directory does not exist' });

  activeProject = path.resolve(root);
  const project = analyzeProject(activeProject);
  res.json({ root: activeProject, project });
});

// POST /api/init - generate contract
router.post('/api/init', (req, res) => {
  try {
    const root = getProject(req.body?.root);
    const project = analyzeProject(root);
    const discovered = discoverVariables(root);
    const exampleValues = loadExampleEnv(root);

    const variables: ContractVariable[] = discovered.map(d => {
      const exampleValue = exampleValues[d.name];
      return {
        name: d.name,
        type: d.inferredType || (exampleValue ? inferType(exampleValue) : 'string'),
        required: inferRequiredness(d.name, exampleValue),
        secret: inferSecret(d.name),
        default: exampleValue || undefined,
      };
    });

    const contract: Contract = {
      version: 1,
      service: project.framework || project.language,
      variables,
    };

    const contractPath = writeContract(root, contract);

    res.json({
      success: true,
      contractPath,
      contract,
      summary: {
        total: variables.length,
        required: variables.filter(v => v.required).length,
        secret: variables.filter(v => v.secret).length,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/check - run validation
router.post('/api/check', (req, res) => {
  try {
    const root = getProject(req.body?.root);
    const contract = loadContract(root);
    const discovered = discoverVariables(root);
    const envValues = loadCurrentEnv(root);
    const exampleValues = loadExampleEnv(root);

    const ctx: RuleContext = {
      contract,
      discovered,
      envValues,
      exampleValues,
    };

    const diagnostics = runRules(ctx);
    const result = buildCheckResult(diagnostics, ctx);

    // build per-variable status
    const variableStatus = discovered.map(d => {
      const inContract = contract?.variables.some(v => v.name === d.name) ?? false;
      const inEnv = d.name in envValues;
      const hasIssue = diagnostics.some(diag => diag.variable === d.name && diag.severity === 'blocker');

      return {
        name: d.name,
        inContract,
        inEnv,
        inExample: d.name in exampleValues,
        status: !inEnv ? 'missing' : hasIssue ? 'invalid' : !inContract ? 'undeclared' : 'ok',
        locations: d.locations,
      };
    });

    res.json({
      exitCode: result.exitCode,
      blockers: result.blockers,
      warnings: result.warnings,
      diagnostics,
      variables: variableStatus,
      summary: {
        total: discovered.length,
        ok: variableStatus.filter(v => v.status === 'ok').length,
        missing: variableStatus.filter(v => v.status === 'missing').length,
        invalid: variableStatus.filter(v => v.status === 'invalid').length,
        undeclared: variableStatus.filter(v => v.status === 'undeclared').length,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/explain - explain a rule
router.post('/api/explain', (req, res) => {
  try {
    const { rule } = req.body;
    if (!rule) return res.status(400).json({ error: 'rule is required' });

    const root = getProject(req.body?.root);
    const contract = loadContract(root);
    const discovered = discoverVariables(root);
    const envValues = loadCurrentEnv(root);
    const exampleValues = loadExampleEnv(root);

    const ctx: RuleContext = { contract, discovered, envValues, exampleValues };
    const diagnostics = runRules(ctx);
    const matching = diagnostics.filter(d => d.rule === rule);

    if (matching.length === 0) {
      return res.json({ rule, found: false, diagnostics: [], availableRules: [...new Set(diagnostics.map(d => d.rule))] });
    }

    // enrich with extra context
    const enriched = matching.map(d => {
      const extra: any = { ...d };

      if (d.variable) {
        const contractVar = contract?.variables.find(v => v.name === d.variable);
        if (contractVar) extra.contractDef = contractVar;

        const discoveredVar = discovered.find(v => v.name === d.variable);
        if (discoveredVar) extra.usedIn = discoveredVar.locations;

        if (envValues[d.variable]) {
          extra.currentValue = envValues[d.variable].length > 2
            ? envValues[d.variable].substring(0, 2) + '*'.repeat(Math.min(envValues[d.variable].length - 4, 8)) + envValues[d.variable].substring(envValues[d.variable].length - 2)
            : '****';
        }
        if (exampleValues[d.variable]) extra.exampleValue = exampleValues[d.variable];
      }

      return extra;
    });

    res.json({ rule, found: true, diagnostics: enriched });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/contract - get the raw contract YAML
router.get('/api/contract', (req, res) => {
  const root = getProject(req.query.root as string);
  const contractFiles = ['envdoctor.yml', 'envdoctor.yaml', '.envdoctor.yml', '.envdoctor.yaml'];

  for (const file of contractFiles) {
    const filePath = path.join(root, file);
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf-8');
      return res.json({ file, content, exists: true });
    }
  }

  res.json({ file: null, content: null, exists: false });
});

// PUT /api/contract - update contract YAML
router.put('/api/contract', (req, res) => {
  try {
    const root = getProject(req.body?.root);
    const { content } = req.body;
    if (!content) return res.status(400).json({ error: 'content is required' });

    const filePath = path.join(root, 'envdoctor.yml');
    fs.writeFileSync(filePath, content, 'utf-8');
    res.json({ success: true, file: filePath });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/variables - list all discovered variables with full status
router.get('/api/variables', (req, res) => {
  try {
    const root = getProject(req.query.root as string);
    const contract = loadContract(root);
    const discovered = discoverVariables(root);
    const envValues = loadCurrentEnv(root);
    const exampleValues = loadExampleEnv(root);

    const variables = discovered.map(d => {
      const contractVar = contract?.variables.find(v => v.name === d.name);
      const envVal = envValues[d.name];
      const exampleVal = exampleValues[d.name];

      return {
        name: d.name,
        confidence: d.confidence,
        locations: d.locations,
        contract: contractVar || null,
        hasEnvValue: envVal !== undefined,
        hasExampleValue: exampleVal !== undefined,
        type: contractVar?.type || 'string',
        required: contractVar?.required ?? true,
        secret: contractVar?.secret ?? false,
      };
    });

    // also include variables in contract but not discovered
    if (contract) {
      for (const cv of contract.variables) {
        if (!variables.find(v => v.name === cv.name)) {
          variables.push({
            name: cv.name,
            confidence: 'high' as const,
            locations: [],
            contract: cv,
            hasEnvValue: cv.name in envValues,
            hasExampleValue: cv.name in exampleValues,
            type: cv.type,
            required: cv.required ?? true,
            secret: cv.secret ?? false,
          });
        }
      }
    }

    res.json({ variables, contractExists: contract !== null });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/scan - scan a directory for env vars (for project picker)
router.get('/api/scan', (req, res) => {
  const dir = (req.query.path as string) || process.cwd();
  if (!fs.existsSync(dir)) return res.status(400).json({ error: 'directory does not exist' });

  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    const items = entries
      .filter(e => !e.name.startsWith('.') && e.name !== 'node_modules')
      .map(e => ({
        name: e.name,
        isDir: e.isDirectory(),
        isProject: e.isDirectory() && fs.existsSync(path.join(dir, e.name, 'package.json')),
      }));

    res.json({ path: dir, items, parent: path.dirname(dir) });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- helpers ---

function inferType(value: string): VarType {
  if (/^\d+$/.test(value)) return 'integer';
  if (/^\d+\.\d+$/.test(value)) return 'number';
  if (/^(true|false|yes|no|1|0)$/i.test(value)) return 'boolean';
  if (/^https?:\/\//.test(value)) return 'url';
  if (/^[{\[]/.test(value)) return 'json';
  return 'string';
}

function inferRequiredness(name: string, exampleValue?: string): boolean {
  const optional = [/^DEBUG/i, /^LOG_/i, /^VERBOSE/i, /^TIMEOUT/i];
  if (optional.some(p => p.test(name))) return false;
  if (exampleValue === '' || exampleValue === undefined) return false;
  return true;
}

function inferSecret(name: string): boolean {
  return /secret|password|token|api[-_]?key|private[-_]?key|credential|auth/i.test(name);
}

export default router;
