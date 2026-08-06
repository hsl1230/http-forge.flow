/**
 * Jest-like Expectation Implementation
 * 
 * Provides chainable assertions similar to Jest's expect API
 */

import type { AssertionResult, Expectation } from './interfaces';

/**
 * Error thrown when an assertion fails
 */
export class AssertionError extends Error {
    constructor(
        message: string,
        public readonly expected: unknown,
        public readonly actual: unknown
    ) {
        super(message);
        this.name = 'AssertionError';
    }
}

/**
 * Collector for soft assertions
 */
export class AssertionCollector {
    private results: AssertionResult[] = [];
    
    add(result: AssertionResult): void {
        this.results.push(result);
    }
    
    getResults(): AssertionResult[] {
        return [...this.results];
    }
    
    hasFailures(): boolean {
        return this.results.some(r => !r.passed);
    }
    
    getFailures(): AssertionResult[] {
        return this.results.filter(r => !r.passed);
    }
    
    clear(): void {
        this.results = [];
    }
}

/**
 * Format a value for display in error messages
 */
function formatValue(value: unknown): string {
    if (value === undefined) return 'undefined';
    if (value === null) return 'null';
    if (typeof value === 'string') return `"${value}"`;
    if (typeof value === 'object') {
        try {
            return JSON.stringify(value, null, 2);
        } catch {
            return String(value);
        }
    }
    return String(value);
}

/**
 * Deep equality check
 */
function deepEqual(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    if (a === null || b === null) return false;
    if (typeof a !== typeof b) return false;
    
    if (typeof a === 'object' && typeof b === 'object') {
        const aObj = a as Record<string, unknown>;
        const bObj = b as Record<string, unknown>;
        
        if (Array.isArray(a) && Array.isArray(b)) {
            if (a.length !== b.length) return false;
            return a.every((item, index) => deepEqual(item, b[index]));
        }
        
        const aKeys = Object.keys(aObj);
        const bKeys = Object.keys(bObj);
        
        if (aKeys.length !== bKeys.length) return false;
        
        return aKeys.every(key => deepEqual(aObj[key], bObj[key]));
    }
    
    return false;
}

/**
 * Get a nested property from an object using dot notation
 */
function getProperty(obj: unknown, path: string): { exists: boolean; value: unknown } {
    const parts = path.split('.');
    let current: unknown = obj;
    
    for (const part of parts) {
        if (current === null || current === undefined) {
            return { exists: false, value: undefined };
        }
        if (typeof current !== 'object') {
            return { exists: false, value: undefined };
        }
        const currentObj = current as Record<string, unknown>;
        if (!(part in currentObj)) {
            return { exists: false, value: undefined };
        }
        current = currentObj[part];
    }
    
    return { exists: true, value: current };
}

/**
 * Expectation implementation
 */
export class ExpectationImpl implements Expectation {
    private negated = false;
    
    constructor(
        private readonly actual: unknown,
        private readonly collector: AssertionCollector,
        private readonly isSoft = false
    ) {}
    
    get not(): Expectation {
        const negated = new ExpectationImpl(this.actual, this.collector, this.isSoft);
        negated.negated = !this.negated;
        return negated;
    }
    
    private assert(
        condition: boolean,
        message: string,
        expected: unknown,
        actual: unknown = this.actual
    ): void {
        const passed = this.negated ? !condition : condition;
        const finalMessage = this.negated ? `not ${message}` : message;
        
        const result: AssertionResult = {
            passed,
            message: finalMessage,
            expected,
            actual,
            soft: this.isSoft
        };
        
        this.collector.add(result);
        
        if (!passed && !this.isSoft) {
            throw new AssertionError(
                `Expected ${formatValue(actual)} ${finalMessage}`,
                expected,
                actual
            );
        }
    }
    
    // ===== Equality =====
    
    toBe(expected: unknown): void {
        this.assert(
            this.actual === expected,
            `to be ${formatValue(expected)}`,
            expected
        );
    }
    
    toEqual(expected: unknown): void {
        this.assert(
            deepEqual(this.actual, expected),
            `to equal ${formatValue(expected)}`,
            expected
        );
    }
    
    // ===== Truthiness =====
    
    toBeTruthy(): void {
        this.assert(
            Boolean(this.actual),
            'to be truthy',
            'truthy value'
        );
    }
    
    toBeFalsy(): void {
        this.assert(
            !this.actual,
            'to be falsy',
            'falsy value'
        );
    }
    
