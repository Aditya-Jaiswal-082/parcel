// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// Used only while building. See prerender.mjs.
import { prerenderToNodeStream } from 'react-dom/static';
import { StaticRouter } from 'react-router-dom';
import App from './App';

export { BING_CODE, FAQ, HOW, OWNER, PAGES, SITE, structuredData } from './lib/seo';

export async function render(path, site) {
  const { prelude } = await prerenderToNodeStream(<App Router={StaticRouter} location={path} site={site} />);
  let html = '';
  for await (const chunk of prelude) html += chunk;
  return html;
}
