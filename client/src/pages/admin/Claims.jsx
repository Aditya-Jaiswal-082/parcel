// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { Link, useOutletContext } from 'react-router-dom';
import { api } from '../../lib/api';
import { useData } from '../../lib/useData';
import { day, dayTime, money } from '../../lib/format';
import { Button, Empty, LoadError, Page, Skeleton } from '../../ui/bits';
import { useFeedback } from '../../ui/feedback';
import Countdown from '../../ui/Countdown';
import { Photos } from '../../ui/Photo';

const REASON = { damaged: 'Damaged', missing: 'Something missing', lost: 'Never arrived' };

export default function Claims() {
  const { data, error, loading, reload } = useData('/admin/claims', { poll: 30000 });
  const { reload: reloadOverview } = useOutletContext();
  const { toast, confirm } = useFeedback();
  const run = async (action) => {
    try { toast((await action()).message); } catch (err) { toast(err.message, 'error'); }
    reload(); reloadOverview();
  };
  const approve = async (c) => {
    const v = await confirm({ title: 'Approve this claim', body: `They asked for ${money(c.asked)}. The most you can pay is ${money(c.limit)}.`, fields: [{ name: 'amount', label: 'Amount to pay', type: 'number', min: 1, max: c.limit, defaultValue: c.asked, required: true }, { name: 'answer', label: 'Message to the customer', as: 'textarea', rows: 3, required: true, minLength: 5, maxLength: 500, defaultValue: "We're sorry this happened. Your claim is approved." }], yes: 'Approve' });
    if (v) run(() => api.post(`/admin/claims/${c._id}/decide`, { approve: true, amount: Number(v.amount), answer: v.answer }));
  };
  const reject = async (c) => {
    const v = await confirm({ title: 'Reject this claim', body: 'The customer sees your reason.', fields: [{ name: 'answer', label: 'Why?', as: 'textarea', rows: 3, required: true, minLength: 5, maxLength: 500 }], yes: 'Reject claim', danger: true });
    if (v) run(() => api.post(`/admin/claims/${c._id}/decide`, { approve: false, answer: v.answer }));
  };
  const paid = async (c) => {
    const v = await confirm({ title: `Paid ${money(c.approved)}?`, body: `Send it to ${c.upiId} from your UPI app first, then enter the reference.`, fields: [{ name: 'ref', label: '12-digit UPI reference (UTR)', inputMode: 'numeric', pattern: '\\d{12}', maxLength: 12, required: true, autoComplete: 'off' }], yes: 'Mark as paid' });
    if (v) run(() => api.post(`/admin/claims/${c._id}/paid`, v));
  };
  return (
    <Page title="Claims" intro="Each one must be settled within 48 hours of being raised. The most urgent comes first.">
      {error && !data && <LoadError error={error} retry={reload} />}
      {loading && <Skeleton />}
      {data && (data.open.length ? data.open.map((c) => (
        <article key={c._id} className="card stack">
          <div className="row row-between"><h2>{REASON[c.reason]}, {money(c.asked)}</h2>{c.deliveryId && <Link to={`/admin/deliveries?id=${c.deliveryId._id}`}>{c.deliveryId.trackingId}</Link>}</div>
          <Countdown raisedAt={c.raisedAt} dueAt={c.dueAt} />
          <p>{c.details}</p>
          <dl className="facts">{[['Customer', c.userId?.name], ['Phone', c.userId?.phone], ['Contents', c.deliveryId?.description], ['Declared value', money(c.deliveryId?.declaredValue)], ['Most you can pay', money(c.limit)], ['Pay to', c.upiId], ['Raised', dayTime(c.raisedAt)]].filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          {c.deliveryId && <Photos deliveryId={c.deliveryId._id} />}
          <div className="acts">{c.status === 'open' ? <><Button onClick={() => approve(c)}>Approve</Button><Button kind="danger-quiet" onClick={() => reject(c)}>Reject</Button></> : <Button onClick={() => paid(c)}>I have paid {money(c.approved)}</Button>}</div>
        </article>
      )) : <Empty title="No open claims">Lost and damaged parcels are listed here, with the time left to settle them.</Empty>)}
      {data?.closed.length > 0 && <section className="stack"><h2>Settled</h2><ul className="agents">{data.closed.map((c) => <li key={c._id}><div><strong>{c.deliveryId?.trackingId || 'Deleted delivery'}, {c.userId?.name}</strong><small>{day(c.closedAt)}{c.ref && `, reference ${c.ref}`}</small></div><span>{c.status === 'paid' ? money(c.approved) : 'Rejected'}</span></li>)}</ul></section>}
    </Page>
  );
}
