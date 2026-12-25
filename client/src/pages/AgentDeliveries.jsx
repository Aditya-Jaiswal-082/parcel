// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Phone } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/useData';
import { NEXT, PROBLEMS } from '../lib/format';
import { Button, Empty, LoadError, Page, Skeleton, Tabs } from '../ui/bits';
import { useFeedback } from '../ui/feedback';
import ParcelCard, { matches } from '../ui/ParcelCard';
import AgentStep from '../ui/AgentStep';
import Directions from '../ui/Directions';
import RateButton from '../ui/Stars';
import Search from '../ui/Search';

const GROUPS = {
  active: (d) => !!NEXT[d.status],
  assigned: (d) => d.status === 'assigned',
  carrying: (d) => ['picked_up', 'in_transit', 'retry', 'returning'].includes(d.status),
  done: (d) => ['delivered', 'returned', 'cancelled'].includes(d.status),
};

export default function AgentDeliveries() {
  const { user } = useAuth();
  const { toast, confirm } = useFeedback();
  const { data, error, loading, reload } = useData(`/delivery/assigned/${user.id}`, { poll: 30000 });
  const [group, setGroup] = useState('active');
  const [q, setQ] = useState('');
  const list = data || [];
  const shown = list.filter((d) => GROUPS[group](d) && matches(d, q));
  const count = (k) => list.filter(GROUPS[k]).length;

  const act = async (d, options, path, method = 'post') => {
    const answer = await confirm(options);
    if (!answer) return;
    try { toast((await api[method](`${path}/${d._id}`, answer)).message); } catch (err) { toast(err.message, 'error'); }
    await reload();
  };
  const report = (d) => act(d, {
    title: `Problem with ${d.trackingId}`,
    body: 'The office and the customer are told straight away.',
    fields: [{ name: 'reason', label: 'What happened?', options: Object.entries(PROBLEMS) }, { name: 'note', label: 'Details (optional)', as: 'textarea', rows: 3, maxLength: 300 }],
    yes: 'Report problem',
  }, '/delivery/problem');
  const release = (d) => act(d, {
    title: `Give back ${d.trackingId}?`,
    body: 'It returns to the job list for another agent.',
    fields: [{ name: 'reason', label: 'Why?', required: true, minLength: 3, maxLength: 200 }],
    yes: 'Give job back', danger: true,
  }, '/delivery/release', 'patch');

  return (
    <Page title="My deliveries" actions={<Link className="btn btn-primary" to="/AgentDashboard">Find jobs</Link>}>
      <div className="toolbar">
        <Tabs label="Show" value={group} onChange={setGroup} options={[['active', 'To do', count('active')], ['assigned', 'To pick up', count('assigned')], ['carrying', 'With me', count('carrying')], ['done', 'Finished', count('done')]]} />
        <Search value={q} onChange={setQ} placeholder="Search by ID, name or address" />
      </div>
      {error && !data && <LoadError error={error} retry={reload} />}
      {loading ? <Skeleton /> : data && (shown.length ? (
        <div className="ledger">
          {shown.map((d) => {
            const pickup = d.status === 'assigned';
            const phone = pickup || d.status === 'returning' ? d.contactNumber : d.recipientContact || d.contactNumber;
            return (
              <ParcelCard
                key={d._id} d={d} track={!!NEXT[d.status]} photos
                actions={NEXT[d.status] ? (
                  <>
                    <AgentStep d={d} reload={reload} />
                    <Directions to={pickup || d.status === 'returning' ? d.pickupAddress : d.deliveryAddress} />
                    <a className="btn btn-quiet" href={`tel:${(phone || '').replace(/[^\d+]/g, '')}`}><Phone size={18} /> Call</a>
                  </>
                ) : ['delivered', 'returned'].includes(d.status) && !d.agentRated && (
                  <RateButton kind="quiet" label="Rate the customer" path={`/delivery/rate-customer/${d._id}`} title="How was the customer?" intro="Was the parcel ready, and were they easy to deal with? Only the office sees this." onDone={reload} />
                )}
                more={NEXT[d.status] && (
                  <>
                    {d.problem?.open ? <span className="tag tag-red">Problem reported</span> : <Button kind="danger-quiet" onClick={() => report(d)}>Report a problem</Button>}
                    {pickup && !d.paidAt && <Button kind="danger-quiet" onClick={() => release(d)}>Give job back</Button>}
                  </>
                )}
              />
            );
          })}
        </div>
      ) : (
        <Empty title={q ? 'No matches' : 'Nothing here'} action={!q && group !== 'done' && <Link className="btn btn-primary" to="/AgentDashboard">Find jobs</Link>}>
          {q ? 'Try a different search.' : 'Parcels you claim will be listed here.'}
        </Empty>
      ))}
    </Page>
  );
}
