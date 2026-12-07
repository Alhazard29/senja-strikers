/* Senja Strikers — main.ts
 * Program/v1 entrypoint (Node 22, standard library only). It copies the
 * game and its screenshots into the output directory and writes
 * /output/dossier.json with buildDossier from vendor/makefun-game.ts.
 * Deterministic: no dates, no randomness in anything it writes.
 * It never chmods, chowns or removes the output directory itself.
 */
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = new URL('.', import.meta.url).pathname;
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

/* Files the grader reads as another user must be world-readable, and the
 * folders world-traversable, from the moment they are made. The output
 * directory itself is never chmodded, chowned or removed: the grader owns
 * it, not this program. */
process.umask(0o022);

function copyTree(src: string, dest: string): void {
  if (!existsSync(src)) return;
  cpSync(src, dest, { recursive: true, dereference: true });
}

/* Normalize permissions on everything this program wrote inside out/:
 * 0644 for files, 0755 for directories. Walks only inside outDir. */
function normalizePermissions(dir: string): void {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      chmodSync(p, 0o755);
      normalizePermissions(p);
    } else if (st.isFile()) {
      chmodSync(p, 0o644);
    }
  }
}

function main(): void {
  mkdirSync(outDir, { recursive: true });
  copyTree(join(repoRoot, 'game'), join(outDir, 'game'));
  copyTree(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'));
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  normalizePermissions(outDir);

  const dossier = buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 256 * 1024 },
    game_max_files: 993,
    game_max_bytes: 48 * 1024 * 1024,
    game_path_max_bytes: 1000
  });
  writeFileSync(join(outDir, 'dossier.json'), dossier);
}

main();
