/**
 * CLI Reporter
 * 
 * Formats and outputs flow execution results
 */

import pc from 'picocolors';
import type { FlowResult } from './interfaces';

/**
 * Output format options
 */
export type OutputFormat = 'text' | 'json' | 'junit';

/**
 * Reporter options
 */
export interface ReporterOptions {
    /** Output format */
    format: OutputFormat;
    /** Verbose output */
    verbose?: boolean;
    /** Show timings */
    showTimings?: boolean;
}

/**
 * Summary of all flow results
 */
export interface ResultsSummary {
    total: number;
    passed: number;
    failed: number;
    duration: number;
}

/**
 * Reporter - formats and outputs results
 */
export class Reporter {
    constructor(private options: ReporterOptions) {}
    
    /**
     * Report results based on format
     */
    report(results: FlowResult[]): string {
        switch (this.options.format) {
            case 'json':
                return this.formatJson(results);
            case 'junit':
                return this.formatJunit(results);
            case 'text':
            default:
                return this.formatText(results);
        }
    }
    
    /**
     * Format as human-readable text
     */
    private formatText(results: FlowResult[]): string {
        const lines: string[] = [];
        const summary = this.getSummary(results);
        
        lines.push('');
        lines.push(pc.bold('HTTP Forge - Flow Runner'));
        lines.push('─'.repeat(50));
        lines.push('');
        
        for (const result of results) {
            const icon = result.passed ? pc.green('✓') : pc.red('✗');
            const name = result.flow.name;
            const duration = `${result.duration}ms`;
            
            lines.push(`${icon} ${name} ${pc.dim(`(${duration})`)}`);
            
            // Show error if failed
            if (!result.passed && result.error) {
                lines.push(`  ${pc.red(result.error.message)}`);
            }
            
            // Show assertion failures
            const failures = result.assertions.filter(a => !a.passed);
            if (failures.length > 0 && this.options.verbose) {
                for (const failure of failures) {
                    const soft = failure.soft ? pc.yellow(' (soft)') : '';
                    lines.push(`  ${pc.red('×')} ${failure.message}${soft}`);
                    if (failure.expected !== undefined) {
                        lines.push(`    Expected: ${pc.green(formatValue(failure.expected))}`);
                        lines.push(`    Actual:   ${pc.red(formatValue(failure.actual))}`);
                    }
                }
            }
            
            // Show requests in verbose mode
            if (this.options.verbose && result.requests.length > 0) {
                for (const req of result.requests) {
                    const reqIcon = req.success ? pc.dim('→') : pc.red('→');
                    const status = req.status ? `[${req.status}]` : '';
                    const time = req.time ? `${req.time}ms` : '';
                    lines.push(`  ${reqIcon} ${req.pathOrId} ${pc.dim(status)} ${pc.dim(time)}`);
                    
                    // Show pre-request script console output
                    if (req.preRequestLogs && req.preRequestLogs.length > 0) {
                        lines.push(`  ${pc.dim('│')} ${pc.cyan('[pre-request scripts]')}`);
                        for (const log of req.preRequestLogs) {
                            lines.push(`  ${pc.dim('│')}   ${pc.dim(log)}`);
                        }
                    }
                    
                    // Show post-response script console output
                    if (req.postResponseLogs && req.postResponseLogs.length > 0) {
                        lines.push(`  ${pc.dim('│')} ${pc.cyan('[post-response scripts]')}`);
                        for (const log of req.postResponseLogs) {
                            lines.push(`  ${pc.dim('│')}   ${pc.dim(log)}`);
                        }
                    }
                }
            }
            
            // Show logs in verbose mode
            if (this.options.verbose && result.logs.length > 0) {
                for (const log of result.logs) {
                    lines.push(`  ${pc.dim('│')} ${log}`);
                }
            }
        }
        
        lines.push('');
        lines.push('─'.repeat(50));
        
        // Summary line
        const summaryIcon = summary.failed === 0 ? pc.green('✓') : pc.red('✗');
        const summaryText = summary.failed === 0
            ? pc.green(`${summary.passed} passed`)
            : `${pc.green(`${summary.passed} passed`)}, ${pc.red(`${summary.failed} failed`)}`;
        
        lines.push(`${summaryIcon} ${summaryText} ${pc.dim(`(${summary.duration}ms)`)}`);
        lines.push('');
        
        return lines.join('\n');
    }
    
    /**
     * Format as JSON
     */
    private formatJson(results: FlowResult[]): string {
        const summary = this.getSummary(results);
        
        return JSON.stringify({
            summary,
            results: results.map(r => ({
                name: r.flow.name,
                path: r.flow.relativePath,
                passed: r.passed,
                duration: r.duration,
                error: r.error?.message,
                assertions: r.assertions,
                requests: r.requests,
                logs: r.logs
            }))
        }, null, 2);
    }
    
    /**
     * Format as JUnit XML
     */
    private formatJunit(results: FlowResult[]): string {
        const summary = this.getSummary(results);
        
        const lines: string[] = [];
        
        lines.push('<?xml version="1.0" encoding="UTF-8"?>');
        lines.push(`<testsuites name="HTTP Forge Flows" tests="${summary.total}" failures="${summary.failed}" time="${summary.duration / 1000}">`);
        
        lines.push(`  <testsuite name="flows" tests="${summary.total}" failures="${summary.failed}" time="${summary.duration / 1000}">`);
        
        for (const result of results) {
            const name = escapeXml(result.flow.name);
            const className = escapeXml(result.flow.relativePath);
            const time = result.duration / 1000;
            
            if (result.passed) {
                lines.push(`    <testcase name="${name}" classname="${className}" time="${time}" />`);
            } else {
                lines.push(`    <testcase name="${name}" classname="${className}" time="${time}">`);
                
                if (result.error) {
                    lines.push(`      <failure message="${escapeXml(result.error.message)}">`);
                    lines.push(`        ${escapeXml(result.error.stack || result.error.message)}`);
                    lines.push(`      </failure>`);
                } else {
                    const failures = result.assertions.filter(a => !a.passed);
                    for (const failure of failures) {
                        lines.push(`      <failure message="${escapeXml(failure.message)}" />`);
                    }
                }
                
                lines.push(`    </testcase>`);
            }
        }
        
        lines.push('  </testsuite>');
        lines.push('</testsuites>');
        
        return lines.join('\n');
    }
    
    /**
     * Calculate summary statistics
     */
    private getSummary(results: FlowResult[]): ResultsSummary {
        return {
            total: results.length,
            passed: results.filter(r => r.passed).length,
            failed: results.filter(r => !r.passed).length,
            duration: results.reduce((sum, r) => sum + r.duration, 0)
        };
    }
}

/**
 * Format value for display
 */
function formatValue(value: unknown): string {
    if (value === undefined) return 'undefined';
    if (value === null) return 'null';
    if (typeof value === 'string') return `"${value}"`;
    if (typeof value === 'object') {
        try {
            return JSON.stringify(value);
        } catch {
            return String(value);
        }
    }
    return String(value);
}

/**
 * Escape XML special characters
 */
function escapeXml(str: string): string {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}
