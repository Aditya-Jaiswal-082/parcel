// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { Send } from 'lucide-react';
import { api } from '../lib/api';
import { ACTIVE } from '../lib/format';
import { Button } from './bits';
import { useFeedback } from './feedback';
import Sheet from './Sheet';

const digits = (n) => { const d = (n || '').replace(/\D/g, ''); return d.length === 10 ? `91${d}` : d.replace(/^0/, '91'); };
export const whatsapp = (number, text) => `https://wa.me/${digits(number)}?text=${encodeURIComponent(text)}`;

const copy = async (text, toast, done) => {
  try { await navigator.clipboard.writeText(text); toast(done); } catch { toast("Couldn't copy it", 'error'); }
};

// Sends the recipient a tracking link. The handover code is never put in the message or the link.
export function ShareTracking({ d, kind = 'quiet' }) {
  const [open, setOpen] = useState(false);
  const { toast } = useFeedback();
  const link = `${window.location.origin}/track/${d.trackingId}`;
  const text = `Hello${d.recipientName ? ` ${d.recipientName}` : ''}, a parcel is coming to you with Parcel Swift. Follow it here: ${link}`;
  const phone = digits(d.recipientContact);
  const close = () => setOpen(false);
  return (
    <>
      <Button kind={kind} icon={Send} onClick={() => setOpen(true)}>Share tracking</Button>
      {open && (
        <Sheet title="Send the tracking link" intro={text} onClose={close}>
          <div className="choices">
            <a href={whatsapp(phone, text)} target="_blank" rel="noopener noreferrer" onClick={close}>WhatsApp</a>
            <a href={`sms:+${phone}?&body=${encodeURIComponent(text)}`} onClick={close}>Text message</a>
            {navigator.share && <button type="button" onClick={() => { navigator.share({ text }).catch(() => {}); close(); }}>Another app</button>}
            <button type="button" onClick={() => { copy(link, toast, 'Tracking link copied'); close(); }}>Copy the link</button>
          </div>
        </Sheet>
      )}
    </>
  );
}

// The code is fetched only when asked for, and hides itself again.
export function HandoverCode({ d }) {
  const [code, setCode] = useState(null);
  const [busy, setBusy] = useState(false);
  const { toast } = useFeedback();
  if (!d.pickupPincode || !ACTIVE.includes(d.status) || d.status === 'returning') return null;
  const show = async () => {
    setBusy(true);
    try {
      setCode((await api.post(`/delivery/code/${d._id}`)).code);
      setTimeout(() => setCode(null), 60000);
    } catch (err) { toast(err.message, 'error'); }
    setBusy(false);
  };
  return (
    <div className="handover">
      {code ? (
        <>
          <strong>{code}</strong>
          <p>Give this to {d.recipientName} only. The agent asks for it at the door.</p>
          <div className="row"><Button kind="quiet" onClick={() => copy(code, toast, 'Code copied')}>Copy code</Button><Button kind="quiet" onClick={() => setCode(null)}>Hide</Button></div>
        </>
      ) : (
        <div className="row row-between"><span><b>Handover code</b><small>{d.recipientName} needs it to receive the parcel</small></span><Button kind="quiet" busy={busy} onClick={show}>Show code</Button></div>
      )}
    </div>
  );
}
