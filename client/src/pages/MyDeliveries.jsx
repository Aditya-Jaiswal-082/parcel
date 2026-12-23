import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MapPin, Printer, RotateCcw } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/useData';
import { ACTIVE, dayTime, priceOf } from '../lib/format';
import { Button, Empty, LoadError, Page, Skeleton, Tabs } from '../ui/bits';
import { useFeedback } from '../ui/feedback';
import ParcelCard, { matches } from '../ui/ParcelCard';
import Search from '../ui/Search';

const GROUPS = { all: () => true, active: (d) => ACTIVE.includes(d.status), delivered: (d) => d.status === 'delivered', cancelled: (d) => d.status === 'cancelled' };
const SORTS = {
  newest: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
  date: (a, b) => new Date(a.deliveryDate) - new Date(b.deliveryDate),
  price: (a, b) => priceOf(b) - priceOf(a),
};

export default function MyDeliveries() {
  const { user } = useAuth();
  const { toast, confirm } = useFeedback();
  const navigate = useNavigate();
  const { data, error, loading, reload } = useData(`/delivery/user/${user.id}`, { poll: 30000 });
  const [group, setGroup] = useState('all');
  const [sort, setSort] = useState('newest');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(null);
  const list = data || [];
  const shown = list.filter((d) => GROUPS[group](d) && matches(d, q)).sort(SORTS[sort]);

  const cancel = async (d) => {
    const yes = await confirm({ title: `Cancel ${d.trackingId}?`, body: "The agent will be told not to continue. You can't undo this.", yes: 'Cancel delivery', no: 'Keep it', danger: true });
    if (!yes) return;
    setBusy(d._id);
    try {
      await api.patch(`/delivery/cancel/${d._id}`);
      toast('Delivery cancelled');
    } catch (err) {
      toast(err.message, 'error');
    }
    await reload();
    setBusy(null);
  };

  const again = (d) => navigate('/addtocart', { state: { repeat: d } });
  const send = <Link className="btn btn-primary" to="/addtocart">Send a parcel</Link>;
  const count = (k) => list.filter(GROUPS[k]).length;

  return (
    <Page title="My deliveries" actions={send}>
      <div className="toolbar">
        <Tabs label="Show" value={group} onChange={setGroup} options={[['all', 'All', count('all')], ['active', 'On the move', count('active')], ['delivered', 'Delivered', count('delivered')], ['cancelled', 'Cancelled', count('cancelled')]]} />
        <Search value={q} onChange={setQ} placeholder="Search by ID, address or contents" />
        <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="newest">Newest first</option><option value="date">Delivery date</option><option value="price">Highest price</option>
        </select>
      </div>
      {error && !data && <LoadError error={error} retry={reload} />}
      {loading ? <Skeleton /> : data && (shown.length ? (
        <div className="ledger">
          {shown.map((d) => (
            <ParcelCard key={d._id} d={d} track={ACTIVE.includes(d.status)} extra={[['Booked', dayTime(d.createdAt)]]} actions={
              <>
                <Link className="btn btn-quiet" to={`/track/${d.trackingId}`}><MapPin size={18} /> Track</Link>
                <Button kind="quiet" icon={RotateCcw} onClick={() => again(d)}>Send again</Button>
                {d.status === 'delivered' && <Link className="btn btn-quiet" to={`/receipt/${d._id}`}><Printer size={18} /> Receipt</Link>}
                {ACTIVE.includes(d.status) && <Button kind="danger-quiet" busy={busy === d._id} onClick={() => cancel(d)}>Cancel delivery</Button>}
              </>
            } />
          ))}
        </div>
      ) : list.length ? (
        <Empty title="No matches" action={<Button kind="quiet" onClick={() => { setQ(''); setGroup('all'); }}>Clear search and filters</Button>}>Nothing fits this search.</Empty>
      ) : (
        <Empty title="No deliveries yet" action={send}>Your bookings will be listed here.</Empty>
      ))}
    </Page>
  );
}
