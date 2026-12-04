import { defineConfig } from 'vite';

// Two builds:
//   npm run build            -> dist/           self-contained: fonts and three.js bundled in
//   npm run build:artifact   -> dist-artifact/  for the Claude artifact: only the game's own code is
//                                               shipped; three.js and the Fredoka font load from
//                                               CDNs the artifact page is allowed to use.
const THREE_VERSION = '0.187.0';
const THREE_CDN = `https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/build/three.module.js`;
const THREE_ADDONS_CDN = `https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/examples/jsm/`;
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&display=swap';

const LOCAL_FONTS = [500, 600, 700].map((w) => `import '@fontsource/fredoka/latin-${w}.css';`).join('\n');

export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact';
  return {
    // relative base so the built game works from any folder (GitHub Pages, itch.io, a CDN...)
    base: './',
    server: { port: 5173, host: true },
    build: {
      target: 'es2020',
      chunkSizeWarningLimit: 1500,
      outDir: artifact ? 'dist-artifact' : 'dist',
      rollupOptions: artifact ? { external: (id) => id === 'three' || id.startsWith('three/addons/') } : {},
      // the artifact ships only the game's own code (every browser that runs it has modulepreload)
      modulePreload: artifact ? { polyfill: false } : true,
    },
    plugins: [
      {
        name: 'isleforge-build-flavour',
        resolveId(id) {
          return id === 'virtual:fonts' ? '\0virtual:fonts' : null;
        },
        load(id) {
          if (id !== '\0virtual:fonts') return null;
          return artifact ? 'export {};' : LOCAL_FONTS;
        },
        transformIndexHtml(html) {
          if (!artifact) return html;
          const head = [
            `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>`,
            `<link rel="stylesheet" href="${FONT_CSS}">`,
            `<script type="importmap">{ "imports": { "three": "${THREE_CDN}", "three/addons/": "${THREE_ADDONS_CDN}" } }</script>`,
          ].join('\n    ');
          return html.replace('</title>', `</title>\n    ${head}`);
        },
      },
    ],
  };
});
