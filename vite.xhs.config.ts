import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: false,
  define: { __XHS__: 'true', __TOY__: 'false', __WECHAT__: 'false' },
  // The HTML and classic script both live at the ZIP root.
  experimental: { renderBuiltUrl: (file) => './' + file },
  plugins: [
    {
      name: 'xhs-viewport',
      enforce: 'pre',
      transform(code, id) {
        if (!id.replaceAll('\\', '/').endsWith('/ui/styles.css')) return;
        // The host insets are already applied to the entire body.
        return (
          code
            .replace(/env\(safe-area-inset-\w+, 0px\)/g, '0px')
            // Chrome 61 needs comma syntax even when the channels are CSS variables.
            .replace('--accent-rgb: 39 224 255', '--accent-rgb: 39,224,255')
            .replace(/rgb\(var\(--accent-rgb\) \/ ([\d.]+)\)/g, 'rgba(var(--accent-rgb), $1)')
        );
      },
    },
  ],
  build: {
    outDir: 'dist-xhs',
    target: ['chrome61', 'es2017'],
    cssTarget: 'chrome61',
    sourcemap: false,
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: 'src/xhs/entry.ts',
      output: {
        format: 'iife',
        entryFileNames: 'game.js',
        assetFileNames: (asset) =>
          asset.names[0]?.endsWith('.css') ? 'game.css' : 'assets/[name]-[hash][extname]',
      },
    },
  },
});
