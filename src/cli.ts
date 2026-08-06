/**
 * HTTP Forge CLI
 * 
 * Command-line interface for running .flow.js files
 * 
 * Usage:
 *   npx http-forge run [patterns...]
 *   npx http-forge run --env staging
 *   npx http-forge run flows/auth.flow.js
 */

// Initialize system CA certificates (for corporate/VPN environments)
import { initSystemCA } from './system-ca';
initSystemCA();

import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import pc from 'picocolors';

import { FlowDiscovery } from './flow-discovery';
import { FlowExecutor } from './flow-executor';
import { OutputFormat, Reporter } from './reporter';

const program = new Command();

program
    .name('http-forge')
    .description('HTTP Forge - API Test Runner')
    .version('0.1.0');

/**
 * Run command - execute flow files
 */
program
    .command('run [patterns...]')
    .description('Run flow files matching patterns')
    .option('-e, --env <environment>', 'Environment to use (e.g., dev, staging, prod)')
    .option('-f, --format <format>', 'Output format: text, json, junit', 'text')
    .option('--fail-fast', 'Stop on first failure')
    .option('-t, --timeout <ms>', 'Timeout per flow in milliseconds', '30000')
    .option('-v, --verbose', 'Verbose output')
    .option('--skip-scripts', 'Skip all collection/folder/request scripts')
    .option('--forge-root <path>', 'Path to http-forge directory', './http-forge')
    .action(async (patterns: string[], options) => {
        try {
            await runFlows(patterns, options);
        } catch (error) {
            console.error(pc.red('Error:'), error instanceof Error ? error.message : error);
            process.exit(1);
        }
    });

/**
 * Init command - initialize http-forge structure
 */
program
    .command('init')
    .description('Initialize http-forge directory structure')
    .option('--force', 'Overwrite existing files')
    .action(async (options) => {
        try {
            await initForge(options);
        } catch (error) {
            console.error(pc.red('Error:'), error instanceof Error ? error.message : error);
            process.exit(1);
        }
    });

/**
 * List command - list discovered flows
 */
program
    .command('list')
    .description('List discovered flow files')
    .option('--forge-root <path>', 'Path to http-forge directory', './http-forge')
    .action(async (options) => {
        try {
            await listFlows(options);
        } catch (error) {
            console.error(pc.red('Error:'), error instanceof Error ? error.message : error);
            process.exit(1);
        }
    });

// Parse and run
program.parse();

// ============================================================
// Helper Functions
// ============================================================

/**
 * Auto-detect forge root directory
 * Priority:
 * 1. Explicit --forge-root option
 * 2. Current directory has collections/ or flows/
 * 3. ./http-forge/ subdirectory exists
 * 4. null (not found)
 */
function detectForgeRoot(explicit?: string): string | null {
    // 1. If explicitly specified, use it
    if (explicit && explicit !== './http-forge') {
        const resolved = path.resolve(explicit);
        if (fs.existsSync(resolved)) {
            return resolved;
        }
        return null;
    }
    
    const cwd = process.cwd();
    
    // 2. Check if current directory has collections/ or flows/
    const hasCollections = fs.existsSync(path.join(cwd, 'collections'));
    const hasFlows = fs.existsSync(path.join(cwd, 'flows'));
    const hasEnvironments = fs.existsSync(path.join(cwd, 'environments'));
    
    if (hasCollections || hasFlows || hasEnvironments) {
        return cwd;
    }
    
    // 3. Check ./http-forge/ subdirectory
    const httpForgeDir = path.join(cwd, 'http-forge');
    if (fs.existsSync(httpForgeDir)) {
        return httpForgeDir;
    }
    
    // 4. Not found
    return null;
}

// ============================================================
// Command Implementations
// ============================================================

/**
 * Run flow files
 */
async function runFlows(
    patterns: string[],
    options: {
        env?: string;
        format?: string;
        failFast?: boolean;
        timeout?: string;
        verbose?: boolean;
        skipScripts?: boolean;
        forgeRoot?: string;
    }
): Promise<void> {
    // Auto-detect forge root
    const forgeRoot = detectForgeRoot(options.forgeRoot);
    
    if (!forgeRoot) {
        console.error(pc.red('Could not find http-forge project.'));
        console.error(pc.dim('Expected one of:'));
        console.error(pc.dim('  • collections/, flows/, or environments/ in current directory'));
        console.error(pc.dim('  • ./http-forge/ subdirectory'));
        console.error(pc.dim('  • Explicit --forge-root <path> option'));
        console.error('');
        console.error(pc.dim('Run `http-forge init` to create a new project.'));
        process.exit(1);
    }
    
    const flowsDir = path.join(forgeRoot, 'flows');
    
    // Discover flows
    const discovery = new FlowDiscovery(flowsDir);
    
    let flows;
    if (patterns.length > 0) {
        // If patterns look like file paths, get them directly
        const isFilePaths = patterns.every(p => 
            p.endsWith('.flow.js') || p.endsWith('.flow.mjs')
        );
        
        if (isFilePaths) {
            // Resolve paths relative to current directory, then make relative to flowsDir
            flows = patterns
                .map(p => {
                    const absolutePath = path.resolve(p);
                    const relativePath = path.relative(flowsDir, absolutePath);
                    return discovery.getFlow(relativePath);
                })
                .filter(Boolean) as NonNullable<ReturnType<typeof discovery.getFlow>>[];
        } else {
            flows = await discovery.findFlows(patterns);
        }
    } else {
        flows = await discovery.findFlows();
    }
    
    if (flows.length === 0) {
        console.log(pc.yellow('No flow files found.'));
        console.log(pc.dim(`Searched in: ${flowsDir}`));
        console.log(pc.dim('Flow files should have .flow.js or .flow.mjs extension.'));
        return;
    }
    
    console.log(pc.dim(`Found ${flows.length} flow(s)`));
    
    // Create executor
    const executor = new FlowExecutor(forgeRoot);
    
    // Run flows
    const results = await executor.runAll(flows, {
        environment: options.env,
        failFast: options.failFast,
        timeout: parseInt(options.timeout || '30000', 10),
        skipScripts: options.skipScripts
    });
    
    // Report results
    const reporter = new Reporter({
        format: (options.format || 'text') as OutputFormat,
        verbose: options.verbose
    });
    
    const output = reporter.report(results);
    console.log(output);
    
    // Exit with appropriate code
    const failed = results.filter(r => !r.passed).length;
    process.exit(failed > 0 ? 1 : 0);
}

