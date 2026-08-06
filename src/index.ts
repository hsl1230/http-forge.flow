/**
 * @http-forge/standalone
 * 
 * Standalone HTTP API testing with code flows
 * 
 * This package provides:
 * - FlowRuntime (the 'f' object) for writing API tests
 * - Jest-like expect assertions
 * - CLI runner for .flow.js files
 * - Programmatic flow execution
 */

// Core runtime
export { FlowDiscovery } from './flow-discovery';
export { FlowExecutor } from './flow-executor';
export { createFlowRuntime, type FlowRuntimeOptions } from './flow-runtime';
export { Reporter, type OutputFormat, type ReporterOptions } from './reporter';

// Expectation system
export {
    AssertionCollector,
    AssertionError, ExpectationImpl, createExpect
} from './expectation';

// Types and interfaces
export type {
    AssertionResult,
    // Assertion types
    Expectation,
    // Core flow types
    FlowAPI, FlowExecutionOptions, FlowFunction,
    FlowInfo, FlowResult,

    // Response types
    ForgeResponse,
    // Result types
    RequestResult
} from './interfaces';

