/**
 * Flow Runtime - The 'f' object
 * 
 * Creates the FlowAPI instance that is passed to flow functions.
 * Delegates to @http-forge/core for actual request execution.
 */

import type {
    ForgeContainer,
    HttpResponse,
    RequestOverrides,
    UnifiedCollection
} from '@http-forge/core';

import type {
    EnvAPI,
    FlowAPI,
    FlowInfo,
    ForgeResponse,
    RequestResult
} from './interfaces';

import { AssertionCollector, createExpect } from './expectation';

/**
 * Options for creating a FlowRuntime
 */
export interface FlowRuntimeOptions {
    /** The forge container with all services */
    container: ForgeContainer;
    /** Flow information */
    flowInfo: FlowInfo;
    /** Initial environment to use */
    environment?: string;
    /** Pre-loaded collection (optional) */
    collection?: UnifiedCollection;
    /** Callback for log messages */
    onLog?: (...args: unknown[]) => void;
    /** Callback for request completion */
    onRequest?: (result: RequestResult) => void;
}

/**
 * Create a FlowAPI instance (the 'f' object)
 */
export function createFlowRuntime(options: FlowRuntimeOptions): FlowAPI {
    const {
        container,
        flowInfo,
        environment: initialEnvironment,
        collection,
        onLog,
        onRequest
    } = options;
    
    // Flow-scoped variables (temporary, cleared after flow)
    const flowVariables = new Map<string, unknown>();
    
    // Assertion collector
    const assertionCollector = new AssertionCollector();
    
    // Current environment name
    let currentEnvironment = initialEnvironment || 'default';
    
    // Logs collected during flow execution
    const logs: string[] = [];
    
    // Request results
    const requestResults: RequestResult[] = [];

    // ===== Environment API =====
    const env: EnvAPI = {
        get(key: string): string | undefined {
            return container.environmentStore.getVariables(currentEnvironment)[key];
        },
        
        set(key: string, value: string): void {
            // Update in current session (persistence handled by container)
            const vars = container.environmentStore.getVariables(currentEnvironment);
            vars[key] = value;
        },
        
        all(): Record<string, string> {
            return { ...container.environmentStore.getVariables(currentEnvironment) };
        }
    };

    // ===== Expect API =====
    const expect = createExpect(assertionCollector);

    // ===== Flow API Implementation =====
    const flowApi: FlowAPI = {
        // Environment
        use(environmentName: string): void {
            currentEnvironment = environmentName;
            container.environmentStore.setActive(environmentName);
        },
        
        env,
        
        // Request execution
        async send(pathOrId: string, overrides?: RequestOverrides): Promise<ForgeResponse> {
            const startTime = Date.now();
            
            try {
                // Use the request executor from core
                const result = await container.requestExecutor.execute(
                    resolveRequestFromPath(pathOrId, collection),
                    collection!,
                    {
                        environment: currentEnvironment,
                        overrides,
                        additionalVariables: getFlowVariablesAsStrings()
                    }
                );
                
                const response = result.response;
                const forgeResponse = toForgeResponse(result.finalRequest, response);
                
                // Collect script console output
                const preRequestLogs = result.preRequestResult?.consoleOutput;
                const postResponseLogs = result.postResponseResult?.consoleOutput;
                
                // Record request result with script logs
                const requestResult: RequestResult = {
                    pathOrId,
                    success: true,
                    status: response.status,
                    time: response.time,
                    preRequestLogs,
                    postResponseLogs
                };
                requestResults.push(requestResult);
                onRequest?.(requestResult);
                
                return forgeResponse;
                
            } catch (error) {
                const errorMessage = error instanceof Error ? error.message : String(error);
                
                // Record failed request
                const requestResult: RequestResult = {
                    pathOrId,
                    success: false,
                    error: errorMessage,
                    time: Date.now() - startTime
                };
                requestResults.push(requestResult);
                onRequest?.(requestResult);
                
                throw error;
            }
        },
        
        // Flow variables
        set(key: string, value: unknown): void {
            flowVariables.set(key, value);
        },
        
        get<T = unknown>(key: string): T | undefined {
            return flowVariables.get(key) as T | undefined;
        },
        
        // Assertions
        expect,
        
        // Utilities
        log(...args: unknown[]): void {
            const message = args.map(arg => 
                typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)
            ).join(' ');
            logs.push(message);
            onLog?.(...args);
        },
        
        async sleep(ms: number): Promise<void> {
            return new Promise(resolve => setTimeout(resolve, ms));
        },
        
        info: flowInfo
    };
    
    // Helper functions
    
    function getFlowVariablesAsStrings(): Record<string, string> {
        const result: Record<string, string> = {};
        for (const [key, value] of flowVariables) {
            result[key] = typeof value === 'string' ? value : JSON.stringify(value);
        }
        return result;
    }
    
    function resolveRequestFromPath(pathOrId: string, collection?: UnifiedCollection) {
        if (!collection) {
            throw new Error('No collection loaded. Cannot resolve request path.');
        }
        
        // ID reference (e.g., '#req_abc123')
        if (pathOrId.startsWith('#')) {
            const id = pathOrId.slice(1);
            const request = findRequestById(collection, id);
            if (!request) {
                throw new Error(`Request not found by ID: ${id}`);
            }
            return request;
        }
        
        // Path reference (e.g., 'auth/login')
        const request = findRequestByPath(collection, pathOrId);
        if (!request) {
            throw new Error(`Request not found by path: ${pathOrId}`);
        }
        return request;
    }
    
    return flowApi;
}

