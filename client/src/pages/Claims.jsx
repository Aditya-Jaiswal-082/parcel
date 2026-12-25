// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/useData';
import { ACTIVE, dayTime, money, priceOf } from '../lib/format';
import { Button, Empty, Field, LoadError, Notice, Page, Skeleton } from '../ui/bits';
import { useFeedback } from '../ui/feedback';
import Countdown from '../ui/Countdown';
import { TakePhoto } from '../ui/Photo';

const DAYS2 = 48 * 3600e3;
const REASON = { damaged: 'It arrived damaged', missing: 'Something is missing', lost: 'It never arrived' };
const ended = (d) => d.deliveredAt || d.statusUpdates?.findLast((u) => ['delivered', 'returned'].includes(u.status))?.timestamp;
export const canClaim = (d) =>
  (ACTIVE.includes(d.status) && !['pending', 'created', 'assigned'].includes(d.status)) ||
  (['delivered', 'returned'].includes(d.status) && Date.now() - new Date(ended(d)) < DAYS2);

function ClaimForm({ list, onDone }) {
  const { state } = useLocation();
  const [id, setId] = useState(list.some((d) => d._id === state?.deliveryId) ? state.deliveryId : list[0]._id);
  const d = list.find((x) => x._id === id);
  const over = ['delivered', 'returned'].includes(d.status);
  const [reason, setReason] = useState('damaged');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const { toast } = useFeedback();
  const limit = priceOf(d) + (d.cover || 0);
  const why = over ? reason : 'lost';
  const send = async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    setBusy(true);
    setErrors({});
    try {
      toast((await api.post('/claims', { deliveryId: id, reason: why, details: v.details, asked: Number(v.asked) || 0, upiId: v.upiId })).message);
      onDone();
    } catch (err) {
      setErrors(Object.keys(err.fields).length ? err.fields : { form: err.message });
      setBusy(false);
    }
  };
  return (
    <form className="panel stack" onSubmit={send} noValidate>
      <h2>Make a claim</h2>
      <Field label="Which delivery?" as="select" value={id} onChange={(e) => setId(e.target.value)}>{list.map((x) => <option key={x._id} value={x._id}>{x.trackingId}, {x.description}</option>)}</Field>
      {over && <Field label="What went wrong?" as="select" value={reason} onChange={(e) => setReason(e.target.value)}>{Object.entries(REASON).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</Field>}
      <Field label="Tell us what happened" name="details" as="textarea" rows="4" maxLength={1000} error={errors.details} />
      <div>
        <TakePhoto key={`${id}a`} deliveryId={id} kind="claim" camera={false} label={why === 'damaged' ? 'Photo of the damage' : 'Photo (optional)'} hint="Show the item and its packaging" onDone={() => setErrors({ ...errors, photo: undefined })} />
        {errors.photo && <p className="field-error">{errors.photo}</p>}
      </div>
      <TakePhoto key={`${id}b`} deliveryId={id} kind="claim" camera={false} label="One more photo (optional)" hint="A receipt showing what it cost helps" />
      <Field label="Amount you are claiming" name="asked" type="number" inputMode="numeric" min="1" max={limit} error={errors.asked} hint={`Up to ${money(limit)}: the ${money(priceOf(d))} fee${d.cover ? ` and ${money(d.cover)} cover` : '. No value was declared for this parcel'}`} />
      <Field label="UPI ID to pay you on" name="upiId" placeholder="name@bank" autoCapitalize="none" autoComplete="off" error={errors.upiId} hint="Only used to pay this claim" />
      {errors.form && <Notice>{errors.form}</Notice>}
      <Button type="submit" busy={busy}>Send claim</Button>
      <p className="muted">The 48 hours start when you send this.</p>
    </form>
  );
}

export default function Claims() {
  const { user } = useAuth();
  const claims = useData('/claims', { poll: 30000 });
  const parcels = useData(`/delivery/user/${user.id}`);
  const claimed = new Set((claims.data || []).map((c) => c.deliveryId?._id));
  const open = (parcels.data || []).filter((d) => canClaim(d) && !claimed.has(d._id));
  const both = claims.data && parcels.data;
  return (
    <Page title="Claims" narrow intro="For a parcel that was lost, damaged or incomplete. We settle every claim within 48 hours.">
      {(claims.error || parcels.error) && !both && <LoadError error={claims.error || parcels.error} retry={() => { claims.reload(); parcels.reload(); }} />}
      {(claims.loading || parcels.loading) && <Skeleton rows={2} />}
      {claims.data?.map((c) => (
        <section key={c._id} className="card stack">
          <div className="row row-between"><h2>{c.deliveryId?.trackingId || 'Deleted delivery'}</h2><span>{{ open: 'We are looking into it', approved: 'Approved, payment on its way', rejected: 'Not accepted', paid: 'Paid' }[c.status]}</span></div>
          {['open', 'approved'].includes(c.status) && <Countdown raisedAt={c.raisedAt} dueAt={c.dueAt} />}
          <p>{REASON[c.reason]}. You asked for {money(c.asked)} on {dayTime(c.raisedAt)}.</p>
          {c.answer && <Notice kind={c.status === 'rejected' ? 'warn' : 'good'}>{c.approved && <strong>{money(c.approved)} approved. </strong>}{c.answer}</Notice>}
          {c.status === 'paid' ? <p>Sent to {c.payTo}, UPI reference {c.ref}.</p> : c.status !== 'rejected' && <p className="muted">We'll pay {c.payTo}</p>}
        </section>
      ))}
      {both && (open.length ? <ClaimForm key={open.length} list={open} onDone={() => { claims.reload(); parcels.reload(); }} /> : !claims.data.length && <Empty title="Nothing to claim for" action={<Link className="btn btn-quiet" to="/help">Get help</Link>}>You can claim from pickup until 48 hours after delivery.</Empty>)}
    </Page>
  );
}
