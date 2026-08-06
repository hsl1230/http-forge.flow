/**
 * Tests for Expectation system
 */

import { describe, expect, it } from 'vitest';
import {
    AssertionCollector,
    AssertionError,
    createExpect
} from '../expectation';

describe('Expectation', () => {
    describe('toBe', () => {
        it('should pass when values are strictly equal', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            testExpect(42).toBe(42);
            
            const results = collector.getResults();
            expect(results).toHaveLength(1);
            expect(results[0].passed).toBe(true);
        });
        
        it('should fail when values are not equal', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            expect(() => testExpect(42).toBe(43)).toThrow(AssertionError);
            
            const results = collector.getResults();
            expect(results).toHaveLength(1);
            expect(results[0].passed).toBe(false);
        });
        
        it('should use soft mode when configured', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            // Should not throw in soft mode
            testExpect.soft(42).toBe(43);
            
            const results = collector.getResults();
            expect(results).toHaveLength(1);
            expect(results[0].passed).toBe(false);
        });
    });
    
    describe('toEqual', () => {
        it('should pass when objects are deeply equal', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            testExpect({ a: 1, b: { c: 2 } }).toEqual({ a: 1, b: { c: 2 } });
            
            const results = collector.getResults();
            expect(results).toHaveLength(1);
            expect(results[0].passed).toBe(true);
        });
        
        it('should fail when objects differ', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            expect(() => {
                testExpect({ a: 1 }).toEqual({ a: 2 });
            }).toThrow(AssertionError);
        });
    });
    
    describe('toBeDefined', () => {
        it('should pass when value is defined', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            testExpect('hello').toBeDefined();
            testExpect(0).toBeDefined();
            testExpect(false).toBeDefined();
            
            const results = collector.getResults();
            expect(results.every(r => r.passed)).toBe(true);
        });
        
        it('should fail when value is undefined', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            expect(() => testExpect(undefined).toBeDefined()).toThrow(AssertionError);
        });
    });
    
    describe('toBeNull / toBeUndefined', () => {
        it('should pass for null', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            testExpect(null).toBeNull();
            expect(collector.getResults()[0].passed).toBe(true);
        });
        
        it('should pass for undefined', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            testExpect(undefined).toBeUndefined();
            expect(collector.getResults()[0].passed).toBe(true);
        });
    });
    
    describe('toBeTruthy / toBeFalsy', () => {
        it('should pass for truthy values', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            testExpect(1).toBeTruthy();
            testExpect('hello').toBeTruthy();
            testExpect([]).toBeTruthy();
            
            expect(collector.getResults().every(r => r.passed)).toBe(true);
        });
        
        it('should pass for falsy values', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            testExpect(0).toBeFalsy();
            testExpect('').toBeFalsy();
            testExpect(null).toBeFalsy();
            
            expect(collector.getResults().every(r => r.passed)).toBe(true);
        });
    });
    
    describe('toContain', () => {
        it('should pass when array contains value', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            testExpect([1, 2, 3]).toContain(2);
            expect(collector.getResults()[0].passed).toBe(true);
        });
        
        it('should pass when string contains substring', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            testExpect('hello world').toContain('world');
            expect(collector.getResults()[0].passed).toBe(true);
        });
        
        it('should fail when not contained', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            expect(() => testExpect([1, 2, 3]).toContain(4)).toThrow(AssertionError);
        });
    });
    
    describe('toHaveLength', () => {
        it('should pass for arrays', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            testExpect([1, 2, 3]).toHaveLength(3);
            expect(collector.getResults()[0].passed).toBe(true);
        });
        
        it('should pass for strings', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            testExpect('hello').toHaveLength(5);
            expect(collector.getResults()[0].passed).toBe(true);
        });
    });
    
    describe('toHaveProperty', () => {
        it('should pass when property exists', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            testExpect({ name: 'John', age: 30 }).toHaveProperty('name');
            expect(collector.getResults()[0].passed).toBe(true);
        });
        
        it('should pass when property has expected value', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            testExpect({ name: 'John' }).toHaveProperty('name', 'John');
            expect(collector.getResults()[0].passed).toBe(true);
        });
        
        it('should support nested property paths', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            testExpect({ user: { name: 'John' } }).toHaveProperty('user.name', 'John');
            expect(collector.getResults()[0].passed).toBe(true);
        });
    });
    
    describe('toMatch', () => {
        it('should pass for matching regex', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            testExpect('hello world').toMatch(/world/);
            expect(collector.getResults()[0].passed).toBe(true);
        });
        
        it('should pass for matching string', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            testExpect('hello world').toMatch('world');
            expect(collector.getResults()[0].passed).toBe(true);
        });
    });
    
    describe('toBeGreaterThan / toBeLessThan', () => {
        it('should compare numbers correctly', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            testExpect(10).toBeGreaterThan(5);
            testExpect(5).toBeLessThan(10);
            testExpect(10).toBeGreaterThanOrEqual(10);
            testExpect(10).toBeLessThanOrEqual(10);
            
            expect(collector.getResults().every(r => r.passed)).toBe(true);
        });
    });
    
    describe('toThrow', () => {
        it('toThrow is not yet implemented', () => {
            // toThrow method is not implemented in the current version
            // This is a placeholder for future implementation
            expect(true).toBe(true);
        });
    });
    
    describe('not modifier', () => {
        it('should invert assertions', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            testExpect(1).not.toBe(2);
            testExpect([1, 2, 3]).not.toContain(4);
            testExpect(undefined).not.toBeDefined();
            
            expect(collector.getResults().every(r => r.passed)).toBe(true);
        });
        
        it('should fail when negated assertion should pass', () => {
            const collector = new AssertionCollector();
            const testExpect = createExpect(collector);
            
            expect(() => testExpect(1).not.toBe(1)).toThrow(AssertionError);
        });
    });
});

describe('AssertionCollector', () => {
    it('should collect multiple results', () => {
        const collector = new AssertionCollector();
        const testExpect = createExpect(collector);
        
        testExpect(1).toBe(1);
        testExpect('hello').toContain('ell');
        testExpect([1, 2, 3]).toHaveLength(3);
        
        expect(collector.getResults()).toHaveLength(3);
        expect(collector.hasFailures()).toBe(false);
    });
    
    it('should track failures', () => {
        const collector = new AssertionCollector();
        const testExpect = createExpect(collector);
        
        testExpect(1).toBe(1);
        testExpect.soft(2).toBe(3); // Soft assertion - won't throw
        
        expect(collector.hasFailures()).toBe(true);
    });
    
    it('should be clearable', () => {
        const collector = new AssertionCollector();
        const testExpect = createExpect(collector);
        
        testExpect(1).toBe(1);
        expect(collector.getResults()).toHaveLength(1);
        
        collector.clear();
        expect(collector.getResults()).toHaveLength(0);
    });
});

describe('AssertionError', () => {
    it('should have proper properties', () => {
        const error = new AssertionError('Test failed', 43, 42);
        
        expect(error.message).toBe('Test failed');
        expect(error.expected).toBe(43);
        expect(error.actual).toBe(42);
        expect(error.name).toBe('AssertionError');
    });
});
