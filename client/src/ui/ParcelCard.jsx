import { useState } from 'react';
import { ChevronDown, Copy } from 'lucide-react';
import { day, dayTime, money, priceOf, STATUS } from '../lib/format';
import { Chip, FromTo, RouteTrack } from './bits';
import { useFeedback } from './feedback';

const Facts = ({ rows }) => (
  <dl className="facts">
    {rows.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
  </dl>
);
const tel = (n) => n && <a href={`tel:${n.replace(/[^\d+]/g, '')}`}>{n}</a>;

export default function ParcelCard({ d, track, details = true, actions, extra = [] }) {
  const [open, setOpen] = useState(false);
  const { toast } = useFeedback();
  const copy = async () => {
    try { await navigator.clipboard.writeText(d.trackingId); toast('Tracking ID copied'); } catch { toast("Couldn't copy. Select the ID and copy it.", 'error'); }
  };
  return (
    <article className={"parcel"}>
      <header className="parcel-head">
        <span className="track-id">{d.trackingId}</span>
        <button type="button" className="icon-btn" aria-label={`Copy ${d.trackingId}`} onClick={copy}><Copy size={15} /></button>
        <Chip status={d.status} />
        {d.urgency === 'express' && <span className="tag">Express</span>}
        {d.fragile && <span className="tag tag-red">Fragile</span>}
        <strong className="price">{money(priceOf(d))}</strong>
      </header>
      {track && <RouteTrack status={d.status}/>}
      <FromTo
        from={d.pickupAddress} fromNote={d.pickupUnit || d.additionalInfoPickup}
        to={d.deliveryAddress} toNote={d.deliveryUnit || d.additionalInfoDelivery}
      />
      <Facts rows={[
        ['Contents', d.description],
        ['Deliver by', d.deliveryDate && day(d.deliveryDate)],
        ['Distance', d.estimatedDistance && `${d.estimatedDistance} km`],
        ...extra,
      ]} />
      {open && (
        <div className="parcel-more">
          <Facts rows={[
            ['Sender', d.senderName], ['Sender phone', tel(d.contactNumber)],
            ['Recipient', d.recipientName], ['Recipient phone', tel(d.recipientContact)],
            ['Weight', d.packageWeight && `${d.packageWeight.replace('-', ' to ')} kg`], ['Time', d.deliveryTime && d.deliveryTime !== 'anytime' && d.deliveryTime],
            ['Signature', d.requiresSignature && 'Needed'], ['Packing', d.requiresPackaging && `Bring ${d.packagingType} packaging`],
            ['Agent', d.assignedAgent?.name], ['Instructions', d.specialInstructions],
          ]} />
          {d.statusUpdates?.length > 0 && (
            <ol className="timeline">
              {[...d.statusUpdates].reverse().map((u, i) => (
                <li key={i}><strong>{STATUS[u.status]?.label}</strong><time>{dayTime(u.timestamp)}</time></li>
              ))}
            </ol>
          )}
        </div>
      )}
      <footer className="row">
        {actions}
        {details && (
          <button type="button" className="link-btn more" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Hide details' : 'Details'} <ChevronDown size={16} />
          </button>
        )}
      </footer>
    </article>
  );
}

const TEXT = ['trackingId', 'pickupAddress', 'deliveryAddress', 'description', 'senderName', 'recipientName'];
export const matches = (d, q) => !q.trim() || TEXT.some((k) => d[k]?.toLowerCase().includes(q.trim().toLowerCase()));