/**
 * Initialize http-forge directory structure
 */
async function initForge(options: { force?: boolean }): Promise<void> {
    const forgeRoot = path.resolve('./http-forge');
    
    if (fs.existsSync(forgeRoot) && !options.force) {
        console.error(pc.yellow(`http-forge directory already exists: ${forgeRoot}`));
        console.error(pc.dim('Use --force to overwrite.'));
        return;
    }
    
    // Create directory structure
    const dirs = [
        forgeRoot,
        path.join(forgeRoot, 'collections'),
        path.join(forgeRoot, 'environments'),
        path.join(forgeRoot, 'flows'),
        path.join(forgeRoot, 'modules')
    ];
    
    for (const dir of dirs) {
        fs.mkdirSync(dir, { recursive: true });
    }
    
    // Create sample collection
    const sampleCollection = {
        id: 'sample-api',
        name: 'Sample API',
        slug: 'sample-api',
        items: [
            {
                id: 'get-users',
                name: 'Get Users',
                method: 'GET',
                url: '{{baseUrl}}/users'
            },
            {
                id: 'create-user',
                name: 'Create User',
                method: 'POST',
                url: '{{baseUrl}}/users',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: {
                    type: 'json',
                    content: {
                        name: '{{userName}}',
                        email: '{{userEmail}}'
                    }
                }
            }
        ]
    };
    
    fs.writeFileSync(
        path.join(forgeRoot, 'collections', 'sample-api.forge.json'),
        JSON.stringify(sampleCollection, null, 2)
    );
    
    // Create sample environment
    const sampleEnv = {
        name: 'dev',
        variables: {
            baseUrl: 'http://localhost:3000/api',
            userName: 'Test User',
            userEmail: 'test@example.com'
        }
    };
    
    fs.writeFileSync(
        path.join(forgeRoot, 'environments', 'dev.env.json'),
        JSON.stringify(sampleEnv, null, 2)
    );
    
    // Create sample flow
    const sampleFlow = `/**
 * Sample Flow - Demonstrates HTTP Forge standalone usage
 * 
 * Run with: npx http-forge run
 */

export default async function(f) {
    // Switch to dev environment
    f.use('dev');
    f.log('Starting sample flow...');
    
    // Get users
    const users = await f.send('sample-api/get-users');
    
    f.expect(users.status).toBe(200);
    f.expect(users.body).toBeDefined();
    
    f.log('Users fetched successfully');
    
    // Create a user
    const newUser = await f.send('sample-api/create-user', {
        body: {
            name: 'John Doe',
            email: 'john@example.com'
        }
    });
    
    f.expect(newUser.status).toBe(201);
    
    // Store user ID for later
    f.set('userId', newUser.body.id);
    
    f.log('Sample flow completed!');
}
`;
    
    fs.writeFileSync(
        path.join(forgeRoot, 'flows', 'sample.flow.js'),
        sampleFlow
    );
    
    // Create .gitignore
    const gitignore = `# HTTP Forge
*.log
.cache/
`;
    
    fs.writeFileSync(
        path.join(forgeRoot, '.gitignore'),
        gitignore
    );
    
    console.log(pc.green('✓ http-forge directory created'));
    console.log('');
    console.log('Directory structure:');
    console.log(pc.dim('  http-forge/'));
    console.log(pc.dim('  ├── collections/     # API collections'));
    console.log(pc.dim('  ├── environments/    # Environment configs'));
    console.log(pc.dim('  ├── flows/           # Test flows (.flow.js)'));
    console.log(pc.dim('  └── modules/         # Custom modules'));
    console.log('');
    console.log('Next steps:');
    console.log(`  ${pc.cyan('npx http-forge run')}  - Run all flows`);
    console.log(`  ${pc.cyan('npx http-forge list')} - List discovered flows`);
}

/**
 * List discovered flows
 */
async function listFlows(options: { forgeRoot?: string }): Promise<void> {
    const forgeRoot = detectForgeRoot(options.forgeRoot);
    
    if (!forgeRoot) {
        console.error(pc.red('Could not find http-forge project.'));
        console.error(pc.dim('Run `http-forge init` to create a new project.'));
        process.exit(1);
    }
    
    const flowsDir = path.join(forgeRoot, 'flows');
    
    if (!fs.existsSync(flowsDir)) {
        console.log(pc.yellow('No flows directory found.'));
        return;
    }
    
    const discovery = new FlowDiscovery(flowsDir);
    const flows = await discovery.findFlows();
    
    if (flows.length === 0) {
        console.log(pc.yellow('No flow files found.'));
        return;
    }
    
    console.log(pc.bold('Discovered Flows:'));
    console.log('');
    
    for (const flow of flows) {
        console.log(`  ${pc.cyan(flow.name)}`);
        console.log(`    ${pc.dim(flow.relativePath)}`);
    }
    
    console.log('');
    console.log(pc.dim(`Total: ${flows.length} flow(s)`));
}
