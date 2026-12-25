// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { api } from '../../lib/api';
import { useSite } from '../../lib/site';
import { useData } from '../../lib/useData';
import { ago, day, money, priceOf, PROBLEMS } from '../../lib/format';
import { Button, LoadError, Notice, Page, Skeleton, Tally } from '../../ui/bits';
import { useFeedback } from '../../ui/feedback';

const short = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

// Bookings per day for two weeks. One series, so one colour and no legend.
function Bars({ data }) {
  const [at, setAt] = useState(null);
  const max = Math.max(4, ...data.map((d) => d.bookings));
  const top = Math.ceil(max / 4) * 4;
  const d = at === null ? null : data[at];
  return (
    <figure className="chart">
      <figcaption>
        <h2>Bookings, last 14 days</h2>
        <p>{d ? `${short.format(new Date(d.date))}: ${d.bookings} ${d.bookings === 1 ? 'booking' : 'bookings'}, ${money(d.value)}` : `${data.reduce((n, x) => n + x.bookings, 0)} bookings worth ${money(data.reduce((n, x) => n + x.value, 0))}`}</p>
      </figcaption>
      <div className="plot" onPointerLeave={() => setAt(null)}>
        {[top, top / 2, 0].map((v) => <span key={v} className="grid-line" style={{ bottom: `${(v / top) * 100}%` }}>{v}</span>)}
        <div className="bars">
          {data.map((x, i) => (
            <button key={x.date} type="button" className={at === i ? 'is-on' : ''} aria-label={`${short.format(new Date(x.date))}: ${x.bookings} bookings, ${money(x.value)}`} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)}>
              <span style={{ height: `${(x.bookings / top) * 100}%` }} />
            </button>
          ))}
        </div>
      </div>
      <div className="axis" aria-hidden="true">{data.map((x, i) => <span key={x.date}>{i % 3 === 1 ? short.format(new Date(x.date)) : ''}</span>)}</div>
    </figure>
  );
}

const open = (d) => `/admin/deliveries?id=${d._id}`;

function Attention({ o }) {
  const rows = [
    ...(o.claims || []).map((c) => [{ _id: c.deliveryId?._id, trackingId: c.deliveryId?.trackingId }, new Date(c.dueAt) < Date.now() ? 'Past the 48 hours. Settle it now' : `${Math.ceil((new Date(c.dueAt) - Date.now()) / 3600e3)} hours left to settle ${money(c.asked)}`, 'Claim', '/admin/claims']),
    ...(o.prescriptions || []).map((d) => [d, 'Check the prescription before it can be collected', 'Prescription']),
    ...(o.retries || []).map((d) => [d, 'Put it on the next route', 'Second try', '/admin/routes']),
    ...o.problems.map((d) => [d, `${PROBLEMS[d.problem.reason]}, ${ago(d.problem.at).toLowerCase()}`, 'Problem']),
    ...o.refunds.map((d) => [d, `Cancelled after payment. Refund ${money(priceOf(d))}`, 'Refund due']),
    ...o.overdue.map((d) => [d, `Was due ${day(d.deliveryDate)}`, 'Late']),
    ...o.waiting.filter((w) => !o.overdue.some((x) => x._id === w._id)).map((d) => [d, `No agent since ${ago(d.createdAt).toLowerCase()}`, d.urgency === 'express' ? 'Express waiting' : 'Waiting']),
  ];
  return (
    <section className="stack">
      <h2>Needs you now</h2>
      {rows.length || o.tickets || o.payments ? (
        <ul className="todo">
          {o.payments > 0 && <li><Link to="/admin/payments"><strong>UPI payments</strong><span>{o.payments} to check against your bank</span></Link></li>}
          {o.tickets > 0 && <li><Link to="/admin/support"><strong>Support</strong><span>{o.tickets} {o.tickets === 1 ? 'message is' : 'messages are'} waiting for a reply</span></Link></li>}
          {rows.map(([d, text, kind, to]) => <li key={kind + d._id}><Link to={to || open(d)}><strong>{kind}</strong><span>{text}</span><span className="track-id">{d.trackingId}</span></Link></li>)}
        </ul>
      ) : <p className="muted">Nothing is waiting. Problems, late parcels and unclaimed jobs appear here.</p>}
    </section>
  );
}

function Checklist() {
  const { data: s } = useData('/admin/system');
  const { site } = useSite();
  if (!s || !site) return null;
  const steps = [
    [!s.upi, 'Add your UPI ID, so customers can pay online and buy prepaid drops', '/admin/settings'],
    [!site.supportPhone && !site.supportEmail, 'Add a support phone or email so customers can reach you', '/admin/settings'],
    [!s.email.provider || s.email.last?.ok === false, 'Set up email: confirmations and password resets are not being sent', '/admin/system'],
  ].filter(([todo]) => todo);
  if (!steps.length) return null;
  return <Notice kind="warn"><strong>Before you open to customers</strong><ul className="plain">{steps.map(([, t, to]) => <li key={t}><Link to={to}>{t}</Link></li>)}</ul></Notice>;
}

const List = ({ title, rows, empty, action }) => (
  <section className="stack">
    <h2>{title}</h2>
    {rows.length ? <ul className="agents">{rows.map((r) => <li key={r.pincode}><div><strong>{r.name}</strong><small>{r.pincode}</small></div><b>{r.count}</b></li>)}</ul> : <p className="muted">{empty}</p>}
    {action}
  </section>
);

export default function Overview() {
  const { data: o, error, reload } = useOutletContext();
  const { reload: reloadSite } = useSite();
  const { toast, confirm } = useFeedback();
  const toggle = async () => {
    if (o.bookingsOpen && !(await confirm({ title: 'Pause bookings?', body: 'Customers see your closed message and cannot book. Parcels already booked carry on.', yes: 'Pause bookings', danger: true }))) return;
    try {
      await api.patch('/admin/settings', { bookingsOpen: !o.bookingsOpen });
      toast(o.bookingsOpen ? 'Bookings paused' : 'Bookings are open');
      await Promise.all([reload(), reloadSite()]);
    } catch (err) { toast(err.message, 'error'); }
  };
  const n = (...keys) => keys.reduce((sum, k) => sum + (o.statuses[k] || 0), 0);
  return (
    <Page title="Overview" actions={o && <><span className={`status status-${o.bookingsOpen ? 'delivered' : 'cancelled'}`}>{o.bookingsOpen ? 'Bookings open' : 'Bookings paused'}</span><Button kind="quiet" onClick={toggle}>{o.bookingsOpen ? 'Pause bookings' : 'Open bookings'}</Button></>}>
      {error && !o && <LoadError error={error} retry={reload} />}
      {!o && !error && <Skeleton />}
      {o && (
        <>
          <Checklist />
          <Tally items={[
            ['Booked today', o.bookedToday], ['Waiting for an agent', n('pending', 'created')], ['On the move', n('assigned', 'picked_up', 'in_transit', 'retry', 'returning')], ['Delivered', n('delivered')],
            ['Taken today', money(o.cashToday)], ['Cash with agents', money(o.cashWithAgents)], ['Owed to agents', money(o.payDue)],
          ]} />
          <Attention o={o} />
          <Bars data={o.series} />
          <div className="split">
            <List title="Busiest pickup areas" rows={o.topAreas} empty="Shows the last 30 days once bookings come in." />
            <List title="Where people want you next" rows={o.demand} empty="Pincodes people ask for will be counted here." action={o.demand.length > 0 && <Link to="/admin/areas">Manage service areas</Link>} />
          </div>
        </>
      )}
    </Page>
  );
}
