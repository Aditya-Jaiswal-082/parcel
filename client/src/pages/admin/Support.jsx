// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { api } from '../../lib/api';
import { useData } from '../../lib/useData';
import { Button, Empty, Field, LoadError, Page, Skeleton, Tabs } from '../../ui/bits';
import { useFeedback } from '../../ui/feedback';
import { Messages, TOPICS } from '../Help';

export default function Support() {
  const [status, setStatus] = useState('open');
  const { data, error, loading, reload } = useData(`/admin/tickets?status=${status}`, { poll: 15000 });
  const { reload: reloadOverview } = useOutletContext();
  const { toast, confirm } = useFeedback();
  const [busy, setBusy] = useState(null);

  const send = async (id, body) => {
    setBusy(id);
    try { toast((await api.post(`/admin/tickets/${id}`, body)).message); } catch (err) { toast(err.message, 'error'); }
    await reload();
    reloadOverview();
    setBusy(null);
  };
  const announce = async () => {
    const v = await confirm({
      title: 'Send an announcement', body: 'It appears in their notifications straight away.',
      fields: [{ name: 'userType', label: 'To', options: [['all', 'Customers and agents'], ['users', 'Customers'], ['agents', 'Agents']] }, { name: 'message', label: 'Message', as: 'textarea', rows: 4, required: true, minLength: 5, maxLength: 500 }],
      yes: 'Send announcement',
    });
    if (!v) return;
    try { toast((await api.post('/admin/broadcast', v)).message); } catch (err) { toast(err.message, 'error'); }
  };
  const n = (k) => data?.counts[k] || 0;
  return (
    <Page title="Support" actions={<Button kind="quiet" onClick={announce}>Send an announcement</Button>}>
      <Tabs label="Show" value={status} onChange={setStatus} options={[['open', 'Needs a reply', n('open')], ['answered', 'Answered', n('answered')], ['closed', 'Closed', n('closed')]]} />
      {error && !data && <LoadError error={error} retry={reload} />}
      {loading ? <Skeleton /> : data && (data.items.length ? data.items.map((t) => (
        <section key={t._id} className="card stack">
          <div>
            <h2>{t.userId?.name || 'Deleted account'}</h2>
            <p className="muted">{TOPICS.find(([k]) => k === t.topic)?.[1]}. {[t.userId?.email, t.userId?.phone].filter(Boolean).join(', ')} {t.deliveryId && <Link to={`/admin/deliveries?id=${t.deliveryId._id}`}>{t.deliveryId.trackingId}</Link>}</p>
          </div>
          <Messages items={t.messages} />
          <form className="stack" onSubmit={(e) => { e.preventDefault(); const form = e.target; const text = new FormData(form).get('text').trim(); if (text) send(t._id, { text }).then(() => form.reset()); }}>
            <Field label="Reply" name="text" as="textarea" rows="3" maxLength={2000} />
            <div className="row"><Button type="submit" busy={busy === t._id}>Send reply</Button>{t.status !== 'closed' && <Button kind="quiet" onClick={() => send(t._id, { close: true })}>Close without replying</Button>}</div>
          </form>
        </section>
      )) : <Empty title={status === 'open' ? 'Everyone has a reply' : 'Nothing here'}>Messages from customers and agents arrive here.</Empty>)}
    </Page>
  );
}
