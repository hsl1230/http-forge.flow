/**
 * Flow Discovery
 * 
 * Discovers .flow.js files in a directory
 */

import * as fs from 'fs';
import * as path from 'path';

// Using promisified glob for cross-version compatibility
const globAsync = (pattern: string, options: { cwd: string; ignore: string[]; absolute?: boolean; nodir?: boolean; follow?: boolean }): Promise<string[]> => {
    return new Promise((resolve, reject) => {
        // Dynamic require to avoid type issues with different glob versions
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const glob = require('glob');
        glob(pattern, options, (err: Error | null, matches: string[]) => {
            if (err) reject(err);
            else resolve(matches);
        });
    });
};

import type { FlowInfo } from './interfaces';

/**
 * Options for flow discovery
 */
export interface DiscoveryOptions {
    /** File patterns to match (default: ['*.flow.js', '*.flow.mjs']) */
    patterns?: string[];
    /** Patterns to ignore */
    ignore?: string[];
    /** Follow symlinks */
    followSymlinks?: boolean;
}

/**
 * Flow Discovery - finds .flow.js files
 */
export class FlowDiscovery {
    private readonly defaultPatterns = ['**/*.flow.js', '**/*.flow.mjs'];
    private readonly defaultIgnore = ['**/node_modules/**', '**/dist/**', '**/.git/**'];
    
    constructor(private readonly baseDir: string) {}
    
    /**
     * Find all flow files matching patterns
     * 
     * @param patterns Optional glob patterns to match
     * @param options Discovery options
     * @returns Array of FlowInfo objects
     */
    async findFlows(
        patterns?: string[],
        options: DiscoveryOptions = {}
    ): Promise<FlowInfo[]> {
        const searchPatterns = patterns?.length ? patterns : (options.patterns || this.defaultPatterns);
        const ignorePatterns = options.ignore || this.defaultIgnore;
        
        // Normalize base directory
        const basePath = path.resolve(this.baseDir);
        
        // Find matching files
        const files: string[] = [];
        
        for (const pattern of searchPatterns) {
            const matches = await globAsync(pattern, {
                cwd: basePath,
                ignore: ignorePatterns,
                absolute: false,
                nodir: true,
                follow: options.followSymlinks ?? false
            });
            
            files.push(...matches);
        }
        
        // Remove duplicates and sort
        const uniqueFiles = [...new Set(files)].sort();
        
        // Convert to FlowInfo
        const flows: FlowInfo[] = [];
        
        for (const relativePath of uniqueFiles) {
            const absolutePath = path.join(basePath, relativePath);
            
            try {
                const stats = fs.statSync(absolutePath);
                
                flows.push({
                    id: this.generateId(relativePath),
                    name: this.extractName(relativePath),
                    filePath: absolutePath,
                    relativePath,
                    lastModified: stats.mtimeMs
                });
            } catch {
                // Skip files that can't be accessed
                continue;
            }
        }
        
        return flows;
    }
    
    /**
     * Find flows synchronously
     */
    findFlowsSync(
        patterns?: string[],
        options: DiscoveryOptions = {}
    ): FlowInfo[] {
        const searchPatterns = patterns?.length ? patterns : (options.patterns || this.defaultPatterns);
        const ignorePatterns = options.ignore || this.defaultIgnore;
        
        const basePath = path.resolve(this.baseDir);
        const flows: FlowInfo[] = [];
        
        // Simple recursive directory scan
        const scanDir = (dir: string, prefix: string = ''): void => {
            let entries: fs.Dirent[];
            
            try {
                entries = fs.readdirSync(dir, { withFileTypes: true });
            } catch {
                return;
            }
            
            for (const entry of entries) {
                const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
                const absolutePath = path.join(dir, entry.name);
                
                // Check ignore patterns
                if (this.matchesIgnore(relativePath, ignorePatterns)) {
                    continue;
                }
                
                if (entry.isDirectory()) {
                    scanDir(absolutePath, relativePath);
                } else if (entry.isFile()) {
                    if (this.matchesPattern(relativePath, searchPatterns)) {
                        try {
                            const stats = fs.statSync(absolutePath);
                            flows.push({
                                id: this.generateId(relativePath),
                                name: this.extractName(relativePath),
                                filePath: absolutePath,
                                relativePath,
                                lastModified: stats.mtimeMs
                            });
                        } catch {
                            // Skip
                        }
                    }
                }
            }
        };
        
        scanDir(basePath);
        
        return flows.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
    }
    
    /**
     * Get a single flow by path
     */
    getFlow(filePath: string): FlowInfo | null {
        const absolutePath = path.isAbsolute(filePath) 
            ? filePath 
            : path.join(this.baseDir, filePath);
        
        if (!fs.existsSync(absolutePath)) {
            return null;
        }
        
        try {
            const stats = fs.statSync(absolutePath);
            const relativePath = path.relative(this.baseDir, absolutePath);
            
            return {
                id: this.generateId(relativePath),
                name: this.extractName(relativePath),
                filePath: absolutePath,
                relativePath,
                lastModified: stats.mtimeMs
            };
        } catch {
            return null;
        }
    }
    
    /**
     * Generate a unique ID from file path
     */
    private generateId(relativePath: string): string {
        // Use path as ID, replacing special chars
        return relativePath
            .replace(/\\/g, '/')
            .replace(/\.flow\.(js|mjs)$/, '')
            .replace(/[^a-zA-Z0-9_/-]/g, '_');
    }
    
    /**
     * Extract human-readable name from path
     */
    private extractName(relativePath: string): string {
        const basename = path.basename(relativePath, path.extname(relativePath));
        
        // Remove .flow suffix if present
        const name = basename.replace(/\.flow$/, '');
        
        // Convert kebab-case or snake_case to Title Case
        return name
            .replace(/[-_]/g, ' ')
            .replace(/\b\w/g, c => c.toUpperCase());
    }
    
    /**
     * Check if path matches any pattern
     */
    private matchesPattern(relativePath: string, patterns: string[]): boolean {
        for (const pattern of patterns) {
            if (this.simpleMatch(relativePath, pattern)) {
                return true;
            }
        }
        return false;
    }
    
    /**
     * Check if path matches any ignore pattern
     */
    private matchesIgnore(relativePath: string, patterns: string[]): boolean {
        for (const pattern of patterns) {
            if (this.simpleMatch(relativePath, pattern)) {
                return true;
            }
        }
        return false;
    }
    
    /**
     * Simple glob matching (for sync operations)
     */
    private simpleMatch(str: string, pattern: string): boolean {
        // Normalize slashes
        str = str.replace(/\\/g, '/');
        pattern = pattern.replace(/\\/g, '/');
        
        // Handle **
        if (pattern.includes('**')) {
            const parts = pattern.split('**');
            if (parts.length === 2) {
                const [prefix, suffix] = parts;
                const prefixOk = !prefix || str.startsWith(prefix.replace(/\/$/, ''));
                const suffixOk = !suffix || str.endsWith(suffix.replace(/^\//, ''));
                return prefixOk && suffixOk;
            }
        }
        
        // Simple wildcard match
        const regex = new RegExp(
            '^' + pattern
                .replace(/[.+^${}()|[\]\\]/g, '\\$&')
                .replace(/\*/g, '.*')
                .replace(/\?/g, '.') + '$'
        );
        
        return regex.test(str);
    }
}

/**
 * Find flows in a directory (convenience function)
 */
export async function findFlows(
    baseDir: string,
    patterns?: string[],
    options?: DiscoveryOptions
): Promise<FlowInfo[]> {
    const discovery = new FlowDiscovery(baseDir);
    return discovery.findFlows(patterns, options);
}
