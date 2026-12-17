/* Lee de index.html los datos de cada página (PROJECTS, ABOUT_COPY, SITE_URL…).
   index.html es la única fuente de verdad: acá no se escribe ningún texto a mano. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// toma "const NOMBRE = …;" tal como está escrito en index.html (el cierre va al principio de línea)
function literal(html, name){
  const one = html.match(new RegExp(`^const ${name} = ('[^'\\n]*');`, 'm'));
  const block = html.match(new RegExp(`^const ${name} = ([\\[{]\\r?\\n[\\s\\S]*?\\r?\\n[\\]}]);`, 'm'));
  const src = (one || block || [])[1];
  if (!src) throw new Error(`No encontré "const ${name}" en index.html`);
  return vm.runInNewContext(`(${src})`, {}, { timeout: 2000 });
}

export function readSite(){
  const html = readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  return {
    html,
    siteUrl: literal(html, 'SITE_URL'),
    // published:false = armado pero oculto: no genera página ni va al sitemap
    projects: literal(html, 'PROJECTS_ALL').filter(p => p.published !== false),
    aboutSlug: literal(html, 'ABOUT_SLUG'),
    aboutCopy: literal(html, 'ABOUT_COPY')
  };
}
