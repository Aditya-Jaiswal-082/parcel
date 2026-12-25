// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { Link } from 'react-router-dom';
import { ALLOWED, NEVER, WITH_RULES } from '../lib/items';
import { Page } from '../ui/bits';

export default function Items() {
  return (
    <Page title="What you can send" narrow>
      <div className="prose items">
        <section><h2>Fine to send</h2><ul>{ALLOWED.map((t) => <li key={t}>{t}</li>)}</ul></section>
        <section><h2>Allowed with conditions</h2><dl>{WITH_RULES.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl></section>
        <section className="never"><h2>Never allowed</h2><ul>{NEVER.map((t) => <li key={t}>{t}</li>)}</ul></section>
        <p>Agents check parcels at pickup and can refuse them. Illegal goods are reported to the police. Not sure about something? <Link to="/help">Ask us first</Link>.</p>
      </div>
    </Page>
  );
}
