/* Genera assets/og/<slug>.jpg (1200×630, menos de 300 KB) con la primera imagen de cada proyecto,
   recortada al centro. Se corre a mano en la Mac (usa sips) cuando cambia la primera foto o hay un
   proyecto nuevo, y las imágenes se commitean:  node scripts/og-images.mjs [slug ...]
   Sin slugs solo crea las que faltan: las de etrixia, humo, lacade y templa las eligió Camila a mano,
   y nombrarlas acá las pisa. */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ROOT, readSite } from './site-data.mjs';

const W = 1200, H = 630, MAX = 300 * 1000;
const only = process.argv.slice(2);
const out = path.join(ROOT, 'assets/og');
const tmp = mkdtempSync(path.join(tmpdir(), 'og-'));
const sips = (...args) => execFileSync('sips', args, { encoding: 'utf8' });
mkdirSync(out, { recursive: true });

for (const p of readSite().projects){
  if (only.length ? !only.includes(p.slug) : existsSync(path.join(out, p.slug + '.jpg'))) continue;
  const first = p.media.find(m => m.type === 'image');
  const src = path.join(ROOT, first.src.split('?')[0]);
  const info = sips('-g', 'pixelWidth', '-g', 'pixelHeight', src);
  const w = +info.match(/pixelWidth: (\d+)/)[1], h = +info.match(/pixelHeight: (\d+)/)[1];
  const png = path.join(tmp, p.slug + '.png'), jpg = path.join(out, p.slug + '.jpg');
  // se achica hasta cubrir 1200×630 y se recorta al centro
  sips('-s', 'format', 'png', ...(w / h > W / H ? ['--resampleHeight', H] : ['--resampleWidth', W]), src, '--out', png);
  sips('-c', H, W, png);
  let q = 86;
  do { sips('-s', 'format', 'jpeg', '-s', 'formatOptions', q, png, '--out', jpg); q -= 6; } while (statSync(jpg).size >= MAX && q > 40);
  console.log(`${p.slug}.jpg  <-  ${first.src}  ${Math.round(statSync(jpg).size / 1000)} KB`);
}
rmSync(tmp, { recursive: true, force: true });
