// Bündelt Quellcode, CSS und Schriften zu einer einzigen Datei: ../liga.html
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';

const here = new URL('.', import.meta.url);
const bundle = async (entry, extra = {}) => {
  const out = await build({
    entryPoints: [new URL(entry, here).pathname], bundle: true, minify: true, write: false,
    charset: 'utf8', target: 'es2021', loader: { '.woff2': 'dataurl' }, ...extra,
  });
  return out.outputFiles[0].text;
};

const js = (await bundle('src/main.js', { format: 'iife' })).replaceAll('</script', '<\\/script');
const css = await bundle('src/style.css');
const html = readFileSync(new URL('src/index.html', here), 'utf8')
  .replace('/*CSS*/', () => css)
  .replace('/*JS*/', () => js);
writeFileSync(new URL('../liga.html', here), html);
console.log(`liga.html: ${Math.round(html.length / 1024)} KB`);
