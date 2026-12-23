import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useData } from '../lib/useData';
import { Button, Empty, LoadError, Notice, Page, Skeleton } from '../ui/bits';
import { useFeedback } from '../ui/feedback';
import ParcelCard from '../ui/ParcelCard';

export default function AdminAssign() {
  const open = useData('/delivery/unassigned', { poll: 30000 });
  const agents = useData('/admin/agents');
  const { toast, confirm } = useFeedback();
  const [picked, setPicked] = useState({});
  const [busy, setBusy] = useState(null);

  const run = async (id, action) => {
    setBusy(id);
    try { toast((await action()).message); } catch (err) { toast(err.message, 'error'); }
    await open.reload();
    setBusy(null);
  };
  const remove = async (d) => {
    const yes = await confirm({ title: `Delete ${d.trackingId}?`, body: "The delivery and its history are removed for good, and the customer is told. You can't undo this.", yes: 'Delete delivery', no: 'Keep it', danger: true });
    if (yes) run(d._id, () => api.delete(`/delivery/admin-delete/${d._id}`));
  };

  const error = (!open.data && open.error) || (!agents.data && agents.error);
  return (
    <Page title="Assign deliveries" intro={open.data ? `${open.data.length} waiting for an agent` : undefined}>
      {error && <LoadError error={error} retry={() => { open.reload(); agents.reload(); }} />}
      {agents.data?.length === 0 && <Notice kind="warn" action={<Link className="btn btn-quiet" to="/admin/users">Go to People</Link>}>There are no agents yet. Change someone's role to agent first.</Notice>}
      {open.loading ? <Skeleton /> : open.data && (open.data.length ? (
        <div className="ledger">
          {open.data.map((d) => (
            <ParcelCard key={d._id} d={d} extra={[['Customer', d.userId?.name]]} actions={
              <>
                <select aria-label={`Agent for ${d.trackingId}`} value={picked[d._id] || ''} onChange={(e) => setPicked({ ...picked, [d._id]: e.target.value })}>
                  <option value="">Choose an agent</option>
                  {agents.data?.map((a) => <option key={a._id} value={a._id}>{a.name}</option>)}
                </select>
                <Button busy={busy === d._id} disabled={!picked[d._id] || busy === d._id} onClick={() => run(d._id, () => api.post(`/delivery/assign/${d._id}`, { agentId: picked[d._id] }))}>Assign</Button>
                <button type="button" className="icon-btn danger" aria-label={`Delete ${d.trackingId}`} onClick={() => remove(d)}><Trash2 size={18} /></button>
              </>
            } />
          ))}
        </div>
      ) : <Empty title="Everything is assigned">New bookings will appear here.</Empty>)}
    </Page>
  );
}
