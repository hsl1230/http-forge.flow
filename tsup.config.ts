import { defineConfig } from 'tsup';

export default defineConfig([
    // Main library
    {
        entry: ['src/index.ts'],
        format: ['cjs', 'esm'],
        dts: true,
        sourcemap: true,
        clean: true,
        target: 'es2022',
        outDir: 'dist',
        external: ['@http-forge/core']
    },
    // CLI
    {
        entry: ['src/cli.ts'],
        format: ['cjs'],
        sourcemap: true,
        target: 'es2022',
        outDir: 'dist',
        banner: {
            js: '#!/usr/bin/env node'
        },
        // win-ca has native modules, needs to be external
        external: ['@http-forge/core', 'win-ca', 'mac-ca']
    }
]);
