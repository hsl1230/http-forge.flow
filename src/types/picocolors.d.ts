// Type declarations for modules without types
declare module 'picocolors' {
    interface Colors {
        // Formatters
        reset: (text: string | number) => string;
        bold: (text: string | number) => string;
        dim: (text: string | number) => string;
        italic: (text: string | number) => string;
        underline: (text: string | number) => string;
        inverse: (text: string | number) => string;
        hidden: (text: string | number) => string;
        strikethrough: (text: string | number) => string;
        
        // Colors
        black: (text: string | number) => string;
        red: (text: string | number) => string;
        green: (text: string | number) => string;
        yellow: (text: string | number) => string;
        blue: (text: string | number) => string;
        magenta: (text: string | number) => string;
        cyan: (text: string | number) => string;
        white: (text: string | number) => string;
        gray: (text: string | number) => string;
        
        // Background colors
        bgBlack: (text: string | number) => string;
        bgRed: (text: string | number) => string;
        bgGreen: (text: string | number) => string;
        bgYellow: (text: string | number) => string;
        bgBlue: (text: string | number) => string;
        bgMagenta: (text: string | number) => string;
        bgCyan: (text: string | number) => string;
        bgWhite: (text: string | number) => string;
        
        // Utils
        isColorSupported: boolean;
        createColors: (enabled?: boolean) => Colors;
    }
    
    const colors: Colors;
    export default colors;
    export = colors;
}
