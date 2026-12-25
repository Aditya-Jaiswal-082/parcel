// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { Link, useOutletContext } from 'react-router-dom';
import { api } from '../../lib/api';
import { useData } from '../../lib/useData';
import { dayTime, money } from '../../lib/format';
import { Button, Empty, LoadError, Page, Skeleton } from '../../ui/bits';
import { useFeedback } from '../../ui/feedback';

const what = (p) => (p.kind === 'pack' ? `${p.drops} prepaid drops` : p.deliveryId?.trackingId || 'Deleted delivery');

export default function Payments() {
  const { data, error, loading, reload } = useData('/admin/payments', { poll: 20000 });
  const { reload: reloadOverview } = useOutletContext();
  const { toast, confirm } = useFeedback();
  const check = async (p, received) => {
    const yes = await confirm(received
      ? { title: `Received ${money(p.amount)}?`, body: `Look for reference ${p.ref} in your bank or UPI app first. A screenshot from the customer is not proof.${p.kind === 'pack' ? ` This adds ${p.drops} drops to ${p.userId?.name}.` : ''}`, yes: 'Yes, received' }
      : { title: 'Payment not found?', body: `${p.userId?.name || 'The customer'} is asked to check the reference and enter it again.`, yes: 'Not found', danger: true });
    if (!yes) return;
    try { toast((await api.post(`/admin/payments/${p._id}`, { received })).message); } catch (err) { toast(err.message, 'error'); }
    reload(); reloadOverview();
  };
  return (
    <Page title="UPI payments" intro="Match each reference with your bank account. Nothing is confirmed automatically.">
      {error && !data && <LoadError error={error} retry={reload} />}
      {loading && <Skeleton />}
      {data && (
        <>
          <section className="stack">
            <h2>To check</h2>
            {data.submitted.length ? data.submitted.map((p) => (
              <article key={p._id} className="money-row">
                <div><strong>{money(p.amount)}</strong><span>{what(p)}, {p.userId?.name || 'Deleted account'}</span><span>Reference <b className="ref">{p.ref}</b></span><small>{dayTime(p.updatedAt)}, note {p.note}</small></div>
                <div className="acts"><Button onClick={() => check(p, true)}>Received</Button><Button kind="danger-quiet" onClick={() => check(p, false)}>Not found</Button></div>
              </article>
            )) : <Empty title="Nothing to check">Payments appear here when a customer enters a UPI reference. Set your UPI ID in <Link to="/admin/settings">Prices and rules</Link>.</Empty>}
          </section>
          {data.confirmed.length > 0 && (
            <section className="stack"><h2>Confirmed</h2><ul className="agents">{data.confirmed.map((p) => <li key={p._id}><div><strong>{what(p)}</strong><small>{p.userId?.name}, {p.ref}, {dayTime(p.updatedAt)}</small></div><b>{money(p.amount)}</b></li>)}</ul></section>
          )}
        </>
      )}
    </Page>
  );
}