    toBeDefined(): void {
        this.assert(
            this.actual !== undefined,
            'to be defined',
            'defined value'
        );
    }
    
    toBeUndefined(): void {
        this.assert(
            this.actual === undefined,
            'to be undefined',
            undefined
        );
    }
    
    toBeNull(): void {
        this.assert(
            this.actual === null,
            'to be null',
            null
        );
    }
    
    // ===== Numbers =====
    
    toBeLessThan(max: number): void {
        const actual = this.actual as number;
        this.assert(
            typeof actual === 'number' && actual < max,
            `to be less than ${max}`,
            `< ${max}`
        );
    }
    
    toBeGreaterThan(min: number): void {
        const actual = this.actual as number;
        this.assert(
            typeof actual === 'number' && actual > min,
            `to be greater than ${min}`,
            `> ${min}`
        );
    }
    
    toBeLessThanOrEqual(max: number): void {
        const actual = this.actual as number;
        this.assert(
            typeof actual === 'number' && actual <= max,
            `to be less than or equal to ${max}`,
            `<= ${max}`
        );
    }
    
    toBeGreaterThanOrEqual(min: number): void {
        const actual = this.actual as number;
        this.assert(
            typeof actual === 'number' && actual >= min,
            `to be greater than or equal to ${min}`,
            `>= ${min}`
        );
    }
    
    // ===== Strings =====
    
    toMatch(pattern: RegExp | string): void {
        const actual = String(this.actual);
        const regex = typeof pattern === 'string' ? new RegExp(pattern) : pattern;
        this.assert(
            regex.test(actual),
            `to match ${pattern}`,
            pattern
        );
    }
    
    toContain(item: unknown): void {
        if (typeof this.actual === 'string') {
            const substring = String(item);
            this.assert(
                this.actual.includes(substring),
                `to contain "${substring}"`,
                substring
            );
        } else if (Array.isArray(this.actual)) {
            this.assert(
                this.actual.includes(item),
                `to contain ${formatValue(item)}`,
                item
            );
        } else {
            this.assert(
                false,
                `to contain ${formatValue(item)} (value is not a string or array)`,
                item
            );
        }
    }
    
    // ===== Arrays =====
    
    toHaveLength(length: number): void {
        const actual = this.actual as { length: number };
        this.assert(
            actual && typeof actual.length === 'number' && actual.length === length,
            `to have length ${length}`,
            length,
            actual?.length
        );
    }
    
    toContainEqual(item: unknown): void {
        if (!Array.isArray(this.actual)) {
            this.assert(
                false,
                `to contain equal ${formatValue(item)} (value is not an array)`,
                item
            );
            return;
        }
        
        const found = this.actual.some(element => deepEqual(element, item));
        this.assert(
            found,
            `to contain equal ${formatValue(item)}`,
            item
        );
    }
    
    // ===== Objects =====
    
    toHaveProperty(path: string, value?: unknown): void {
        const { exists, value: propValue } = getProperty(this.actual, path);
        
        if (arguments.length === 1) {
            // Only check existence
            this.assert(
                exists,
                `to have property "${path}"`,
                `property "${path}"`
            );
        } else {
            // Check existence and value
            this.assert(
                exists && deepEqual(propValue, value),
                `to have property "${path}" with value ${formatValue(value)}`,
                value,
                propValue
            );
        }
    }
    
    toMatchObject(expected: Record<string, unknown>): void {
        if (typeof this.actual !== 'object' || this.actual === null) {
            this.assert(
                false,
                `to match object ${formatValue(expected)} (value is not an object)`,
                expected
            );
            return;
        }
        
        const actualObj = this.actual as Record<string, unknown>;
        const matches = Object.entries(expected).every(([key, value]) => 
            deepEqual(actualObj[key], value)
        );
        
        this.assert(
            matches,
            `to match object ${formatValue(expected)}`,
            expected
        );
    }
    
    // ===== Types =====
    
    toBeInstanceOf(constructor: new (...args: unknown[]) => unknown): void {
        this.assert(
            this.actual instanceof constructor,
            `to be instance of ${constructor.name}`,
            constructor.name
        );
    }
}

/**
 * Create an expect function bound to a collector
 */
export function createExpect(collector: AssertionCollector) {
    const expectFn = (value: unknown): Expectation => {
        return new ExpectationImpl(value, collector, false);
    };
    
    expectFn.soft = (value: unknown): Expectation => {
        return new ExpectationImpl(value, collector, true);
    };
    
    return expectFn as {
        (value: unknown): Expectation;
        soft(value: unknown): Expectation;
    };
}
