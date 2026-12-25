// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { api } from '../../lib/api';
import { useSite } from '../../lib/site';
import { useData } from '../../lib/useData';
import { day, STATUS, today } from '../../lib/format';
import { Button, Check, Empty, Field, LoadError, Page, Skeleton } from '../../ui/bits';
import { useFeedback } from '../../ui/feedback';

export default function Routes() {
  const { data, error, loading, reload } = useData('/admin/routes', { poll: 30000 });
  const agents = useData('/admin/agents');
  const { areaOf } = useSite();
  const { reload: reloadOverview } = useOutletContext();
  const { toast, confirm } = useFeedback();
  const [picked, setPicked] = useState(new Set());
  const [agent, setAgent] = useState('');
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const ready = data?.ready || [];
  const ids = ready.filter((d) => picked.has(d._id)).map((d) => d._id);
  const groups = [...new Set(ready.map((d) => d.deliveryPincode))];
  const toggle = (list, on) => setPicked((p) => { const n = new Set(p); for (const d of list) if (on) n.add(d._id); else n.delete(d._id); return n; });

  const run = async (action) => {
    setBusy(true);
    try { toast((await action()).message); setPicked(new Set()); } catch (err) { toast(err.message, 'error'); }
    await Promise.all([reload(), reloadOverview(), agents.reload()]);
    setBusy(false);
  };
  const end = async (r) => {
    if (await confirm({ title: `End ${r.name}?`, body: 'Parcels not collected yet go back to waiting. The agent is paid if any drop was made.', yes: 'End route', danger: true })) run(() => api.post(`/admin/routes/${r._id}/finish`));
  };
  return (
    <Page title="Routes" intro="Group waiting parcels into one round for an agent. The stops are put in order for you.">
      {error && !data && <LoadError error={error} retry={reload} />}
      {loading && <Skeleton />}
      {data && (
        <>
          <section className="stack">
            <h2>Waiting for a route</h2>
            {ready.length ? (
              <>
                {groups.map((pin) => {
                  const list = ready.filter((d) => d.deliveryPincode === pin);
                  const all = list.every((d) => picked.has(d._id));
                  return (
                    <div key={pin} className="pick">
                      <div className="row row-between"><h3>To {pin} {areaOf(pin)?.name.split(',')[0]}</h3><button type="button" className="link-btn" onClick={() => toggle(list, !all)}>{all ? 'Clear' : `Choose all ${list.length}`}</button></div>
                      {list.map((d) => <Check key={d._id} label={`${d.trackingId}, ${d.recipientName}`} hint={`From ${d.pickupPincode}${d.deliveryDate ? `, due ${day(d.deliveryDate)}` : ''}${d.status === 'retry' ? '. Second try, already collected' : ''}`} extra={d.urgency === 'express' ? 'Express' : null} checked={picked.has(d._id)} onChange={(e) => toggle([d], e.target.checked)} />)}
                    </div>
                  );
                })}
                <div className="route-bar">
                  <Field label="Agent" as="select" value={agent} onChange={(e) => setAgent(e.target.value)}><option value="">Choose</option>{agents.data?.filter((a) => !a.suspended).map((a) => <option key={a._id} value={a._id}>{a.name} ({a.active} now)</option>)}</Field>
                  <Field label="Date" type="date" min={today()} value={date} onChange={(e) => setDate(e.target.value)} />
                  <Button busy={busy} disabled={busy || !ids.length || !agent} onClick={() => run(() => api.post('/admin/routes', { agentId: agent, date, deliveryIds: ids }))}>{ids.length ? `Send route, ${ids.length} ${ids.length === 1 ? 'drop' : 'drops'}` : 'Choose parcels'}</Button>
                </div>
              </>
            ) : <p className="muted">No parcels are waiting. New bookings and second tries appear here.</p>}
          </section>
          <section className="stack">
            <h2>Routes</h2>
            {data.routes.length ? data.routes.map((r) => (
              <article key={r._id} className="route-row">
                <div className="row row-between"><strong>{r.name}</strong><span>{r.status === 'open' ? `${r.parcels.filter((d) => !['assigned', 'picked_up', 'in_transit'].includes(d.status)).length} of ${r.parcels.length} done` : r.status === 'done' ? `Finished, ${r.drops} drops` : 'Cancelled'}</span></div>
                {r.status === 'open' && <ul>{r.parcels.map((d) => <li key={d._id}><span className={`status status-${d.status}`}>{STATUS[d.status].label}</span><span>{d.recipientName}, {d.deliveryPincode}</span></li>)}</ul>}
                {r.status === 'open' && <Button kind="danger-quiet" onClick={() => end(r)}>End route</Button>}
              </article>
            )) : <Empty title="No routes yet">Choose parcels above to make the first one.</Empty>}
          </section>
        </>
      )}
    </Page>
  );
}
