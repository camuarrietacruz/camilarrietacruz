/* Genera las versiones livianas de las fotos de los proyectos (AVIF, WebP y JPG
   en 800, 1600 y 2400 px de ancho) en assets/<proyecto>/r/, y los posters de
   los videos en WebP. Se corre a mano en la Mac cuando se suman fotos nuevas:
     (ver abajo)
   Necesita cwebp (brew install webp) y el redimensionador de scripts/resize.swift
   (ImageIO de macOS): swiftc -O scripts/resize.swift -o /tmp/resize, y correr con
   RESIZE_BIN=/tmp/resize node scripts/responsive-images.mjs
   Solo procesa lo que falta. Los anchos salen de la misma regla que usa
   index.html (respWidths): 800/1600/2400 menores al original, más el original
   si mide menos de 2400. */
import { readSite, ROOT } from './site-data.mjs';
import { existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const RESIZE = process.env.RESIZE_BIN;          // binario compilado de scripts/resize.swift
const JPG_Q = '0.7', AVIF_Q = '0.75', WEBP_Q = '88', POSTER_Q = '75'; // (el poster se ve un instante, hasta que arranca el video)
export function respWidths(w){
  const out = [800, 1600, 2400].filter(x => x < w);
  if (w <= 2400) out.push(w);
  return out;
}
const { html } = readSite();
const all = (await import('node:vm')).runInNewContext('(' + html.match(/^const PROJECTS_ALL = (\[\r?\n[\s\S]*?\r?\n\]);/m)[1] + ')');
const jobs = [];
// (los videos de una fila y los que van dentro de una foto también tienen poster)
const pieces = m => m.type === 'videos' ? m.videos.map(v => ({ ...v, type:'video' })) : m.screen ? [m, { ...m.screen, type:'video' }] : [m];
for (const p of all) for (const m of (p.media || []).flatMap(pieces)){
  const list = m.type === 'video' ? (m.poster ? [{ src: m.poster, poster: true }] : []) : [{ src: m.src }];
  for (const it of list){
    const rel = it.src.split('?')[0].replace(/^\//, '');
    const file = path.join(ROOT, rel);
    const dims = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file]).toString().match(/pixelWidth: (\d+)[\s\S]*pixelHeight: (\d+)/);
    const W = +dims[1];
    if (!it.poster && m.w !== W) console.log('OJO ancho distinto', rel, m.w, W);
    const dir = path.join(path.dirname(file), 'r'); mkdirSync(dir, { recursive: true });
    const base = path.join(dir, path.basename(rel).replace(/\.\w+$/, ''));
    const widths = it.poster ? [Math.min(1600, W)] : respWidths(W);
    for (const w of widths) jobs.push({ file, out: `${base}-${w}`, w, poster: !!it.poster });
  }
}
const todo = jobs.filter(j => !existsSync(j.out + (j.poster ? '.webp' : '.avif')) || !existsSync(j.out + '.webp'));
console.log(`${jobs.length} versiones, faltan ${todo.length}`);
// en paralelo (8 a la vez)
const { spawn } = await import('node:child_process');
let i = 0, done = 0;
await new Promise(res => {
  const next = () => {
    if (i >= todo.length){ if (done === todo.length) res(); return; }
    const j = todo[i++];
    const sh = `"${RESIZE}" "${j.file}" "${j.out}" ${j.w} ${JPG_Q} ${AVIF_Q} >/dev/null && cwebp -quiet -q ${j.poster ? POSTER_Q : WEBP_Q} -sharp_yuv -metadata icc "${j.out}.png" -o "${j.out}.webp" && rm "${j.out}.png"` + (j.poster ? ` && rm "${j.out}.avif" "${j.out}.jpg"` : '');
    const c = spawn('bash', ['-c', sh], { stdio: 'inherit' });
    c.on('exit', code => { if (code) console.log('FALLÓ', j.out); done++; if (done % 25 === 0) console.log(done + '/' + todo.length); next(); });
  };
  if (!todo.length) res();
  for (let k = 0; k < 8; k++) next();
});
console.log('listo');
