// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { useData } from '../../lib/useData';
import { money } from '../../lib/format';
import { Button, Empty, LoadError, Page, Skeleton, Tally } from '../../ui/bits';
import { useFeedback } from '../../ui/feedback';

export default function Agents() {
  const { data, error, loading, reload } = useData('/admin/agents', { poll: 30000 });
  const { toast, confirm } = useFeedback();
  const settle = async (a) => {
    if (!(await confirm({ title: `Received ${money(a.cash)} from ${a.name}?`, body: `Count it first. It covers ${a.cashParcels} ${a.cashParcels === 1 ? 'parcel' : 'parcels'}, and ${a.name} gets a receipt in the app.`, yes: 'Cash received' }))) return;
    try { toast((await api.post(`/admin/agents/${a._id}/settle`, { amount: a.cash })).message); } catch (err) { toast(err.message, 'error'); }
    reload();
  };
  const payAgent = async (a) => {
    const v = await confirm({ title: `Pay ${a.name} ${money(a.payDue)}`, body: `Send it from your UPI app first${a.phone ? ` (phone ${a.phone})` : ''}. Then enter the reference, and ${a.name} sees it marked as paid.`, fields: [{ name: 'ref', label: '12-digit UPI reference (UTR)', inputMode: 'numeric', pattern: '\\d{12}', maxLength: 12, required: true, autoComplete: 'off' }], yes: 'Mark as paid' });
    if (!v) return;
    try { toast((await api.post(`/admin/agents/${a._id}/pay`, { amount: a.payDue, ref: v.ref })).message); } catch (err) { toast(err.message, 'error'); }
    reload();
  };
  const list = data || [];
  const sum = (k) => list.reduce((n, a) => n + a[k], 0);
  return (
    <Page title="Agents and pay" actions={<Link className="btn btn-quiet" to="/admin/users">Add an agent</Link>}>
      {error && !data && <LoadError error={error} retry={reload} />}
      {loading ? <Skeleton rows={1} /> : list.length ? (
        <>
          <Tally items={[['Agents', list.filter((a) => !a.suspended).length], ['Parcels in hand', sum('active')], ['Delivered today', sum('deliveredToday')], ['Cash to collect', money(sum('cash'))], ['Pay owed', money(sum('payDue'))]]} />
          <div className="table-card">
            <table>
              <thead><tr><th>Agent</th><th className="num">In hand</th><th className="num">Today</th><th className="num">Delivered</th><th className="num">Rating</th><th className="num">Cash held</th><th className="num">Pay owed</th><th><span className="sr">Actions</span></th></tr></thead>
              <tbody>
                {list.map((a) => (
                  <tr key={a._id}>
                    <td className="wide"><strong>{a.name}</strong>{a.suspended && <small className="bad">Paused</small>}{a.phone && <small><a href={`tel:${a.phone}`}>{a.phone}</a></small>}</td>
                    <td className="num" data-label="In hand">{a.active}</td><td className="num" data-label="Today">{a.deliveredToday}</td><td className="num" data-label="Delivered">{a.delivered}</td>
                    <td className="num" data-label="Rating">{a.rating ? a.rating.toFixed(1) : 'None'}</td><td className="num" data-label="Cash held"><strong>{money(a.cash)}</strong></td><td className="num" data-label="Pay owed"><strong>{money(a.payDue)}</strong></td>
                    <td><div className="row">{a.cash > 0 && <Button kind="quiet" onClick={() => settle(a)}>Receive cash</Button>}{a.payDue > 0 && <Button kind="quiet" onClick={() => payAgent(a)}>Pay</Button>}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : data && <Empty title="No agents yet" action={<Link className="btn btn-primary" to="/admin/users">Add an agent</Link>}>Agents collect and deliver the parcels.</Empty>}
    </Page>
  );
}
