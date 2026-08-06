/**
 * System CA Certificate Support
 * 
 * Injects system/corporate CA certificates into Node.js
 * This makes Node.js behave like VS Code (Electron) by using
 * the operating system's certificate store.
 * 
 * Supports:
 * - Windows: Uses win-ca to load certificates from Windows Certificate Store
 * - macOS: Uses mac-ca to load certificates from Keychain
 * - Linux: Uses NODE_EXTRA_CA_CERTS or auto-detects system cert bundle
 */

import * as fs from 'fs';

let initialized = false;

// Common Linux certificate bundle paths
const LINUX_CA_PATHS = [
    '/etc/ssl/certs/ca-certificates.crt',     // Debian/Ubuntu/Gentoo
    '/etc/pki/tls/certs/ca-bundle.crt',       // Fedora/RHEL/CentOS
    '/etc/ssl/ca-bundle.pem',                  // OpenSUSE
    '/etc/pki/tls/cacert.pem',                // OpenELEC
    '/etc/ssl/cert.pem',                       // Alpine Linux
];

/**
 * Find the system CA bundle on Linux
 */
function findLinuxCABundle(): string | null {
    for (const caPath of LINUX_CA_PATHS) {
        try {
            if (fs.existsSync(caPath)) {
                return caPath;
            }
        } catch {
            // Ignore access errors
        }
    }
    return null;
}

/**
 * Initialize system CA certificates
 * This should be called once at application startup
 * 
 * @returns true if system CA was successfully initialized
 */
export function initSystemCA(): boolean {
    if (initialized) {
        return true;
    }

    const platform = process.platform;

    try {
        if (platform === 'win32') {
            // Windows: Use win-ca to inject ALL certificates from Windows Certificate Store
            // This matches Electron/VS Code behavior by loading from all stores
            try {
                const winCa = require('win-ca');
                const https = require('https');
                const tls = require('tls');
                
                // Collect ALL certificates from ALL Windows certificate stores
                // winCa.each() iterates through all stores automatically
                const allCerts: string[] = [];
                winCa.each((cert: any) => {
                    // cert can be a Buffer (DER) or string (PEM)
                    // Convert to PEM if needed
                    if (Buffer.isBuffer(cert)) {
                        const pem = '-----BEGIN CERTIFICATE-----\n' + 
                            cert.toString('base64').match(/.{1,64}/g)?.join('\n') + 
                            '\n-----END CERTIFICATE-----';
                        allCerts.push(pem);
                    } else if (typeof cert === 'string') {
                        allCerts.push(cert);
                    }
                });
                
                // Combine Node.js built-in root CAs with Windows store CAs
                const builtInCAs = tls.rootCertificates || [];
                https.globalAgent.options.ca = [...builtInCAs, ...allCerts];
                
                console.log(`[SystemCA] Windows Certificate Store: ${allCerts.length} certificates loaded`);
                initialized = true;
                return true;
            } catch (e) {
                console.warn('[SystemCA] win-ca not available, falling back to Node.js built-in CAs');
            }
        } else if (platform === 'darwin') {
            // macOS: Use mac-ca to load from Keychain
            try {
                const macCa = require('mac-ca');
                macCa.addToGlobalAgent();
                console.log('[SystemCA] macOS Keychain certificates loaded');
                initialized = true;
                return true;
            } catch (e) {
                console.warn('[SystemCA] mac-ca not available, falling back to Node.js built-in CAs');
            }
        } else if (platform === 'linux') {
            // Linux: Check NODE_EXTRA_CA_CERTS first, then auto-detect
            if (process.env.NODE_EXTRA_CA_CERTS) {
                console.log('[SystemCA] Using NODE_EXTRA_CA_CERTS:', process.env.NODE_EXTRA_CA_CERTS);
                initialized = true;
                return true;
            }

            // Auto-detect system CA bundle
            const caBundle = findLinuxCABundle();
            if (caBundle) {
                // Set NODE_EXTRA_CA_CERTS for Node.js to use
                // Note: This only works if set before any HTTPS connections
                process.env.NODE_EXTRA_CA_CERTS = caBundle;
                console.log('[SystemCA] Linux CA bundle loaded:', caBundle);
                initialized = true;
                return true;
            } else {
                console.warn('[SystemCA] No Linux CA bundle found, using Node.js built-in CAs');
            }
        }
    } catch (error) {
        console.warn('[SystemCA] Failed to initialize system CA:', error);
    }

    return false;
}

/**
 * Check if system CA is available for the current platform
 */
export function isSystemCAAvailable(): boolean {
    const platform = process.platform;

    if (platform === 'win32') {
        try {
            require.resolve('win-ca');
            return true;
        } catch {
            return false;
        }
    } else if (platform === 'darwin') {
        try {
            require.resolve('mac-ca');
            return true;
        } catch {
            return false;
        }
    } else if (platform === 'linux') {
        // Check for NODE_EXTRA_CA_CERTS or auto-detectable CA bundle
        if (process.env.NODE_EXTRA_CA_CERTS) {
            return true;
        }
        return findLinuxCABundle() !== null;
    }

    return false;
}

/**
 * Get information about system CA status
 */
export function getSystemCAInfo(): { 
    platform: string; 
    available: boolean; 
    initialized: boolean;
    method?: string;
} {
    const platform = process.platform;
    let method: string | undefined;

    if (initialized) {
        if (platform === 'win32') {
            method = 'win-ca (Windows Certificate Store)';
        } else if (platform === 'darwin') {
            method = 'mac-ca (macOS Keychain)';
        } else if (platform === 'linux') {
            method = process.env.NODE_EXTRA_CA_CERTS 
                ? `NODE_EXTRA_CA_CERTS (${process.env.NODE_EXTRA_CA_CERTS})`
                : 'system CA bundle';
        }
    }

    return {
        platform,
        available: isSystemCAAvailable(),
        initialized,
        method
    };
}
