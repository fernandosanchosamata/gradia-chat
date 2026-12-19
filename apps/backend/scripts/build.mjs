import { build } from 'esbuild';

await build({
  entryPoints: ['src/index.ts', 'src/application/channel-worker.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  packages: 'external',
  outdir: 'dist',
  outbase: 'src',
  sourcemap: true,
  target: 'node24',
});
