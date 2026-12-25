// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useEffect, useId, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { STATUS, STOPS } from '../lib/format';

export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Button({ kind = 'primary', busy, icon: Icon, children, className = '', ...rest }) {
  return (
    <button type="button" className={`btn btn-${kind} ${className}`} disabled={busy || rest.disabled} aria-busy={busy || undefined} {...rest}>
      {busy ? <span className="spinner" aria-hidden="true" /> : Icon && <Icon size={18} aria-hidden="true" />}
      {children}
    </button>
  );
}

export function Field({ label, error, hint, as: Tag = 'input', children, className = '', ...rest }) {
  const id = useId();
  const note = error || hint;
  return (
    <div className={`field ${error ? 'has-error' : ''} ${className}`}>
      <label htmlFor={id}>{label}</label>
      {Tag === 'select' || Tag === 'textarea'
        ? <Tag id={id} aria-invalid={!!error} aria-describedby={note ? `${id}-note` : undefined} {...rest}>{children}</Tag>
        : <Tag id={id} aria-invalid={!!error} aria-describedby={note ? `${id}-note` : undefined} {...rest} />}
      {note && <p id={`${id}-note`} className={error ? 'field-error' : 'field-hint'}>{note}</p>}
    </div>
  );
}

export function Check({ label, hint, extra, ...rest }) {
  return (
    <label className="check">
      <input type="checkbox" {...rest} />
      <span className="check-box" aria-hidden="true" />
      <span className="check-text">
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </span>
      {extra && <span className="check-extra">{extra}</span>}
    </label>
  );
}

export function Chip({ status }) {
  return <span className={`status status-${status}`}>{STATUS[status]?.label || status}</span>;
}

export function Notice({ kind = 'error', children, action }) {
  return (
    <div className={`notice notice-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <span>{children}</span>
      {action}
    </div>
  );
}

export function LoadError({ error, retry }) {
  return (
    <Notice action={<Button kind="quiet" icon={RefreshCw} onClick={retry}>Try again</Button>}>{error.message}</Notice>
  );
}

const SLOW = import.meta.env.DEV ? 'Waiting for the local server. In the server folder, run: npm run dev' : 'Waking the server. This can take up to a minute.';
// A sleeping server takes up to a minute to answer, so say so instead of just spinning
export function Loading() {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 4000); return () => clearTimeout(t); }, []);
  return <div className="loading" role="status"><span className="loading-box" aria-hidden="true" />{slow ? SLOW : 'Loading'}</div>;
}

export const Skeleton = ({ rows = 3 }) => (
  <div className="stack" role="status" aria-label="Loading">
    {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton" />)}
  </div>
);

export const Empty = ({ title, children, action }) => (
  <div className="empty">
    <h2>{title}</h2>
    <p>{children}</p>
    {action}
  </div>
);

export const Tally = ({ items }) => (
  <dl className="tally">
    {items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? 0}</dd></div>)}
  </dl>
);

export function Tabs({ value, onChange, options, label }) {
  return (
    <div className="tabs" role="group" aria-label={label}>
      {options.map(([key, text, count]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>
          {text}
          {count !== undefined && <span className="tab-count">{count}</span>}
        </button>
      ))}
    </div>
  );
}

export const Page = ({ title, intro, actions, children, narrow }) => (
  <main className={`page wrap ${narrow ? 'is-narrow' : ''}`} id="main">
    <header className="page-head">
      <div>
        <h1>{title}</h1>
        {intro && <p>{intro}</p>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </header>
    {children}
  </main>
);

// The road from booked to delivered, with the parcel wherever it has got to.
export function RouteTrack({ status }) {
  const step = STATUS[status]?.step ?? 0;
  if (step < 0) return null;
  return (
    <div className="track" style={{ '--at': step / (STOPS.length - 1) }}>
      <div className="track-road" aria-hidden="true"><span className="track-done" /><span className="track-box" /></div>
      <ol>
        {STOPS.map((s, i) => (
          <li key={s} className={i <= step ? 'is-done' : ''} aria-current={i === step ? 'step' : undefined}>{s}</li>
        ))}
      </ol>
    </div>
  );
}

export const FromTo = ({ from, to, fromNote, toNote }) => (
  <dl className="fromto">
    <div><dt>From</dt><dd>{from}{fromNote && <small>{fromNote}</small>}</dd></div>
    <div><dt>To</dt><dd>{to}{toNote && <small>{toNote}</small>}</dd></div>
  </dl>
);
