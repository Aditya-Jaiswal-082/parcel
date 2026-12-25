// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// Runs after the build. Most AI crawlers don't run JavaScript, so without this they would see an empty page.
// Writes each public page as real HTML, plus robots.txt, sitemap.xml, llms.txt and the licences of the libraries we ship.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'build');
const { FAQ, OWNER, PAGES, SITE, render, structuredData } = await import('./.prerender/prerender.js');

// The areas come from the live server. If it can't be reached, use the starter list.
async function loadSite() {
  const api = JSON.parse(readFileSync(join(here, 'vercel.json'))).routes.find((r) => r.dest?.startsWith('https://')).dest.replace('$1', 'site');
  try {
    const res = await fetch(api, { signal: AbortSignal.timeout(75000) });
    const site = await res.json();
    if (Array.isArray(site.areas) && site.areas.length) return { ...site, bookingsOpen: true };
  } catch { /* use the starter list */ }
  const file = join(here, '../server/data/service-areas.json');
  if (!existsSync(file)) return null;
  console.log('The live server did not answer, so pages are written with the starter areas.');
  return { bookingsOpen: true, bookingDaysAhead: 30, areas: JSON.parse(readFileSync(file)).map(({ pincode, name, city, status }) => ({ pincode, name, city, status })) };
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const site = await loadSite();
const shell = readFileSync(join(out, 'index.html'), 'utf8');
const strip = (html) => html.replace(/<title>.*?<\/title>\s*/s, '').replace(/<meta name="description"[^>]*>\s*/, '');

// Everything private (logins, dashboards) uses this empty page, which search engines are told to skip
writeFileSync(join(out, 'app.html'), shell.replace('</head>', '  <meta name="robots" content="noindex" />\n  </head>'));

for (const [path, [title, description]] of Object.entries(PAGES)) {
  const url = SITE + (path === '/' ? '/' : path);
  const head = `<title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}" />
    <meta name="author" content="${OWNER.name}" />
    <link rel="canonical" href="${url}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Parcel Swift" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(description)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${SITE}/og.jpg" />
    <meta property="og:locale" content="en_IN" />
    <meta name="twitter:card" content="summary_large_image" />
    <script type="application/ld+json">${JSON.stringify(structuredData(path, site)).replace(/</g, '\\u003c')}</script>
  </head>`;
  const body = await render(path, site);
  if (!body.includes('<h1')) throw new Error(`${path} was written without its content`);
  const html = strip(shell).replace(/<noscript>.*?<\/noscript>\s*/s, '').replace('</head>', () => head).replace('<div id="root"></div>', () => `<div id="root">${body}</div>`);
  const dir = join(out, path);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), html);
}

const today = new Date().toISOString().slice(0, 10);
writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Object.keys(PAGES).map((p) => `  <url><loc>${SITE}${p}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`);

const bots = ['Googlebot', 'Google-Extended', 'Bingbot', 'OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'PerplexityBot', 'Perplexity-User', 'Applebot', 'Applebot-Extended', 'Meta-ExternalAgent', 'Amazonbot', 'CCBot'];
writeFileSync(join(out, 'robots.txt'), `# Search engines and AI assistants are welcome on the public pages.\n${[...bots, '*'].map((b) => `User-agent: ${b}`).join('\n')}\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE}/sitemap.xml\n`);

const live = (site?.areas || []).filter((a) => a.status === 'live');
writeFileSync(join(out, 'llms.txt'), `# Parcel Swift

> ${PAGES['/about'][1]}

Owner: ${OWNER.name} (${OWNER.url})
Location: Vadodara, Gujarat, India
Payment: UPI, cash at pickup, or prepaid drops

## Pages

${Object.entries(PAGES).map(([p, [t, d]]) => `- [${t}](${SITE}${p}): ${d}`).join('\n')}

## Common questions

${FAQ.map(([q, a]) => `### ${q}\n\n${a}`).join('\n\n')}
${live.length ? `\n## Areas served\n\n${live.map((a) => `- ${a.pincode} ${a.name}`).join('\n')}\n` : ''}`);

// The libraries inside the site are other people's work, and their licences ask us to pass this notice on
const seen = new Map();
const visit = (name) => {
  const dir = join(here, 'node_modules', name);
  if (seen.has(name) || !existsSync(dir)) return;
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json')));
  const file = readdirSync(dir).find((f) => /^(licen[cs]e|copying)/i.test(f));
  seen.set(name, `${name} ${pkg.version} (${pkg.license})\n\n${file ? readFileSync(join(dir, file), 'utf8').trim() : ''}`);
  Object.keys(pkg.dependencies || {}).forEach(visit);
};
Object.keys(JSON.parse(readFileSync(join(here, 'package.json'))).dependencies).forEach(visit);
writeFileSync(join(out, 'licenses.txt'), `Parcel Swift is copyright ${OWNER.name}. All rights reserved.\nIt includes these libraries, which keep their own licences.\n\n${[...seen.values()].join(`\n\n${'-'.repeat(70)}\n\n`)}\n`);

rmSync(join(here, '.prerender'), { recursive: true, force: true });
console.log(`Wrote ${Object.keys(PAGES).length} public pages as HTML`);
