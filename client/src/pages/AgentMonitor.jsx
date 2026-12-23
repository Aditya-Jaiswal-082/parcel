import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../lib/useData';
import { ago, dayTime, money, STATUS } from '../lib/format';
import { Chip, Empty, Field, LoadError, Page, Skeleton, Tabs } from '../ui/bits';

function since(range) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (range === 'month') d.setDate(1);
  return range === 'all' ? '' : `?from=${encodeURIComponent(d.toISOString())}`;
}

export default function AgentMonitor() {
  const agents = useData('/admin/agents');
  const [range, setRange] = useState('today');
  const [f, setF] = useState({ agentId: '', status: '', from: '', to: '' });
  const query = useMemo(() => since(range), [range]);
  const earnings = useData(`/admin/agent-earnings${query}`);
  const tasks = useData(`/admin/agent-tasks${f.agentId ? `?agentId=${f.agentId}` : ''}`, { poll: 60000 });
  const set = (key) => (e) => setF({ ...f, [key]: e.target.value });

  const earned = new Map((earnings.data || []).map((e) => [e.agentId, e]));
  const rows = (tasks.data || []).filter((t) => {
    const at = new Date(t.assignedAt || t.createdAt);
    return (!f.status || t.status === f.status) && (!f.from || at >= new Date(`${f.from}T00:00`)) && (!f.to || at <= new Date(`${f.to}T23:59:59`));
  });
  const error = [agents, earnings, tasks].find((x) => x.error && !x.data);

  return (
    <Page title="Agents" intro="What each agent has delivered, and what they are carrying.">
      {error && <LoadError error={error.error} retry={error.reload} />}
      <section className="stack">
        <div className="toolbar"><h2>Delivered</h2><Tabs label="Period" value={range} onChange={setRange} options={[['today', 'Today'], ['month', 'This month'], ['all', 'All time']]} /></div>
        {agents.loading ? <Skeleton rows={1} /> : agents.data?.length ? (
          <ul className="agents">
            {agents.data.map((a) => {
              const e = earned.get(a._id);
              return (
                <li key={a._id}>
                  <div><strong>{a.name}</strong><small>{e?.deliveriesCount || 0} delivered</small></div>
                  <b>{money(e?.totalEarnings)}</b>
                </li>
              );
            })}
          </ul>
        ) : <Empty title="No agents yet" action={<Link className="btn btn-primary" to="/admin/users">Go to People</Link>}>Change someone's role to agent to get started.</Empty>}
      </section>
      <section className="stack">
        <h2>Assigned deliveries</h2>
        <div className="filters">
          <Field label="Agent" as="select" value={f.agentId} onChange={set('agentId')}><option value="">All agents</option>{agents.data?.map((a) => <option key={a._id} value={a._id}>{a.name}</option>)}</Field>
          <Field label="Status" as="select" value={f.status} onChange={set('status')}>
            <option value="">Any status</option>{['assigned', 'picked_up', 'in_transit', 'delivered', 'cancelled'].map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
          </Field>
          <Field label="Assigned from" type="date" value={f.from} onChange={set('from')} />
          <Field label="Assigned to" type="date" value={f.to} onChange={set('to')} />
        </div>
        {tasks.loading ? <Skeleton /> : tasks.data && (rows.length ? (
          <div className="table-card">
            <table>
              <thead><tr><th>Tracking ID</th><th>Agent</th><th>Status</th><th>Assigned</th><th>Last update</th><th>Customer</th><th>From</th><th>To</th></tr></thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.deliveryId}>
                    <td className="track-id">{t.trackingId}</td>
                    <td>{t.agent?.name || 'Deleted agent'}</td>
                    <td><Chip status={t.status} /></td>
                    <td>{dayTime(t.assignedAt)}</td>
                    <td>{ago(t.lastUpdated)}</td>
                    <td>{t.user?.name || 'Deleted account'}</td>
                    <td className="addr">{t.pickupAddress}</td>
                    <td className="addr">{t.deliveryAddress}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty title="No deliveries here">Nothing fits these filters.</Empty>)}
      </section>
    </Page>
  );
}
