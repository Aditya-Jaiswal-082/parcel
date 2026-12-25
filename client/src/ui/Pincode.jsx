// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { api } from '../lib/api';
import { useSite } from '../lib/site';
import { Button, Field } from './bits';
import Combo from './Combo';

const ORDER = { live: 0, soon: 1, paused: 2 };
const NOTE = { soon: 'Coming soon', paused: 'Paused' };

export function Waitlist({ pincode, name }) {
  const [state, setState] = useState({});
  const [email, setEmail] = useState('');
  const join = async () => {
    setState({ busy: true });
    try {
      const r = await api.post('/site/waitlist', { pincode, email });
      setState({ done: r.message });
    } catch (err) {
      setState({ error: err.message });
    }
  };
  if (state.done) return <p className="waitlist-done">{state.done}.</p>;
  return (
    // Not a <form>, because this also sits inside the booking form
    <div className="inline-form waitlist">
      <Field label={`Email me when you reach ${name || pincode}`} type="email" autoComplete="email" error={state.error} value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); join(); } }} />
      <Button kind="quiet" busy={state.busy} onClick={join}>Tell me</Button>
    </div>
  );
}

// Pick an area by typing its pincode or its name. Says straight away whether we go there.
export default function Pincode({ label = 'Pincode or area', value, onChange, error, waitlist = true, ...rest }) {
  const { site, areaOf } = useSite();
  const [text, setText] = useState(null);
  const area = areaOf(value);
  const shown = text ?? (area ? `${area.pincode} ${area.name}` : value);
  const q = shown.trim().toLowerCase();

  const items =
    text === null || q === value
      ? []
      : (site?.areas || [])
          .filter((a) => !q || a.pincode.startsWith(q) || a.name.toLowerCase().includes(q) || `${a.pincode} ${a.name}`.toLowerCase().includes(q))
          .sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.pincode.localeCompare(b.pincode))
          .slice(0, 7)
          .map((a) => ({ ...a, key: a.pincode }));

  const unknown = /^[1-9]\d{5}$/.test(value) && site && !area;
  const closed = area && area.status !== 'live';
  const status = area?.status === 'soon'
    ? `We're not in ${area.name} yet, but we're coming soon.`
    : area?.status === 'paused'
      ? `Deliveries in ${area.name} are paused for now.`
      : unknown ? `We don't deliver to ${value} yet.` : null;

  return (
    <div className="pincode">
      <Combo
        label={label}
        value={shown}
        maxLength={60}
        placeholder="390007 or Alkapuri"
        items={items}
        error={status || error}
        hint={!site ? 'Loading our areas' : area?.status === 'live' ? text === null ? 'We deliver here' : `We deliver in ${area.name}` : undefined}
        onType={(v) => { setText(v); onChange(v.match(/^\s*(\d{6})\b/)?.[1] || ''); }}
        onPick={(a) => { setText(null); onChange(a.pincode); }}
        renderItem={(a) => (
          <span className="area-option"><strong>{a.pincode}</strong> {a.name}{NOTE[a.status] && <em>{NOTE[a.status]}</em>}</span>
        )}
        {...rest}
      />
      {waitlist && (closed || unknown) && <Waitlist key={value} pincode={value} name={area?.name} />}
    </div>
  );
}
