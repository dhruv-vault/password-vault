import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { type Plugin, defineConfig } from 'vite';

/** After building, writes dist/sw.js listing every app file, versioned by their contents. */
function serviceWorker(): Plugin {
  let dist = 'dist';
  return {
    name: 'vault-service-worker',
    apply: 'build',
    configResolved(config) {
      dist = config.build.outDir;
    },
    closeBundle() {
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const name of readdirSync(dir)) {
          const full = join(dir, name);
          if (statSync(full).isDirectory()) walk(full);
          else files.push(relative(dist, full).split('\\').join('/'));
        }
      };
      walk(dist);
      const appFiles = files.filter((f) => f !== 'sw-template.js' && f !== 'sw.js').sort();
      const hash = createHash('sha256');
      for (const f of appFiles) hash.update(f).update(readFileSync(join(dist, f)));
      const version = hash.digest('hex').slice(0, 16);
      const list = ['./', ...appFiles.map((f) => `./${f}`)];
      const sw = readFileSync(join(dist, 'sw-template.js'), 'utf8')
        .replace('__VERSION__', version)
        .replace('__FILES__', JSON.stringify(list));
      writeFileSync(join(dist, 'sw.js'), sw);
      rmSync(join(dist, 'sw-template.js'));
    },
  };
}

export default defineConfig({
  base: './',
  build: { target: 'es2022', sourcemap: false },
  plugins: [serviceWorker()],
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
