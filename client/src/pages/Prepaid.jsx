// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useData } from '../lib/useData';
import { day, money } from '../lib/format';
import { Button, LoadError, Page, Skeleton } from '../ui/bits';
import PayUpi from '../ui/PayUpi';
import Sheet from '../ui/Sheet';

const STATE = { waiting: 'Not paid yet', submitted: 'Being checked', confirmed: 'Added' };

export default function Prepaid() {
  const { data, error, loading, reload } = useData('/payments', { poll: 30000 });
  const [pack, setPack] = useState(null);
  const done = () => { setPack(null); reload(); };
  return (
    <Page title="Prepaid drops" narrow intro="Buy deliveries in advance and pay less for each. They don't expire.">
      {error && !data && <LoadError error={error} retry={reload} />}
      {loading && <Skeleton rows={2} />}
      {data && (
        <>
          <div className="balance"><strong>{data.balance}</strong><span>{data.balance === 1 ? 'drop left' : 'drops left'}</span>{data.balance > 0 && <Link className="btn btn-primary" to="/addtocart">Use one now</Link>}</div>
          {data.packs.length ? (
            <div className="packs">
              {data.packs.map((p) => (
                <div key={p.id}><h2>{p.drops} drops</h2><p><b>{money(p.price)}</b><small>{money(p.price / p.drops)} each</small></p><Button onClick={() => setPack(p.id)}>Buy</Button></div>
              ))}
            </div>
          ) : <p>Packs aren't on sale right now.</p>}
          <p className="muted">One drop covers one standard delivery up to 3 kg and {data.maxKm} km. Cancel before pickup and the drop comes back.</p>
          {data.history.length > 0 && (
            <section className="stack"><h2>Your packs</h2>
              <ul className="agents">{data.history.map((h) => <li key={h._id}><div><strong>{h.drops} drops, {money(h.amount)}</strong><small>{day(h.at)}{h.ref && `, reference ${h.ref}`}</small></div>{h.status === 'waiting' ? <Button kind="quiet" onClick={() => setPack(h.drops === data.packs[0]?.drops ? 'small' : 'large')}>{h.notFound ? 'Check payment' : 'Pay now'}</Button> : <span>{STATE[h.status]}</span>}</li>)}</ul>
            </section>
          )}
        </>
      )}
      {pack && (
        <Sheet title="Pay by UPI" onClose={done}>
          <PayUpi load={() => api.post('/payments/pack', { pack })} save={(p, ref) => api.post(`/payments/pack/${p.id}/reference`, { ref })} onDone={done} />
        </Sheet>
      )}
    </Page>
  );
}
