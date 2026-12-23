import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Navigation, Phone } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/useData';
import { NEXT, STATUS } from '../lib/format';
import { Button, Empty, LoadError, Page, Skeleton, Tabs } from '../ui/bits';
import { useFeedback } from '../ui/feedback';
import ParcelCard, { matches } from '../ui/ParcelCard';
import Search from '../ui/Search';

const GROUPS = {
  active: (d) => !!NEXT[d.status],
  assigned: (d) => d.status === 'assigned',
  carrying: (d) => ['picked_up', 'in_transit'].includes(d.status),
  done: (d) => ['delivered', 'cancelled'].includes(d.status),
};
const directions = (address) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;

export default function AgentDeliveries() {
  const { user } = useAuth();
  const { toast, confirm } = useFeedback();
  const { data, error, loading, reload } = useData(`/delivery/assigned/${user.id}`, { poll: 30000 });
  const [group, setGroup] = useState('active');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(null);
  const list = data || [];
  const shown = list.filter((d) => GROUPS[group](d) && matches(d, q));
  const count = (k) => list.filter(GROUPS[k]).length;

  const advance = async (d) => {
    const next = NEXT[d.status];
    if (next.to === 'delivered') {
      const yes = await confirm({ title: `Delivered ${d.trackingId}?`, body: d.requiresSignature ? 'Make sure the recipient has signed for it.' : 'Confirm that the recipient has the parcel.', yes: next.action });
      if (!yes) return;
    }
    setBusy(d._id);
    try {
      await api.patch(`/delivery/update-status/${d._id}`, { newStatus: next.to });
      toast(STATUS[next.to].label);
    } catch (err) {
      toast(err.message, 'error');
    }
    await reload();
    setBusy(null);
  };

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
            const phone = pickup ? d.contactNumber : d.recipientContact || d.contactNumber;
            return (
              <ParcelCard key={d._id} d={d} track={!!NEXT[d.status]} actions={NEXT[d.status] && (
                <>
                  <Button busy={busy === d._id} onClick={() => advance(d)}>{NEXT[d.status].action}</Button>
                  <a className="btn btn-quiet" href={directions(pickup ? d.pickupAddress : d.deliveryAddress)} target="_blank" rel="noopener noreferrer"><Navigation size={18} /> Directions to {pickup ? 'pickup' : 'drop-off'}</a>
                  <a className="btn btn-quiet" href={`tel:${phone.replace(/[^\d+]/g, '')}`}><Phone size={18} /> Call {pickup ? 'sender' : 'recipient'}</a>
                </>
              )} />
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
