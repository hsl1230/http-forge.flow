/**
 * End-to-end test: run a generated .flow.js through the real FlowExecutor
 * against a live Express server.
 *
 * The FlowExecutor dynamic-imports the flow file via Node's native ESM loader,
 * which vitest's vite-node cannot do for files outside the project tree. So
 * this test spawns a plain node child that exercises the real runtime (built
 * dist) and asserts on its output.
 *
 * Proves the Phase 2a L4 artifact (.flow.js generated from discovery) is
 * runnable via the http-forge.flow runtime — not just structurally valid.
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { spawn, execSync, ChildProcess } from 'child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

let server: ChildProcess | undefined;
let serverPort = 0;

async function waitForServer(port: number): Promise<void> {
    for (let i = 0; i < 40; i++) {
        try {
            const res = await fetch(`http://127.0.0.1:${port}/health`);
            if (res.ok) return;
        } catch {
            // not up yet
        }
        await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('server did not start');
}

beforeAll(async () => {
    const srvDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-srv-'));
    fs.writeFileSync(path.join(srvDir, 'package.json'), JSON.stringify({
        name: 'flow-srv', private: true, dependencies: { express: '^4.19.2' },
    }));
    fs.writeFileSync(path.join(srvDir, 'server.js'), `
const express = require('express');
const app = express();
app.get('/health', (_req, res) => { res.json({ status: 'ok' }); });
app.get('/users', (_req, res) => { res.json([{ id: 1, name: 'Alice' }]); });
const port = process.env.PORT || 3000;
app.listen(port, () => console.log('up'));
`);
    execSync('npm install --no-audit --no-fund --silent', { cwd: srvDir, stdio: 'pipe' });
    serverPort = 6000 + Math.floor(Math.random() * 200);
    server = spawn(process.execPath, ['server.js'], {
        cwd: srvDir, env: { ...process.env, PORT: String(serverPort) }, stdio: ['ignore', 'pipe', 'pipe'],
    });
    await waitForServer(serverPort);
});

afterAll(() => {
    server?.kill();
});

describe('FlowExecutor runs a generated .flow.js (end-to-end)', () => {
    it('executes the flow against a live server and reports passed assertions', () => {
        // Build a runner script that uses the real FlowExecutor (built dist)
        // with a generated .flow.mjs, then assert on its JSON output.
        const forgeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-ws-'));
        const colDir = path.join(forgeRoot, 'collections', 'demo');
        fs.mkdirSync(colDir, { recursive: true });
        fs.mkdirSync(path.join(forgeRoot, 'environments'), { recursive: true });
        fs.writeFileSync(path.join(colDir, 'collection.json'), JSON.stringify({
            id: 'demo', name: 'demo', description: '', items: [], version: 1,
        }));
        const requests = [
            { slug: 'get-health', name: 'GET /health', method: 'GET', url: `http://127.0.0.1:${serverPort}/health`, id: 'req_a1b2c3d4e5f6' },
            { slug: 'get-users', name: 'GET /users', method: 'GET', url: `http://127.0.0.1:${serverPort}/users`, id: 'req_b2c3d4e5f6a7' },
        ];
        const order: string[] = [];
        for (const req of requests) {
            const dir = path.join(colDir, req.slug);
            fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(path.join(dir, 'request.json'), JSON.stringify({
                id: req.id, name: req.name, method: req.method, url: req.url,
                headers: [], query: [], body: null,
            }));
            order.push(req.slug);
        }
        const colMeta = JSON.parse(fs.readFileSync(path.join(colDir, 'collection.json'), 'utf8'));
        colMeta.order = order;
        fs.writeFileSync(path.join(colDir, 'collection.json'), JSON.stringify(colMeta));
        fs.writeFileSync(path.join(forgeRoot, 'environments', 'environments.json'), JSON.stringify({}));

        // Generated .flow.js artifact (shape emitted by generateFlowFromEndpoints).
        const flowFile = path.join(forgeRoot, 'demo.flow.mjs');
        fs.writeFileSync(flowFile, `export default async function (f) {
  {
    const res = await f.send('#req_a1b2c3d4e5f6');
    f.expect(res.status).toBe(200);
  }
  {
    const res = await f.send('#req_b2c3d4e5f6a7');
    f.expect(res.status).toBe(200);
  }
}
`);

        // Runner script (plain node, uses the built dist FlowExecutor). Writes
        // its JSON result to a file to avoid ModuleLoader stdout noise.
        const distPath = path.resolve(process.cwd(), 'dist', 'index.js');
        const runner = path.join(forgeRoot, 'runner.cjs');
        const resultFile = path.join(forgeRoot, 'result.json');
        fs.writeFileSync(runner, `
const path = require('path');
const fs = require('fs');
const { FlowExecutor } = require(${JSON.stringify(distPath)});
(async () => {
    const forgeRoot = ${JSON.stringify(forgeRoot)};
    const flowFile = ${JSON.stringify(flowFile)};
    const ex = new FlowExecutor(forgeRoot);
    const result = await ex.run({
        id: 'demo', name: 'demo', filePath: flowFile,
        relativePath: 'demo.flow.mjs', lastModified: Date.now(),
    });
    fs.writeFileSync(${JSON.stringify(resultFile)}, JSON.stringify({
        passed: result.passed,
        error: result.error ? result.error.message : undefined,
        requests: result.requests.length,
        passedAssertions: result.assertions.filter(a => a.passed).length,
    }));
})().catch(e => {
    fs.writeFileSync(${JSON.stringify(resultFile)}, JSON.stringify({ passed: false, error: e.message }));
    process.exit(1);
});
`);

        execSync(`${process.execPath} ${runner}`, { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] });
        const result = JSON.parse(fs.readFileSync(resultFile, 'utf-8'));

        expect(result.error).toBeUndefined();
        expect(result.passed).toBe(true);
        expect(result.requests).toBe(2);
    }, 30000);
});
