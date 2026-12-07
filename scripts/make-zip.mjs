// Gera organizador-cloudflare-pages.zip com o conteúdo de dist/ na raiz do ZIP.
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const out = resolve(process.argv[2] || 'organizador-cloudflare-pages.zip');
if (!existsSync('dist/index.html')) {
  console.error('Rode "npm run build" antes.');
  process.exit(1);
}
rmSync(out, { force: true });
execFileSync('zip', ['-r', '-X', '-q', out, '.'], { cwd: 'dist', stdio: 'inherit' });
console.log('ZIP criado:', out);
