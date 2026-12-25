// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useSite } from '../lib/site';
import { useData } from '../lib/useData';
import { FAQ } from '../lib/seo';
import { dayTime } from '../lib/format';
import { Button, Field, Page } from '../ui/bits';
import { whatsapp } from '../ui/Share';
import { useFeedback } from '../ui/feedback';

export const TOPICS = [['late', 'My parcel is late'], ['damaged', 'Something is damaged or missing'], ['change', 'Change or cancel a booking'], ['payment', 'Payment or refund'], ['account', 'My account'], ['other', 'Something else']];

export function Messages({ items }) {
  return (
    <ol className="messages">
      {items.map((m, i) => (
        <li key={i} className={m.staff ? 'is-staff' : ''}><p>{m.text}</p><small>{m.staff ? 'Parcel Swift' : m.name}, {dayTime(m.at)}</small></li>
      ))}
    </ol>
  );
}

function Conversations() {
  const { user } = useAuth();
  const { state } = useLocation();
  const { toast } = useFeedback();
  const { data: tickets, reload } = useData('/support', { poll: 20000 });
  const { data: deliveries } = useData(user.role === 'agent' ? `/delivery/assigned/${user.id}` : `/delivery/user/${user.id}`);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(null);

  const send = async (e, path, build) => {
    e.preventDefault();
    const form = e.target;
    setBusy(path);
    setErrors({});
    try {
      await api.post(path, build(Object.fromEntries(new FormData(form))));
      form.reset();
      toast('Message sent');
      await reload();
    } catch (err) {
      if (err.fields.text) setErrors({ [path]: err.fields.text });
      else toast(err.message, 'error');
    }
    setBusy(null);
  };

  return (
    <>
      <form className="card stack" noValidate onSubmit={(e) => send(e, '/support', (v) => ({ ...v, deliveryId: v.deliveryId || null }))}>
        <h2>Send us a message</h2>
        <div className="split">
          <Field label="What is it about?" name="topic" as="select">{TOPICS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</Field>
          <Field key={deliveries ? 'loaded' : 'loading'} label="Which delivery? (optional)" name="deliveryId" as="select" defaultValue={state?.deliveryId || ''}>
            <option value="">None</option>
            {deliveries?.slice(0, 50).map((d) => <option key={d._id} value={d._id}>{d.trackingId}, {d.description}</option>)}
          </Field>
        </div>
        <Field label="Message" name="text" as="textarea" rows="4" maxLength={2000} error={errors['/support']} />
        <div><Button type="submit" busy={busy === '/support'}>Send message</Button></div>
      </form>
      {tickets?.map((t) => {
        const path = `/support/${t._id}/reply`;
        return (
          <section key={t._id} className="card stack">
            <h2>{TOPICS.find(([k]) => k === t.topic)?.[1]}{t.deliveryId && <small className="ticket-ref">{t.deliveryId.trackingId}</small>}</h2>
            <Messages items={t.messages} />
            <form className="inline-form" noValidate onSubmit={(e) => send(e, path, (v) => v)}>
              <Field label={t.status === 'closed' ? 'Closed. Reply to open it again' : 'Reply'} name="text" maxLength={2000} error={errors[path]} autoComplete="off" />
              <Button type="submit" kind="quiet" busy={busy === path}>Reply</Button>
            </form>
          </section>
        );
      })}
    </>
  );
}

export default function Help() {
  const { user } = useAuth();
  const { site } = useSite();
  return (
    <Page title="Help" narrow>
      <div className="faq">
        {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
      </div>
      <div className="row">
        <Link className="btn btn-quiet" to="/claims">Claim for loss or damage</Link>
        <Link className="btn btn-quiet" to="/items">What you can send</Link>
        {site?.whatsapp && <a className="btn btn-quiet" href={whatsapp(site.whatsapp, 'Hello Parcel Swift, I need help with ')} target="_blank" rel="noopener noreferrer">WhatsApp us</a>}
      </div>
      {(site?.supportPhone || site?.supportEmail) && (
        <p>
          Prefer to talk? {site.supportPhone && <a href={`tel:${site.supportPhone.replace(/[^\d+]/g, '')}`}>{site.supportPhone}</a>}
          {site.supportPhone && site.supportEmail && ' or '}
          {site.supportEmail && <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a>}
        </p>
      )}
      {user && !user.step ? <Conversations /> : user === null && (
        <div className="card stack">
          <h2>Send us a message</h2>
          <p>Log in so we can see your deliveries and reply to you here.</p>
          <div><Link className="btn btn-primary" to="/login" state={{ from: '/help' }}>Log in</Link></div>
        </div>
      )}
    </Page>
  );
}
