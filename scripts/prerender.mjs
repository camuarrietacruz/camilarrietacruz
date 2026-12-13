/* Arma el sitio que se publica, en dist/. Lo corre Vercel en cada deploy (vercel.json → buildCommand).
   - index.html sale igual que el original.
   - Cada proyecto y /sobre-mi salen como <slug>/index.html: el mismo archivo, cambiando SOLO
     los datos para compartir del <head> (título, descripción, canonical, Open Graph, Twitter).
   Si falta un dato o una imagen, corta con error y Vercel deja publicada la versión anterior.
   Para probarlo en la compu: node scripts/prerender.mjs */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, readSite } from './site-data.mjs';

const LANG = 'es'; // idioma por defecto de las previews
const DIST = path.join(ROOT, 'dist');
const { html, siteUrl, projects, aboutSlug, aboutCopy } = readSite();

const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fail = msg => { throw new Error('prerender: ' + msg); };

// [texto que identifica a la etiqueta, atributo con el valor, dato de la página]
const TAGS = [
  ['<meta name="description"', 'content', 'description'],
  ['<link rel="canonical"', 'href', 'url'],
  ['<meta property="og:title"', 'content', 'title'],
  ['<meta property="og:description"', 'content', 'description'],
  ['<meta property="og:url"', 'content', 'url'],
  ['<meta property="og:image"', 'content', 'image'],
  ['<meta name="twitter:title"', 'content', 'title'],
  ['<meta name="twitter:description"', 'content', 'description'],
  ['<meta name="twitter:image"', 'content', 'image']
];

function replaceOnce(text, re, fn, what){
  const found = text.match(new RegExp(re.source, 'g')) || [];
  if (found.length !== 1) fail(`esperaba una sola etiqueta ${what} en el <head> y hay ${found.length}`);
  return text.replace(re, fn);
}

function renderPage(page){
  const end = html.indexOf('</head>');
  if (end < 0) fail('index.html no tiene </head>');
  let head = html.slice(0, end);
  head = replaceOnce(head, /<title>[^<]*<\/title>/, () => `<title>${esc(page.title)}</title>`, '<title>');
  for (const [start, attr, key] of TAGS){
    const re = new RegExp(`${start} ${attr}="([^"]*)"`);
    // data-home guarda el valor del home: el JS lo restaura al volver a "/" (ver SEO_DEFAULTS)
    head = replaceOnce(head, re, (_, home) => `${start} ${attr}="${esc(page[key])}" data-home="${home}"`, start + '>');
  }
  return head + html.slice(end);
}

const homeImage = (html.match(/<meta property="og:image" content="([^"]+)"/) || [])[1] || fail('el home no tiene og:image');
const pages = projects.map(p => ({
  slug: p.slug,
  title: p.seoTitle?.[LANG],
  description: p.seoDescription?.[LANG],
  image: p.ogImage
}));
pages.push({ slug: aboutSlug, title: aboutCopy[LANG].seoTitle, description: aboutCopy[LANG].seoDescription, image: homeImage });

for (const p of pages){
  if (!/^[a-z0-9-]+$/.test(p.slug || '')) fail(`slug inválido: ${p.slug}`);
  if (!p.title || !p.description || !p.image) fail(`a /${p.slug} le falta título, descripción o imagen para compartir`);
  if (!p.image.startsWith(siteUrl + '/')) fail(`la imagen de /${p.slug} tiene que empezar con ${siteUrl}/`);
  const file = new URL(p.image).pathname;
  if (!existsSync(path.join(ROOT, file))) fail(`no existe la imagen de /${p.slug}: ${file} (se genera con: node scripts/og-images.mjs)`);
  p.url = `${siteUrl}/${p.slug}`;
}

// el sitemap tiene que listar exactamente estas páginas
const listed = [...readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]).sort();
const expected = [siteUrl + '/', ...pages.map(p => p.url)].sort();
if (listed.join() !== expected.join()) fail(`sitemap.xml no coincide con las páginas.\n  sitemap: ${listed.join(' ')}\n  sitio:   ${expected.join(' ')}`);

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });
for (const f of ['index.html', '404.html', 'og-image.jpg', 'robots.txt', 'sitemap.xml']) cpSync(path.join(ROOT, f), path.join(DIST, f));
cpSync(path.join(ROOT, 'assets'), path.join(DIST, 'assets'), { recursive: true, filter: src => path.basename(src) !== '.DS_Store' });
for (const p of pages){
  mkdirSync(path.join(DIST, p.slug), { recursive: true });
  writeFileSync(path.join(DIST, p.slug, 'index.html'), renderPage(p));
}
console.log(`prerender: listo. / + ${pages.map(p => '/' + p.slug).join(' ')} + 404`);
