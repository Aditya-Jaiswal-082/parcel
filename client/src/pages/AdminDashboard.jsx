import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../lib/useData';
import { dayTime } from '../lib/format';
import { Empty, LoadError, Page, Skeleton, Tally, Tabs } from '../ui/bits';
import ParcelCard, { matches } from '../ui/ParcelCard';
import Search from '../ui/Search';

const GROUPS = {
  all: () => true,
  open: (d) => ['pending', 'created'].includes(d.status),
  moving: (d) => ['assigned', 'picked_up', 'in_transit'].includes(d.status),
  delivered: (d) => d.status === 'delivered',
  cancelled: (d) => d.status === 'cancelled',
};
const PAGE = 25;
const person = (p) => p && <>{p.name}<small>{p.email}</small></>;

export default function AdminDashboard() {
  const all = useData('/delivery/all', { poll: 60000 });
  const { data: totals } = useData('/admin/dashboard', { poll: 60000 });
  const [group, setGroup] = useState('all');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const s = totals?.deliveries || {};
  const n = (...keys) => keys.reduce((sum, k) => sum + (s[k] || 0), 0);
  const list = all.data || [];
  const shown = list.filter((d) => GROUPS[group](d) && (matches(d, q) || d.userId?.name?.toLowerCase().includes(q.toLowerCase())));
  return (
    <Page title="All deliveries" actions={<Link className="btn btn-primary" to="/adminassigndelivery">Assign deliveries</Link>}>
      <Tally items={[['Waiting for an agent', n('pending', 'created')], ['With an agent', n('assigned', 'picked_up', 'in_transit')], ['Delivered', n('delivered')], ['Agents', totals?.users?.agent]]} />
      <div className="toolbar">
        <Tabs label="Show" value={group} onChange={(g) => { setGroup(g); setLimit(PAGE); }} options={[['all', 'All'], ['open', 'Waiting'], ['moving', 'With an agent'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled']]} />
        <Search value={q} onChange={setQ} placeholder="Search by ID, name or address" />
      </div>
      {all.error && !all.data && <LoadError error={all.error} retry={all.reload} />}
      {all.loading ? <Skeleton /> : all.data && (shown.length ? (
        <div className="ledger">
          {shown.slice(0, limit).map((d) => <ParcelCard key={d._id} d={d} extra={[['Customer', person(d.userId) || 'Deleted account'], ['Agent', person(d.assignedAgent)], ['Booked', dayTime(d.createdAt)]]} />)}
          {shown.length > limit && <button type="button" className="btn btn-quiet" onClick={() => setLimit(limit + PAGE)}>Show more</button>}
        </div>
      ) : <Empty title="No deliveries here">Nothing fits this view.</Empty>)}
    </Page>
  );
}
