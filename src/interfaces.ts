/**
 * Flow API Interfaces
 * 
 * Defines the 'f' object passed to flow functions
 * and related types for the standalone runner.
 */

import type { HttpResponse, RequestOverrides } from '@http-forge/core';

// ============================================================
// Flow Metadata
// ============================================================

/**
 * Metadata about a discovered Flow file
 */
export interface FlowInfo {
    /** Unique identifier for this flow */
    id: string;
    /** Human-readable name (derived from filename) */
    name: string;
    /** Absolute path to the flow file */
    filePath: string;
    /** Relative path from forge root */
    relativePath: string;
    /** Last modified timestamp */
    lastModified: number;
}

// ============================================================
// Flow Function
// ============================================================

/**
 * Flow function signature - what user exports from .flow.js
 * 
 * @example
 * ```javascript
 * // flows/login.flow.js
 * export default async function(f) {
 *     const res = await f.send('auth/login');
 *     f.expect(res.status).toBe(200);
 * }
 * ```
 */
export type FlowFunction = (f: FlowAPI) => Promise<void>;

// ============================================================
// Response Types
// ============================================================

/**
 * Response from f.send() - extends HttpResponse with request info
 */
export interface ForgeResponse extends HttpResponse {
    /** The actual request that was sent (after interpolation) */
    request: {
        method: string;
        url: string;
        headers: Record<string, string>;
        body?: string;
    };
    /** Cookies returned by the response */
    cookies: Record<string, string>;
}

// ============================================================
// Expectation API (Jest-like)
// ============================================================

/**
 * Jest-like expectation chain
 * 
 * @example
 * ```javascript
 * f.expect(res.status).toBe(200);
 * f.expect(res.body).toHaveProperty('token');
 * f.expect(res.time).toBeLessThan(1000);
 * f.expect(value).not.toBe(null);
 * ```
 */
export interface Expectation {
    /** Negates the expectation */
    not: Expectation;
    
    // Equality
    /** Strict equality (===) */
    toBe(expected: unknown): void;
    /** Deep equality */
    toEqual(expected: unknown): void;
    
    // Truthiness
    toBeTruthy(): void;
    toBeFalsy(): void;
    toBeDefined(): void;
    toBeUndefined(): void;
    toBeNull(): void;
    
    // Numbers
    toBeLessThan(max: number): void;
    toBeGreaterThan(min: number): void;
    toBeLessThanOrEqual(max: number): void;
    toBeGreaterThanOrEqual(min: number): void;
    
    // Strings and Arrays
    toMatch(pattern: RegExp | string): void;
    toContain(item: unknown): void;
    
    // Arrays
    toHaveLength(length: number): void;
    toContainEqual(item: unknown): void;
    
    // Objects
    toHaveProperty(path: string, value?: unknown): void;
    toMatchObject(expected: Record<string, unknown>): void;
    
    // Types
    toBeInstanceOf(constructor: new (...args: unknown[]) => unknown): void;
}

/**
 * Expect function with soft assertion support
 */
export interface ExpectFunction {
    (value: unknown): Expectation;
    /** Soft assertion - logs failure but continues execution */
    soft(value: unknown): Expectation;
}

// ============================================================
// Environment API
// ============================================================

/**
 * Environment variable access
 */
export interface EnvAPI {
    /**
     * Get an environment variable
     * @param key Variable name
     * @returns Variable value or undefined
     */
    get(key: string): string | undefined;
    
    /**
     * Set an environment variable (persists to environment file)
     * @param key Variable name
     * @param value Variable value
     */
    set(key: string, value: string): void;
    
    /**
     * Get all environment variables
     */
    all(): Record<string, string>;
}

// ============================================================
// Flow API (the 'f' object)
// ============================================================

/**
 * The 'f' object passed to flow functions
 * 
 * @example
 * ```javascript
 * export default async function(f) {
 *     // Switch environment
 *     f.use('staging');
 *     
 *     // Send request
 *     const res = await f.send('auth/login', {
 *         body: { username: 'test', password: 'secret' }
 *     });
 *     
 *     // Assert
 *     f.expect(res.status).toBe(200);
 *     
 *     // Store for later
 *     f.set('token', res.body.token);
 *     
 *     // Use in another request
 *     const profile = await f.send('user/profile', {
 *         headers: { Authorization: `Bearer ${f.get('token')}` }
 *     });
 * }
 * ```
 */
