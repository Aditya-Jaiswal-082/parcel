// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useEffect, useRef, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { Trash2, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useData } from '../../lib/useData';
import { ACTIVE, day, dayTime, FAILED, MEDICINE, money, OPEN, PAID_BY, priceOf, PROBLEMS, STATUS } from '../../lib/format';
import { Button, Chip, Empty, Field, FromTo, LoadError, Notice, Page, Skeleton, Tabs } from '../../ui/bits';
import { useFeedback } from '../../ui/feedback';
import { matches } from '../../ui/ParcelCard';
import { Photos } from '../../ui/Photo';
import Search from '../../ui/Search';

const GROUPS = {
  all: () => true,
  waiting: (d) => OPEN.includes(d.status),
  moving: (d) => ['assigned', 'picked_up', 'in_transit', 'retry', 'returning'].includes(d.status),
  problem: (d) => d.problem?.open && ACTIVE.includes(d.status),
  delivered: (d) => ['delivered', 'returned'].includes(d.status),
  cancelled: (d) => d.status === 'cancelled',
};

const stars = (r) => r && `${r.stars} / 5${r.comment ? `: ${r.comment}` : ''}`;

function Detail({ id, agents, onClose, onChange }) {
  const { data: d, error, reload } = useData(`/admin/delivery/${id}`);
  const { toast, confirm } = useFeedback();
  const [agent, setAgent] = useState('');
  const [code, setCode] = useState(null);
  const box = useRef(null);
  useEffect(() => { box.current?.focus(); }, [id]);
  const run = async (action, close) => {
    try { toast((await action()).message); } catch (err) { toast(err.message, 'error'); }
    onChange();
    if (close) onClose(); else reload();
  };
  const move = async (status) => {
    const answer = await confirm({
      title: `Set to "${STATUS[status].label}"?`,
      body: status === 'cancelled' && d.paidAt ? `The customer has paid ${money(priceOf(d))}. You will need to refund it.` : 'The customer is told, and it is recorded in Activity.',
      fields: [{ name: 'note', label: 'Reason (kept with the delivery)', maxLength: 300, required: true, minLength: 3 }],
      yes: 'Change status', danger: status === 'cancelled',
    });
    if (answer) run(() => api.patch(`/admin/delivery/${id}/status`, { status, note: answer.note }));
  };
  const reveal = async () => { try { setCode((await api.post(`/admin/delivery/${id}/code`)).code); } catch (err) { toast(err.message, 'error'); } };
  const refuse = async () => {
    const answer = await confirm({ title: 'Refuse this prescription?', body: 'The booking is cancelled and the customer is told.', fields: [{ name: 'note', label: 'Why?', required: true, minLength: 3, maxLength: 300 }], yes: 'Refuse and cancel', danger: true });
    if (answer) run(() => api.post(`/admin/delivery/${id}/prescription`, { ok: false, note: answer.note }));
  };
  const resolve = async () => {
    const answer = await confirm({ title: 'Resolve this problem', body: 'Your message goes to the customer and the agent.', fields: [{ name: 'message', label: 'Message (optional)', as: 'textarea', rows: 3, maxLength: 300 }], yes: 'Mark as resolved' });
    if (answer) run(() => api.patch(`/admin/delivery/${id}/resolve`, answer));
  };
  const remove = async () => {
    if (await confirm({ title: `Delete ${d.trackingId}?`, body: "The delivery and its history are removed for good. You can't undo this. To stop a delivery, cancel it instead.", yes: 'Delete delivery', no: 'Keep it', danger: true })) run(() => api.delete(`/delivery/admin-delete/${id}`), true);
  };
  const person = (p) => p && <>{p.name}<small>{[p.phone, p.email].filter(Boolean).join(', ')}</small></>;
  return (
    <aside className="drawer" ref={box} tabIndex={-1} aria-label="Delivery details" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <button type="button" className="icon-btn drawer-close" aria-label="Close" onClick={onClose}><X size={20} /></button>
      {error && !d && <LoadError error={error} retry={reload} />}
      {!d && !error && <Skeleton rows={2} />}
      {d && (
        <div className="stack">
          <header><h2>{d.trackingId}</h2><Chip status={d.status} /></header>
          {d.problem?.open && ACTIVE.includes(d.status) && <Notice kind="warn" action={<Button kind="quiet" onClick={resolve}>Resolve</Button>}><strong>{PROBLEMS[d.problem.reason]}</strong> {d.problem.note}</Notice>}
          {d.status === 'cancelled' && d.paidAt && !d.refundedAt && <Notice action={<Button kind="quiet" onClick={() => run(() => api.patch(`/admin/delivery/${id}/refunded`))}>Mark as refunded</Button>}>Refund {money(priceOf(d))} to the customer.</Notice>}
          {d.prescription === 'check' && ACTIVE.includes(d.status) && (
            <div className="panel stack"><h3>Prescription to check</h3><Photos deliveryId={id} only={['prescription']} /><p>It should be recent, signed by a doctor, and name the medicine and the person receiving it.</p><div className="row"><Button onClick={() => run(() => api.post(`/admin/delivery/${id}/prescription`, { ok: true }))}>Approve</Button><Button kind="danger-quiet" onClick={refuse}>Refuse and cancel</Button></div></div>
          )}
          {ACTIVE.includes(d.status) && d.prescription !== 'check' && (
            <div className="inline-form">
              <Field label={d.assignedAgent ? `With ${d.assignedAgent.name}. Move to` : 'Give to'} as="select" value={agent} onChange={(e) => setAgent(e.target.value)}>
                <option value="">Choose an agent</option>
                {agents?.filter((a) => !a.suspended && a._id !== d.assignedAgent?._id).map((a) => <option key={a._id} value={a._id}>{a.name} ({a.active} now)</option>)}
              </Field>
              <Button disabled={!agent} onClick={() => run(() => api.patch(`/admin/delivery/${id}/agent`, { agentId: agent })).then(() => setAgent(''))}>{d.assignedAgent ? 'Move' : 'Assign'}</Button>
            </div>
          )}
          <FromTo from={d.senderName} fromNote={[d.pickupUnit, d.pickupAddress, d.additionalInfoPickup, d.contactNumber].filter(Boolean).join(', ')} to={d.recipientName} toNote={[d.deliveryUnit, d.deliveryAddress, d.additionalInfoDelivery, d.recipientContact].filter(Boolean).join(', ')} />
          <dl className="facts">
            {[
              ['Customer', person(d.userId) || 'Deleted account'], ['Agent', person(d.assignedAgent)], ['Contents', d.description], ['Weight', d.packageWeight && `${d.packageWeight.replace('-', ' to ')} kg`], ['Due', day(d.deliveryDate)], ['Distance', d.estimatedDistance && `${d.estimatedDistance} km`],
              ['Price', money(priceOf(d))], ['Paid', d.paidAt ? dayTime(d.paidAt) : 'Not yet'], ['Paid by', PAID_BY[d.paymentMethod]], ['UPI', d.payment && `${{ waiting: 'Not paid yet', submitted: 'To check', confirmed: 'Confirmed', void: 'Not needed' }[d.payment.status]}${d.payment.ref ? `, ${d.payment.ref}` : ''}`], ['Declared value', d.declaredValue > 0 && `${money(d.declaredValue)}, covered to ${money(d.cover)}`], ['Medicine', MEDICINE[d.medicine]], ['Route', d.route?.name], ['Tries', d.attempts?.length > 0 && d.attempts.map((a) => FAILED[a.reason]).join(', ')], ['Care', [d.urgency === 'express' && 'Express', d.fragile && 'Fragile', d.requiresSignature && 'Signature', d.requiresPackaging && 'Packing'].filter(Boolean).join(', ')],
              ['Instructions', d.specialInstructions], ['Customer says', stars(d.customerReview)], ['Agent says', stars(d.agentReview)],
            ].filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          <Photos deliveryId={id} only={['pickup', 'drop', 'door', 'return', 'claim']} />
          {d.handoverCode === undefined && ACTIVE.includes(d.status) && d.pickupPincode && (code ? <p className="handover is-inline"><span>Handover code</span><strong>{code}</strong></p> : <div><Button kind="quiet" onClick={reveal}>Show handover code</Button><p className="field-hint">Looking at it is recorded in Activity.</p></div>)}
          <ol className="timeline">
            {[...(d.statusUpdates || [])].reverse().map((u, i) => <li key={i}><span>{STATUS[u.status]?.label || 'Updated'}{u.updatedBy && <small>{u.updatedBy.name}{(u.notes || u.reason) && `: ${u.notes || u.reason}`}</small>}</span><time>{dayTime(u.timestamp)}</time></li>)}
          </ol>
          <div className="row">
            <select aria-label="Change status" value="" onChange={(e) => e.target.value && move(e.target.value)}>
              <option value="">Change status</option>
              {['pending', 'assigned', 'picked_up', 'in_transit', 'returning', 'returned', 'delivered', 'cancelled'].filter((s) => s !== d.status && (d.assignedAgent || ['pending', 'cancelled'].includes(s)) && !(s === 'cancelled' && d.status === 'delivered')).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
            </select>
            <button type="button" className="icon-btn danger" aria-label="Delete delivery" onClick={remove}><Trash2 size={18} /></button>
          </div>
        </div>
      )}
    </aside>
  );
}

const cell = (v) => {
  const text = String(v ?? '');
  // A leading = + - or @ would run as a formula when the file is opened in Excel
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};
export function download(name, rows) {
  const url = URL.createObjectURL(new Blob(['\ufeff', rows.map((r) => r.map(cell).join(',')).join('\n')], { type: 'text/csv' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Deliveries() {
  const [params, setParams] = useSearchParams();
  const all = useData('/delivery/all', { poll: 30000 });
  const agents = useData('/admin/agents');
  const { reload: reloadOverview } = useOutletContext();
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(50);
  const group = GROUPS[params.get('show')] ? params.get('show') : 'all';
  const id = params.get('id');
  const set = (key, value) => setParams((p) => { if (value) p.set(key, value); else p.delete(key); return p; }, { replace: true });
  const list = all.data || [];
  const shown = list.filter((d) => GROUPS[group](d) && (matches(d, q) || [d.userId?.name, d.assignedAgent?.name, d.contactNumber, d.recipientContact].some((v) => v?.toLowerCase().includes(q.trim().toLowerCase()))));
  const save = () => download(`deliveries-${new Date().toLocaleDateString('en-CA')}.csv`, [
    ['Tracking ID', 'Status', 'Booked', 'Due', 'Customer', 'From', 'To', 'Agent', 'Price', 'Paid', 'Paid by'],
    ...shown.map((d) => [d.trackingId, STATUS[d.status]?.label, dayTime(d.createdAt), day(d.deliveryDate), d.userId?.name, d.pickupAddress, d.deliveryAddress, d.assignedAgent?.name, priceOf(d), d.paidAt ? 'Yes' : 'No', PAID_BY[d.paymentMethod] || '']),
  ]);
  return (
    <Page title="Deliveries" actions={<Button kind="quiet" onClick={save} disabled={!shown.length}>Download as CSV</Button>}>
      <div className="toolbar">
        <Tabs label="Show" value={group} onChange={(g) => { set('show', g === 'all' ? '' : g); setLimit(50); }} options={[['all', 'All'], ['waiting', 'Waiting'], ['moving', 'On the move'], ['problem', 'Problems'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled']].map(([k, t]) => [k, t, list.filter(GROUPS[k]).length])} />
        <Search value={q} onChange={setQ} placeholder="Search ID, name, phone or address" />
      </div>
      {all.error && !all.data && <LoadError error={all.error} retry={all.reload} />}
      {all.loading ? <Skeleton /> : all.data && (shown.length ? (
        <div className="table-card">
          <table className="rows">
            <thead><tr><th>Tracking ID</th><th>Status</th><th>Route</th><th>Customer</th><th>Agent</th><th>Due</th><th className="num">Price</th></tr></thead>
            <tbody>
              {shown.slice(0, limit).map((d) => (
                <tr key={d._id} className={d._id === id ? 'is-on' : ''} onClick={() => set('id', d._id)}>
                  <td><button type="button" className="link-btn track-id" onClick={(e) => { e.stopPropagation(); set('id', d._id); }}>{d.trackingId}</button>{d.urgency === 'express' && <small>Express</small>}</td>
                  <td><Chip status={d.status} />{d.problem?.open && ACTIVE.includes(d.status) && <small className="bad">Problem</small>}</td>
                  <td className="wide">{d.pickupPincode ? `${d.pickupPincode} to ${d.deliveryPincode}` : 'Older booking'}</td>
                  <td>{d.userId?.name || 'Deleted account'}</td>
                  <td data-label={d.assignedAgent ? 'With' : undefined}>{d.assignedAgent?.name}</td>
                  <td data-label="Due">{d.deliveryDate ? day(d.deliveryDate) : 'Not set'}</td>
                  <td className="num">{money(priceOf(d))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length > limit && <Button kind="quiet" onClick={() => setLimit(limit + 50)}>Show more</Button>}
        </div>
      ) : <Empty title="No deliveries here">{list.length ? 'Nothing fits this view.' : 'Bookings will appear here as they come in.'}</Empty>)}
      {id && <Detail key={id} id={id} agents={agents.data} onClose={() => set('id', '')} onChange={() => { all.reload(); agents.reload(); reloadOverview(); }} />}
    </Page>
  );
}
