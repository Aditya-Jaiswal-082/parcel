// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { api } from '../lib/api';
import { FAILED, MEDICINE, money, NEXT, priceOf } from '../lib/format';
import { Button, Check, Field, Notice } from './bits';
import { useFeedback } from './feedback';
import PayUpi from './PayUpi';
import Sheet from './Sheet';
import { TakePhoto } from './Photo';

// Everything an agent must do before a parcel moves on, in one sheet: photo, payment or code.
function StepSheet({ d, onClose, onDone }) {
  const to = NEXT[d.status].to;
  const [photo, setPhoto] = useState(false);
  const [ticks, setTicks] = useState({});
  const [paid, setPaid] = useState(!!d.paidAt);
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState(null);
  const [busy, setBusy] = useState(false);
  const { toast } = useFeedback();
  const tick = (name) => ({ checked: !!ticks[name], onChange: (e) => setTicks({ ...ticks, [name]: e.target.checked }) });
  const pickup = to === 'picked_up';
  const cash = pickup && !paid && d.paymentMethod !== 'upi';
  const upi = pickup && !paid && d.paymentMethod === 'upi';
  const needsCode = to === 'delivered' && !!d.pickupPincode;
  const ready = photo && (!pickup || (ticks.items && (!cash || ticks.cash) && !upi)) && (!needsCode || /^\d{4}$/.test(code));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setProblem(null);
    try {
      await api.patch(`/delivery/update-status/${d._id}`, { newStatus: to, ...(cash && { cashCollected: true }), ...(needsCode && { code }) });
      toast({ picked_up: 'Picked up', delivered: 'Delivered', returned: 'Returned' }[to]);
      onDone();
    } catch (err) { setProblem(err.message); setBusy(false); }
  };
  const photoOf = { picked_up: ['pickup', 'Photo of the parcel', 'Show the whole parcel and its label'], delivered: ['drop', 'Photo at the door', 'Show the parcel, not faces'], returned: ['return', 'Photo of the returned parcel', 'Show the parcel with the sender'] }[to];
  return (
    <Sheet title={{ picked_up: 'Collect the parcel', delivered: 'Hand it over', returned: 'Return to the sender' }[to]} intro={`${d.trackingId}, ${d.description}`} onClose={onClose}>
      <div className="stack">
        <TakePhoto deliveryId={d._id} kind={photoOf[0]} label={photoOf[1]} hint={photoOf[2]} onDone={() => setPhoto(true)} />
        {upi && <PayUpi load={() => api.get(`/payments/delivery/${d._id}`)} save={(p, ref) => api.post(`/payments/delivery/${d._id}/reference`, { ref })} onDone={() => setPaid(true)} />}
        <form className="stack" onSubmit={save}>
          {pickup && <Check label="I checked what is inside" hint={d.medicine && d.medicine !== 'none' ? `${MEDICINE[d.medicine]}. Sealed, in date, in its own pack.` : 'Nothing banned, and it matches the booking'} {...tick('items')} />}
          {cash && <Check label={`I have ${money(priceOf(d))} in cash`} hint="Count it. You hand it in to the office later." {...tick('cash')} />}
          {pickup && paid && <p>Already paid. Don't ask for any money.</p>}
          {needsCode && <Field className="code" label={`Code from ${d.recipientName}`} inputMode="numeric" maxLength={4} autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} hint="They have it from the sender. Never deliver without it." />}
          {d.requiresSignature && to === 'delivered' && <p>Get a signature too.</p>}
          {problem && <Notice>{problem}</Notice>}
          <Button type="submit" className="btn-big" busy={busy} disabled={!ready || busy}>{NEXT[d.status].action}</Button>
        </form>
      </div>
    </Sheet>
  );
}

function FailedSheet({ d, onClose, onDone }) {
  const [photo, setPhoto] = useState(false);
  const [busy, setBusy] = useState(false);
  const { toast } = useFeedback();
  const second = d.attempts?.length > 0;
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { toast((await api.post(`/delivery/failed/${d._id}`, Object.fromEntries(new FormData(e.target)))).message); onDone(); } catch (err) { toast(err.message, 'error'); setBusy(false); }
  };
  return (
    <Sheet title="Couldn't deliver" intro={second ? 'This was the second try, so the parcel goes back to the sender.' : 'Call the recipient first. We try once more on the next route, free.'} onClose={onClose}>
      <div className="stack">
        <TakePhoto deliveryId={d._id} kind="door" label="Photo of the door" hint="Shows that you were there" onDone={() => setPhoto(true)} />
        <form className="stack" onSubmit={save}>
          <Field label="What happened?" name="reason" as="select">{Object.entries(FAILED).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</Field>
          <Field label="Details (optional)" name="note" maxLength={300} />
          <Button type="submit" kind="danger" busy={busy} disabled={!photo || busy}>{second ? 'Send it back' : 'Save, and try again later'}</Button>
        </form>
      </div>
    </Sheet>
  );
}

// The main button for a parcel, plus "Couldn't deliver" when the agent is at the door
export default function AgentStep({ d, reload }) {
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  const { toast } = useFeedback();
  const next = NEXT[d.status];
  if (!next) return null;
  const go = async () => {
    if (next.to !== 'in_transit') return setOpen('step');
    setBusy(true);
    try { await api.patch(`/delivery/update-status/${d._id}`, { newStatus: 'in_transit' }); toast('On the way'); } catch (err) { toast(err.message, 'error'); }
    await reload();
    return setBusy(false);
  };
  const done = async () => { setOpen(null); await reload(); };
  return (
    <>
      <Button className="main-act" busy={busy} onClick={go}>{next.action}</Button>
      {d.status === 'in_transit' && <Button kind="quiet" onClick={() => setOpen('failed')}>Couldn't deliver</Button>}
      {open === 'step' && <StepSheet d={d} onClose={() => { setOpen(null); reload(); }} onDone={done} />}
      {open === 'failed' && <FailedSheet d={d} onClose={() => setOpen(null)} onDone={done} />}
    </>
  );
}
