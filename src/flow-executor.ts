/**
 * Flow Executor
 * 
 * Executes .flow.js files by:
 * 1. Loading the flow module
 * 2. Creating a FlowRuntime
 * 3. Running the flow function
 * 4. Collecting results
 */

import * as fs from 'fs';
import * as path from 'path';
import { pathToFileURL } from 'url';

import {
    ForgeContainer,
    UnifiedCollection
} from '@http-forge/core';

import type {
    FlowExecutionOptions,
    FlowFunction,
    FlowInfo,
    FlowResult,
    RequestResult
} from './interfaces';

import { AssertionCollector, AssertionError } from './expectation';
import { createFlowRuntime } from './flow-runtime';

/**
 * Load defaultSettings from environments.json
 */
function loadDefaultSettings(forgeRoot: string): Record<string, any> | undefined {
    const environmentsFile = path.join(forgeRoot, 'environments', 'environments.json');
    
    if (fs.existsSync(environmentsFile)) {
        try {
            const content = fs.readFileSync(environmentsFile, 'utf-8');
            const config = JSON.parse(content);
            return config.defaultSettings;
        } catch (e) {
            // Ignore parse errors
        }
    }
    return undefined;
}

/**
 * Flow Executor - runs .flow.js files
 */
export class FlowExecutor {
    private container: ForgeContainer;
    private collections: Map<string, UnifiedCollection> = new Map();
    
    constructor(
        private readonly forgeRoot: string,
        options?: {
            container?: ForgeContainer;
        }
    ) {
        // Load defaultSettings from environments.json
        const defaultSettings = loadDefaultSettings(forgeRoot);
        
        if (defaultSettings) {
            console.log('[FlowExecutor] Using defaultSettings:', JSON.stringify(defaultSettings));
        }
        
        this.container = options?.container || new ForgeContainer({
            forgeRoot: this.forgeRoot,
            httpSettings: defaultSettings  // Pass defaultSettings (e.g., strictSSL)
        });
    }
    
    /**
     * Run a single flow file
     */
    async run(flowInfo: FlowInfo, options: FlowExecutionOptions = {}): Promise<FlowResult> {
        const startTime = Date.now();
        const logs: string[] = [];
        const assertionCollector = new AssertionCollector();
        const requestResults: RequestResult[] = [];
        
        try {
            // Load collection (cached)
            const collection = await this.loadCollection();
            
            // Load flow module
            const flowFn = await this.loadFlowModule(flowInfo.filePath);
            
            // Create flow runtime
            const flowApi = createFlowRuntime({
                container: this.container,
                flowInfo,
                environment: options.environment,
                collection,
                onLog: (...args) => {
                    const message = args.map(arg => 
                        typeof arg === 'object' ? JSON.stringify(arg) : String(arg)
                    ).join(' ');
                    logs.push(message);
                },
                onRequest: (result) => {
                    requestResults.push(result);
                }
            });
            
            // Execute flow with timeout
            const timeout = options.timeout || 30000;
            await this.runWithTimeout(
                () => flowFn(flowApi),
                timeout,
                `Flow "${flowInfo.name}" timed out after ${timeout}ms`
            );
            
            // Check for soft assertion failures
            const assertions = assertionCollector.getResults();
            const hasFailures = assertions.some(a => !a.passed);
            
            return {
                flow: flowInfo,
                passed: !hasFailures,
                duration: Date.now() - startTime,
                assertions,
                requests: requestResults,
                logs
            };
            
        } catch (error) {
            const isAssertionError = error instanceof AssertionError;
            
            return {
                flow: flowInfo,
                passed: false,
                duration: Date.now() - startTime,
                error: error instanceof Error ? error : new Error(String(error)),
                assertions: assertionCollector.getResults(),
                requests: requestResults,
                logs
            };
        }
    }
    
    /**
     * Run multiple flows
     */
    async runAll(
        flows: FlowInfo[],
        options: FlowExecutionOptions & { failFast?: boolean } = {}
    ): Promise<FlowResult[]> {
        const results: FlowResult[] = [];
        
        for (const flow of flows) {
            const result = await this.run(flow, options);
            results.push(result);
            
            if (!result.passed && options.failFast) {
                break;
            }
        }
        
        return results;
    }
    
    /**
     * Load and cache collections using container's loader
     * 
     * The container automatically uses FolderCollectionLoader when
     * forgeRoot is provided (default folder storage format).
     */
    private async loadCollection(): Promise<UnifiedCollection> {
        const cacheKey = this.forgeRoot;
        
        if (this.collections.has(cacheKey)) {
            return this.collections.get(cacheKey)!;
        }
        
        // Use container's loader (handles folder/file format automatically)
        const collections = await this.container.loadAllCollections();
        
        if (collections.length > 0) {
            // Convert collections to a unified structure where each collection
            // becomes a top-level folder, enabling paths like "collection-slug/request-slug"
            const mergedCollection: UnifiedCollection = {
                id: 'merged',
                name: 'All Collections',
                items: []
            };
            
            for (const col of collections) {
                // Each collection becomes a folder with the collection name
                const collectionFolder = {
                    type: 'folder' as const,
                    id: `folder_${col.id}`,
                    name: col.name,
                    items: col.items || []
                };
                
                mergedCollection.items.push(collectionFolder);
            }
            
            this.collections.set(cacheKey, mergedCollection);
            return mergedCollection;
        }
        
        // Return empty collection if none found
        const emptyCollection: UnifiedCollection = {
            id: 'default',
            name: 'Default Collection',
            items: []
        };
        this.collections.set(cacheKey, emptyCollection);
        return emptyCollection;
    }
    
    /**
     * Load flow module (ES module)
     */
    private async loadFlowModule(filePath: string): Promise<FlowFunction> {
        const absolutePath = path.resolve(filePath);
        
        if (!fs.existsSync(absolutePath)) {
            throw new Error(`Flow file not found: ${absolutePath}`);
        }
        
        // Use dynamic import for ES modules. A timestamp cache-buster is NOT
        // appended — Node's ESM loader rejects query strings on file:// URLs
        // ("Invalid file URL"). For dev cache-busting, write the flow to a
        // fresh path instead.
        const fileUrl = pathToFileURL(absolutePath).href;

        try {
            const module = await import(fileUrl);
            
            // Support both default export and named 'flow' export
            const flowFn = module.default || module.flow;
            
            if (typeof flowFn !== 'function') {
                throw new Error(
                    `Flow file must export a default function: ${filePath}`
                );
            }
            
            return flowFn;
        } catch (error) {
            if (error instanceof Error && error.message.includes('Cannot find module')) {
                throw new Error(`Failed to load flow file: ${filePath}`);
            }
            throw error;
        }
    }
    
    /**
     * Run a function with timeout
     */
    private async runWithTimeout<T>(
        fn: () => Promise<T>,
        timeout: number,
        message: string
    ): Promise<T> {
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                reject(new Error(message));
            }, timeout);
            
            fn()
                .then(result => {
                    clearTimeout(timer);
                    resolve(result);
                })
                .catch(error => {
                    clearTimeout(timer);
                    reject(error);
                });
        });
    }
}
