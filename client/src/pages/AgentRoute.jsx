// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check as Tick, MapPin, Phone } from 'lucide-react';
import { api } from '../lib/api';
import { useData } from '../lib/useData';
import { money, PAID_BY, priceOf, short } from '../lib/format';
import { Button, Empty, LoadError, Page, Skeleton } from '../ui/bits';
import { useFeedback } from '../ui/feedback';
import AgentStep from '../ui/AgentStep';
import Directions, { googleRoute } from '../ui/Directions';
import Install from '../ui/Install';

const day = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });

function Stop({ s, n, now, reload }) {
  const { d, kind, done } = s;
  const pickup = kind === 'pickup';
  const address = pickup ? d.pickupAddress : d.deliveryAddress;
  const phone = pickup ? d.contactNumber : d.recipientContact;
  return (
    <li className={`stop ${done ? 'is-done' : ''} ${now ? 'is-now' : ''}`}>
      <span className="stop-n">{done ? <Tick size={16} /> : n}</span>
      <div className="stop-body">
        <p><strong>{pickup ? 'Collect from' : 'Deliver to'} {pickup ? d.senderName : d.recipientName}</strong><span>{short(address)}</span>{!done && [pickup ? d.pickupUnit : d.deliveryUnit, pickup ? d.additionalInfoPickup : d.additionalInfoDelivery].filter(Boolean).join(', ') && <small>{[pickup ? d.pickupUnit : d.deliveryUnit, pickup ? d.additionalInfoPickup : d.additionalInfoDelivery].filter(Boolean).join(', ')}</small>}</p>
        {done && d.status === 'retry' && <small>Not delivered. Next route.</small>}
        {done && !pickup && d.status === 'returning' && <small className="bad">Take it back to the sender. It's in My deliveries.</small>}
        {now && (
          <>
            <p className="muted">{d.trackingId}, {d.description}{d.fragile && '. Fragile'}{pickup && `. ${d.paidAt ? 'Already paid' : `${PAID_BY[d.paymentMethod || 'cash']}, ${money(priceOf(d))}`}`}{d.attempts?.length > 0 && '. Second try'}</p>
            {d.specialInstructions && <p>{d.specialInstructions}</p>}
            <div className="acts">
              <AgentStep d={d} reload={reload} />
              <Directions to={address} />
              <a className="btn btn-quiet" href={`tel:${(phone || '').replace(/[^\d+]/g, '')}`}><Phone size={18} /> Call</a>
            </div>
          </>
        )}
      </div>
    </li>
  );
}

function RouteView({ route, reload }) {
  const { toast } = useFeedback();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null);
  const left = route.stops.filter((s) => !s.done);
  const waiting = route.stops.filter((s) => s.kind === 'drop' && s.d.status === 'picked_up');
  const collecting = left.some((s) => s.kind === 'pickup');
  const start = async () => {
    setBusy(true);
    for (const s of waiting) {
      try { await api.patch(`/delivery/update-status/${s.d._id}`, { newStatus: 'in_transit' }); } catch (err) { toast(err.message, 'error'); }
    }
    await reload();
    setBusy(false);
  };
  const parts = googleRoute(left.map((s) => (s.kind === 'pickup' ? s.d.pickupAddress : s.d.deliveryAddress)));
  const current = open ?? left[0];
  const key = (s) => `${s.kind}${s.d._id}`;
  const done = route.stops.length - left.length;
  return (
    <section className="route">
      <header>
        <div><h2>{day.format(new Date(route.date))}</h2><p>{done} of {route.stops.length} stops done</p></div>
        <span className="bar"><span style={{ width: `${(done / Math.max(1, route.stops.length)) * 100}%` }} /></span>
      </header>
      {left.length > 0 && <div className="row">{parts.map((href, i) => <a key={href} className="btn btn-quiet" href={href} target="_blank" rel="noopener noreferrer"><MapPin size={18} /> {parts.length > 1 ? `Map, part ${i + 1}` : 'Whole route in Google Maps'}</a>)}</div>}
      {!collecting && waiting.length > 0 && <Button className="btn-big" busy={busy} onClick={start}>Start {waiting.length === 1 ? 'the delivery' : `${waiting.length} deliveries`}</Button>}
      <ol className="stops">
        {route.stops.map((s, i) => {
          const now = !s.done && current && key(s) === key(current) && !(s.kind === 'drop' && s.d.status !== 'in_transit');
          return s.done || now || (s.kind === 'drop' && s.d.status !== 'in_transit') ? <Stop key={key(s)} s={s} n={i + 1} now={now} reload={() => { setOpen(null); return reload(); }} /> : (
            <li key={key(s)} className="stop is-next"><button type="button" onClick={() => setOpen(s)}><span className="stop-n">{i + 1}</span><span className="stop-body"><strong>{s.kind === 'pickup' ? 'Collect from' : 'Deliver to'} {s.kind === 'pickup' ? s.d.senderName : s.d.recipientName}</strong><span>{short(s.kind === 'pickup' ? s.d.pickupAddress : s.d.deliveryAddress)}</span></span></button></li>
          );
        })}
      </ol>
    </section>
  );
}

export default function AgentRoute() {
  const { data, error, loading, reload } = useData('/work/routes', { poll: 30000 });
  return (
    <Page title="My route" narrow>
      <Install />
      {error && !data && <LoadError error={error} retry={reload} />}
      {loading ? <Skeleton rows={2} /> : data && (data.length ? data.map((r) => <RouteView key={r._id} route={r} reload={reload} />) : (
        <Empty title="No route yet" action={<Link className="btn btn-primary" to="/AgentDashboard">Find single jobs</Link>}>The office sends your route here, with every stop in order.</Empty>
      ))}
    </Page>
  );
}
