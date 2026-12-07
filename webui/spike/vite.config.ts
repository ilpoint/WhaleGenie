import { defineConfig, type Plugin, type Rollup } from 'vite';

/**
 * spaik 构建：复用主配置的内联策略，验证 canvas-flow 能被压进一个自包含 HTML。
 * 与正式构建分开，产物在 webui/dist-spike，不参与应用打包。
 */
function inlineBundle(): Plugin {
  return {
    name: 'inline-bundle-spike',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      let html: Rollup.OutputAsset | undefined;
      for (const entry of Object.values(bundle)) {
        if (entry.type === 'asset' && entry.fileName.endsWith('.html')) {
          html = entry;
        }
      }
      if (!html) {
        throw new Error('spike inline-bundle: no index.html');
      }

      let source = typeof html.source === 'string' ? html.source : new TextDecoder().decode(html.source);
      for (const entry of Object.values(bundle)) {
        if (entry.type === 'chunk' && entry.isEntry) {
          const code = entry.code.replace(/<\/script/gi, '<\\/script');
          source = replaceTag(source, '<script type="module" crossorigin', `<script type="module">\n${code}\n</script>`);
          entry.code = '';
          delete bundle[entry.fileName];
        }
      }
      for (const entry of Object.values(bundle)) {
        if (entry.type === 'asset' && entry.fileName.endsWith('.css')) {
          const css = typeof entry.source === 'string' ? entry.source : new TextDecoder().decode(entry.source);
          source = replaceTag(source, '<link rel="stylesheet" crossorigin', `<style>\n${css}\n</style>`);
          delete bundle[entry.fileName];
        }
      }
      html.source = source;
    },
  };
}

function replaceTag(html: string, prefix: string, replacement: string): string {
  const start = html.indexOf(prefix);
  if (start < 0) {
    throw new Error(`spike inline-bundle: no tag starting with ${JSON.stringify(prefix)}`);
  }
  const end = html.indexOf('>', start);
  if (end < 0) {
    throw new Error(`spike inline-bundle: tag starting with ${JSON.stringify(prefix)} is not closed`);
  }
  return html.slice(0, start) + replacement + html.slice(end + 1);
}

export default defineConfig({
  root: import.meta.dirname,
  base: './',
  build: {
    outDir: '../dist-spike',
    emptyOutDir: true,
    cssCodeSplit: false,
    assetsInlineLimit: 100_000_000,
    rollupOptions: {
      output: { inlineDynamicImports: true },
    },
  },
  plugins: [inlineBundle()],
});