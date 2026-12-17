import esbuild from 'esbuild';
import process from 'process';

const watch = process.argv.includes('--watch');
const context = await esbuild.context({
  entryPoints: ['main.ts'],
  bundle: true,
  external: ['obsidian'],
  format: 'cjs',
  target: 'es2018',
  logLevel: 'info',
  sourcemap: watch ? 'inline' : false,
  treeShaking: true,
  outfile: 'main.js',
});

if (watch) await context.watch();
else await context.rebuild().finally(() => context.dispose());
