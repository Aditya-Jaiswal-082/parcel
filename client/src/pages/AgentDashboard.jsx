// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/useData';
import { money, priceOf } from '../lib/format';
import { Button, Empty, LoadError, Page, Skeleton, Tally, Tabs } from '../ui/bits';
import { useFeedback } from '../ui/feedback';
import ParcelCard from '../ui/ParcelCard';

const KINDS = { all: () => true, express: (d) => d.urgency === 'express', fragile: (d) => d.fragile };
const isExpress = (d) => (d.urgency === 'express' ? 1 : 0);
const SORTS = {
  express: (a, b) => isExpress(b) - isExpress(a) || new Date(a.createdAt) - new Date(b.createdAt),
  newest: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
  price: (a, b) => priceOf(b) - priceOf(a),
  short: (a, b) => (a.estimatedDistance || 0) - (b.estimatedDistance || 0),
};

export default function AgentDashboard() {
  const { user } = useAuth();
  const { toast, confirm } = useFeedback();
  const jobs = useData('/delivery/unassigned', { poll: 20000 });
  const stats = useData(`/delivery/agent/stats/${user.id}`, { poll: 60000 });
  const [kind, setKind] = useState('all');
  const [sort, setSort] = useState('express');
  const [busy, setBusy] = useState(null);
  const list = jobs.data || [];
  const shown = list.filter(KINDS[kind]).sort(SORTS[sort]);

  const claim = async (d) => {
    const yes = await confirm({ title: `Claim ${d.trackingId}?`, body: `${d.estimatedDistance ? `${d.estimatedDistance} km for ` : ''}${money(priceOf(d))}. You will see the phone numbers once it is yours.`, yes: 'Claim job' });
    if (!yes) return;
    setBusy(d._id);
    try {
      await api.patch(`/delivery/claim/${d._id}`);
      toast('Job claimed. It is in My deliveries.');
    } catch (err) {
      toast(err.message, 'error');
    }
    await Promise.all([jobs.reload(), stats.reload()]);
    setBusy(null);
  };

  const s = stats.data || {};
  return (
    <Page title="Find jobs" intro={`Hello, ${user.name.split(' ')[0]}. Single jobs you can take on top of your route.`} actions={<Link className="btn btn-quiet" to="/agent-deliveries">My deliveries</Link>}>
      <Tally items={[['Open jobs', s.totalAvailable], ['In progress', s.totalAssigned], ['Delivered today', s.completedToday], ["Today's pay", money(s.earnings)]]} />
      <div className="toolbar">
        <Tabs label="Show" value={kind} onChange={setKind} options={[['all', 'All', list.length], ['express', 'Express', list.filter(KINDS.express).length], ['fragile', 'Fragile', list.filter(KINDS.fragile).length]]} />
        <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="express">Express, then oldest</option><option value="newest">Newest first</option><option value="price">Highest price</option><option value="short">Shortest trip</option>
        </select>
      </div>
      {jobs.error && !jobs.data && <LoadError error={jobs.error} retry={jobs.reload} />}
      {jobs.loading ? <Skeleton /> : jobs.data && (shown.length ? (
        <div className="ledger">
          {shown.map((d) => <ParcelCard key={d._id} d={d} details={false} actions={<Button busy={busy === d._id} onClick={() => claim(d)}>Claim job</Button>} />)}
        </div>
      ) : (
        <Empty title="No open jobs right now">Leave this page open and new ones will show up.</Empty>
      ))}
    </Page>
  );
}
