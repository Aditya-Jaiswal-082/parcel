// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { ChevronDown, Copy } from 'lucide-react';
import { day, dayTime, FAILED, MEDICINE, money, PAID_BY, priceOf, PROBLEMS, short, STATUS } from '../lib/format';
import { Chip, FromTo, Notice, RouteTrack } from './bits';
import { useFeedback } from './feedback';
import { Photos } from './Photo';

const Facts = ({ rows }) => (
  <dl className="facts">
    {rows.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
  </dl>
);
const tel = (n) => n && <a href={`tel:${n.replace(/[^\d+]/g, '')}`}>{n}</a>;

// Shows what matters now. Everything else, and the less common buttons, sit behind "More".
export default function ParcelCard({ d, track, details = true, actions, more, notice, photos, extra = [] }) {
  const [open, setOpen] = useState(false);
  const { toast } = useFeedback();
  const copy = async () => {
    try { await navigator.clipboard.writeText(d.trackingId); toast('Tracking ID copied'); } catch { toast("Couldn't copy. Select the ID and copy it.", 'error'); }
  };
  return (
    <article className="parcel">
      <header className="parcel-head">
        <span className="track-id">{d.trackingId}</span>
        <button type="button" className="icon-btn" aria-label={`Copy ${d.trackingId}`} onClick={copy}><Copy size={15} /></button>
        <Chip status={d.status} />
        {d.urgency === 'express' && <span className="tag">Express</span>}
        {d.fragile && <span className="tag tag-red">Fragile</span>}
        <strong className="price">{money(priceOf(d))}</strong>
      </header>
      {track && <RouteTrack status={d.status} />}
      {d.problem?.open && <Notice kind="warn">{PROBLEMS[d.problem.reason]}{d.problem.note && `: ${d.problem.note}`}. The office is on it.</Notice>}
      {d.status === 'retry' && <Notice kind="warn">{FAILED[d.attempts?.at(-1)?.reason] || 'Not delivered'}. It goes out once more on the next route, free of charge.</Notice>}
      {notice}
      <FromTo
        from={short(d.pickupAddress)} fromNote={d.pickupUnit || d.additionalInfoPickup}
        to={short(d.deliveryAddress)} toNote={d.deliveryUnit || d.additionalInfoDelivery}
      />
      <p className="parcel-what">{d.description}{d.deliveryDate && `, by ${day(d.deliveryDate)}`}{d.estimatedDistance && `, ${d.estimatedDistance} km`}</p>
      {open && (
        <div className="parcel-more">
          <div className="stack">
            <Facts rows={[
              ['Sender', d.senderName], ['Sender phone', tel(d.contactNumber)],
              ['Recipient', d.recipientName], ['Recipient phone', tel(d.recipientContact)],
              ['Weight', d.packageWeight && `${d.packageWeight.replace('-', ' to ')} kg`], ['Time', d.deliveryTime && d.deliveryTime !== 'anytime' && d.deliveryTime],
              ['Signature', d.requiresSignature && 'Needed'], ['Packing', d.requiresPackaging && `Bring ${d.packagingType} packaging`],
              ['Type', MEDICINE[d.medicine]], ['Payment', d.paymentMethod && PAID_BY[d.paymentMethod]], ['Covered up to', d.cover > 0 && money(d.cover)],
              ['Agent', d.assignedAgent?.name], ['Instructions', d.specialInstructions], ...extra,
            ]} />
            {photos && <Photos deliveryId={d._id} />}
          </div>
          {d.statusUpdates?.length > 0 && (
            <ol className="timeline">
              {[...d.statusUpdates].reverse().map((u, i) => (
                <li key={i}><strong>{STATUS[u.status]?.label}</strong><time>{dayTime(u.timestamp)}</time></li>
              ))}
            </ol>
          )}
          {more && <div className="acts more-acts">{more}</div>}
        </div>
      )}
      <footer className="acts">
        {actions}
        {details && (
          <button type="button" className="btn btn-plain more" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Less' : 'More'} <ChevronDown size={16} />
          </button>
        )}
      </footer>
    </article>
  );
}

const TEXT = ['trackingId', 'pickupAddress', 'deliveryAddress', 'description', 'senderName', 'recipientName'];
export const matches = (d, q) => !q.trim() || TEXT.some((k) => d[k]?.toLowerCase().includes(q.trim().toLowerCase()));