/**
 * Find a request by ID in a collection
 */
function findRequestById(collection: UnifiedCollection, id: string): any | undefined {
    // Search in root requests
    for (const request of collection.items || []) {
        if (request.id === id) return request;
    }
    
    // Search in folders recursively
    function searchFolders(items: any[]): any | undefined {
        for (const item of items) {
            if (item.id === id) return item;
            if (item.items) {
                const found = searchFolders(item.items);
                if (found) return found;
            }
        }
        return undefined;
    }
    
    return searchFolders(collection.items || []);
}

/**
 * Find a request by path in a collection
 * Path format: "folder/subfolder/request-name"
 */
function findRequestByPath(collection: UnifiedCollection, path: string): any | undefined {
    const parts = path.split('/').map(p => p.trim()).filter(Boolean);
    
    // Debug: log collection structure
    console.log('[DEBUG findRequestByPath] Looking for path:', path);
    console.log('[DEBUG findRequestByPath] Parts:', parts);
    console.log('[DEBUG findRequestByPath] Collection items:', (collection.items || []).map((i: any) => ({ name: i.name, isFolder: !!i.items })));
    
    if (parts.length === 0) {
        return undefined;
    }
    
    let current: any[] = collection.items || [];
    
    // Navigate through folders
    for (let i = 0; i < parts.length - 1; i++) {
        const folderName = parts[i].toLowerCase();
        const folder = current.find(item => 
            item.items && slugify(item.name) === folderName
        );
        console.log(`[DEBUG findRequestByPath] Step ${i}: Looking for folder '${folderName}', found:`, folder ? folder.name : 'NOT FOUND');
        if (!folder) {
            return undefined;
        }
        current = folder.items;
    }
    
    // Find request in final location
    const requestName = parts[parts.length - 1].toLowerCase();
    console.log(`[DEBUG findRequestByPath] Looking for request '${requestName}' in`, current.map((i: any) => ({ name: i.name, slug: slugify(i.name), isFolder: !!i.items })));
    return current.find(item => 
        !item.items && slugify(item.name) === requestName
    );
}

/**
 * Convert name to slug for matching
 */
function slugify(name: string): string {
    return name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}

/**
 * Convert HTTP response to ForgeResponse
 */
function toForgeResponse(request: any, response: HttpResponse): ForgeResponse {
    return {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
        body: response.body,
        time: response.time,
        request: {
            method: request.method,
            url: request.url,
            headers: request.headers,
            body: request.body
        },
        cookies: parseCookies(response.headers)
    };
}

/**
 * Parse cookies from response headers
 */
function parseCookies(headers: Record<string, string>): Record<string, string> {
    const cookies: Record<string, string> = {};
    const setCookie = headers['set-cookie'] || headers['Set-Cookie'];
    
    if (!setCookie) return cookies;
    
    // Handle both single and multiple Set-Cookie headers
    const cookieStrings = Array.isArray(setCookie) ? setCookie : [setCookie];
    
    for (const cookie of cookieStrings) {
        const [nameValue] = cookie.split(';');
        const [name, value] = nameValue.split('=');
        if (name && value) {
            cookies[name.trim()] = value.trim();
        }
    }
    
    return cookies;
}

/**
 * Get assertion results from a flow runtime
 */
export function getAssertionResults(collector: AssertionCollector) {
    return collector.getResults();
}
