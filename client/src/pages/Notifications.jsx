// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/useData';
import { ago } from '../lib/format';
import { Button, Empty, LoadError, Page, Skeleton, Tabs } from '../ui/bits';
import { useFeedback } from '../ui/feedback';

// The page where something can be done about it
const pageFor = (role, n) => {
  const says = (words) => words.test(n.message);
  if (role === 'admin') return says(/^Claim /) ? '/admin/claims' : says(/^UPI payment/) ? '/admin/payments' : says(/^Route finished/) ? '/admin/agents' : n.type === 'support' ? '/admin/support' : n.deliveryId ? `/admin/deliveries?id=${n.deliveryId}` : '/AdminDashboard';
  if (role === 'agent') return says(/paid|earned|received/) ? '/agent-earnings' : says(/route/) ? '/agent-route' : says(/^New delivery/) ? '/AgentDashboard' : '/agent-deliveries';
  return says(/claim/) ? '/claims' : says(/prepaid drops/) ? '/prepaid' : n.type === 'support' ? '/help' : '/cart';
};

const refreshBell = () => window.dispatchEvent(new Event('notifications-read'));

export default function Notifications() {
  const [limit, setLimit] = useState(50);
  const { data, error, loading, reload } = useData(`/notifications?limit=${limit}`, { poll: 30000 });
  const { toast } = useFeedback();
  const { user } = useAuth();
  const [show, setShow] = useState('all');
  const items = (data?.items || []).filter((n) => show === 'all' || !n.read);

  const act = async (action) => {
    try { await action(); } catch (err) { toast(err.message, 'error'); }
    await reload();
    refreshBell();
  };
  const markAll = <Button kind="quiet" onClick={() => act(() => api.patch('/notifications/read'))}>Mark all as read</Button>;

  return (
    <Page title="Notifications" narrow actions={data?.unread > 0 && markAll}>
      <div className="toolbar"><Tabs label="Show" value={show} onChange={setShow} options={[['all', 'All', data?.total ?? 0], ['unread', 'Unread', data?.unread ?? 0]]} /></div>
      {error && !data && <LoadError error={error} retry={reload} />}
      {loading ? <Skeleton /> : data && (items.length ? (
        <ul className="notes">
          {items.map((n) => (
              <li key={n._id} className={`note ${n.read ? '' : 'is-unread'}`}>
                <div><p><Link to={pageFor(user.role, n)} onClick={() => !n.read && api.patch('/notifications/read', { ids: [n._id] }).then(refreshBell, () => {})}>{n.message}</Link></p><time>{ago(n.createdAt)}</time></div>
                {!n.read && <button type="button" className="link-btn" onClick={() => act(() => api.patch('/notifications/read', { ids: [n._id] }))}>Mark as read</button>}
                <button type="button" className="icon-btn danger" aria-label="Delete notification" onClick={() => act(() => api.delete(`/notifications/${n._id}`))}><Trash2 size={17} /></button>
              </li>
          ))}
          {data.total > limit && limit < 100 && <Button kind="quiet" onClick={() => setLimit(100)}>Show more</Button>}
        </ul>
      ) : <Empty title="All caught up">Updates about your deliveries will appear here.</Empty>)}
    </Page>
  );
}