export interface FlowAPI {
    // ===== Environment =====
    
    /**
     * Switch to a different environment
     * @param environmentName Name of environment (e.g., 'dev', 'staging', 'prod')
     */
    use(environmentName: string): void;
    
    /**
     * Environment variable access
     */
    env: EnvAPI;

    // ===== Request Execution =====
    
    /**
     * Send an HTTP request
     * 
     * @param pathOrId Request path (e.g., 'auth/login') or ID (e.g., '#req_abc123')
     * @param overrides Optional overrides for the request
     * @returns Response with status, body, headers, timing, etc.
     * 
     * @example
     * ```javascript
     * // Simple request
     * const res = await f.send('auth/login');
     * 
     * // With body override
     * const res = await f.send('auth/login', {
     *     body: { username: 'test', password: 'secret' }
     * });
     * 
     * // With path params
     * const res = await f.send('users/get-user', {
     *     params: { userId: '123' }
     * });
     * ```
     */
    send(pathOrId: string, overrides?: RequestOverrides): Promise<ForgeResponse>;

    // ===== Flow Variables (temporary, this flow only) =====
    
    /**
     * Set a flow-scoped variable
     * @param key Variable name
     * @param value Variable value (any type)
     */
    set(key: string, value: unknown): void;
    
    /**
     * Get a flow-scoped variable
     * @param key Variable name
     * @returns Variable value or undefined
     */
    get<T = unknown>(key: string): T | undefined;

    // ===== Assertions =====
    
    /**
     * Create an expectation for assertions
     * 
     * @example
     * ```javascript
     * f.expect(res.status).toBe(200);
     * f.expect(res.body).toHaveProperty('token');
     * f.expect(res.time).toBeLessThan(1000);
     * 
     * // Soft assertion (continues on failure)
     * f.expect.soft(res.body.optional).toBeDefined();
     * ```
     */
    expect: ExpectFunction;
    
    // ===== Utilities =====
    
    /**
     * Log a message to the console/output
     * @param args Values to log
     */
    log(...args: unknown[]): void;
    
    /**
     * Wait for a specified time
     * @param ms Milliseconds to wait
     */
    sleep(ms: number): Promise<void>;
    
    /**
     * Information about the current flow
     */
    info: FlowInfo;
}

// ============================================================
// Flow Execution Results
// ============================================================

/**
 * Result of a single assertion
 */
export interface AssertionResult {
    /** Whether the assertion passed */
    passed: boolean;
    /** Description of what was expected */
    message: string;
    /** Expected value (for display) */
    expected?: unknown;
    /** Actual value received */
    actual?: unknown;
    /** Whether this was a soft assertion */
    soft: boolean;
}

/**
 * Result of a single request in the flow
 */
export interface RequestResult {
    /** Request path or ID */
    pathOrId: string;
    /** Whether the request succeeded */
    success: boolean;
    /** Response status code */
    status?: number;
    /** Response time in ms */
    time?: number;
    /** Error message if failed */
    error?: string;
    /** Pre-request script console output */
    preRequestLogs?: string[];
    /** Post-response script console output */
    postResponseLogs?: string[];
}

/**
 * Result of executing a flow
 */
export interface FlowResult {
    /** Flow information */
    flow: FlowInfo;
    /** Whether the flow passed */
    passed: boolean;
    /** Total execution time in ms */
    duration: number;
    /** Error if flow failed */
    error?: Error;
    /** All assertions made */
    assertions: AssertionResult[];
    /** All requests made */
    requests: RequestResult[];
    /** Console log output */
    logs: string[];
}

// ============================================================
// Execution Options
// ============================================================

/**
 * Options for flow execution
 */
export interface FlowExecutionOptions {
    /** Environment to use */
    environment?: string;
    /** Stop on first failure */
    stopOnError?: boolean;
    /** Timeout for the entire flow (ms) */
    timeout?: number;
    /** Variables to inject */
    variables?: Record<string, string>;
    /** Skip all scripts (collection/folder/request level) */
    skipScripts?: boolean;
}

/**
 * Options for CLI runner
 */
export interface RunnerOptions extends FlowExecutionOptions {
    /** Output format */
    format?: 'text' | 'json' | 'junit';
    /** Fail fast - stop on first flow failure */
    failFast?: boolean;
    /** Pattern to match flow files */
    patterns?: string[];
    /** Verbose output */
    verbose?: boolean;
}
