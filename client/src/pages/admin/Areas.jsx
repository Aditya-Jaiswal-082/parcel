// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useSite } from '../../lib/site';
import { useData } from '../../lib/useData';
import { Button, Empty, Field, LoadError, Notice, Page, Skeleton, Tabs } from '../../ui/bits';
import { useFeedback } from '../../ui/feedback';
import Search from '../../ui/Search';
import { download } from './Deliveries';

const STATUS = { live: 'Open', soon: 'Coming soon', paused: 'Paused' };
const TONE = { live: 'delivered', soon: 'pending', paused: 'cancelled' };
const blank = { pincode: '', name: '', status: 'live', place: '' };

// Reads "22.3110, 73.1680", which is what Google Maps copies when you right-click a spot
function readPlace(text) {
  if (!text.trim()) return { lat: null, lng: null };
  const m = text.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  return m ? { lat: +m[1], lng: +m[2] } : null;
}

// One area per line: pincode, name, latitude, longitude, status. The last three can be left out.
export function readLines(text) {
  const rows = [];
  const bad = [];
  for (const raw of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const parts = (raw.match(/("([^"]|"")*"|[^,\t])+/g) || []).map((p) => p.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
    if (/^pincode$/i.test(parts[0])) continue;
    const status = Object.entries(STATUS).find(([k, v]) => [k, v.toLowerCase()].includes(parts.at(-1)?.toLowerCase()))?.[0];
    if (status) parts.pop();
    const nums = [];
    while (parts.length > 2 && nums.length < 2 && /^-?\d+(\.\d+)?$/.test(parts.at(-1))) nums.unshift(+parts.pop());
    const [pincode, ...name] = parts;
    const located = nums.length === 2;
    if (!/^[1-9]\d{5}$/.test(pincode) || name.join(', ').length < 2) bad.push(raw);
    else rows.push({ pincode, name: name.join(', '), lat: located ? nums[0] : null, lng: located ? nums[1] : null, status: status || (located ? 'live' : 'soon') });
  }
  return { rows, bad };
}

export default function Areas() {
  const { data, error, loading, reload } = useData('/admin/areas');
  const { reload: reloadSite } = useSite();
  const { toast, confirm } = useFeedback();
  const [show, setShow] = useState('all');
  const [q, setQ] = useState('');
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [paste, setPaste] = useState(null);
  const [busy, setBusy] = useState(false);
  const list = data?.areas || [];
  const shown = list.filter((a) => (show === 'all' || a.status === show) && `${a.pincode} ${a.name}`.toLowerCase().includes(q.trim().toLowerCase()));

  const save = async (areas, done) => {
    setBusy(true);
    try { toast((await api.post('/admin/areas', { areas })).message); done?.(); } catch (err) { toast(err.message, 'error'); }
    await Promise.all([reload(), reloadSite()]);
    setBusy(false);
  };
  const submit = (e) => {
    e.preventDefault();
    const place = readPlace(form.place);
    const found = {};
    if (!/^[1-9]\d{5}$/.test(form.pincode)) found.pincode = 'Enter a 6-digit pincode';
    if (form.name.trim().length < 2) found.name = 'Enter the area name';
    if (!place) found.place = 'Use the form 22.3110, 73.1680';
    else if (form.status === 'live' && place.lat === null) found.place = 'Needed to open an area, because prices depend on it';
    setErrors(found);
    if (!Object.keys(found).length) save([{ pincode: form.pincode, name: form.name.trim(), status: form.status, ...place }], () => setForm(null));
  };
  const setStatus = (a, status) => {
    if (status === 'live' && a.lat === null) { edit({ ...a, status }); return toast('Add the map position to open this area', 'error'); }
    return save([{ pincode: a.pincode, name: a.name, lat: a.lat, lng: a.lng, status }]);
  };
  const edit = (a) => { setPaste(null); setErrors({}); setForm({ pincode: a.pincode, name: a.name || '', status: a.status || 'live', place: a.lat != null ? `${a.lat}, ${a.lng}` : '', old: !!a.name }); window.scrollTo({ top: 0 }); };
  const remove = async (a) => {
    if (!(await confirm({ title: `Remove ${a.pincode}?`, body: `${a.name} disappears from the site and nobody can book there. Parcels already booked carry on.`, yes: 'Remove area', no: 'Keep it', danger: true }))) return;
    try { toast((await api.delete(`/admin/areas/${a.pincode}`)).message); } catch (err) { toast(err.message, 'error'); }
    reload(); reloadSite();
  };
  const input = (name) => ({ name, value: form[name], error: errors[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }) });
  const parsed = paste === null ? null : readLines(paste);
  const count = (s) => list.filter((a) => a.status === s).length;

  return (
    <Page title="Service areas" intro="Customers can only book between open pincodes. Changes apply at once." actions={
      <>
        <Button kind="quiet" onClick={() => { setForm(null); setPaste(''); }}>Add many</Button>
        <Button onClick={() => { setPaste(null); setErrors({}); setForm(blank); }}>Add an area</Button>
      </>
    }>
      {form && (
        <form className="panel stack" onSubmit={submit} noValidate>
          <h2>{form.old ? `Edit ${form.pincode}` : 'Add an area'}</h2>
          <div className="split">
            <Field label="Pincode" inputMode="numeric" maxLength={6} readOnly={form.old} autoFocus={!form.old} {...input('pincode')} />
            <Field label="Area name" maxLength={100} placeholder="Alkapuri, Race Course" {...input('name')} />
            <Field label="Status" as="select" {...input('status')}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Field>
            <Field label="Map position" placeholder="22.3110, 73.1680" hint="In Google Maps, right-click the middle of the area and click the numbers to copy them" {...input('place')} />
          </div>
          <div className="row"><Button type="submit" busy={busy}>Save area</Button><Button kind="quiet" onClick={() => setForm(null)}>Discard</Button></div>
        </form>
      )}
      {parsed && (
        <div className="panel stack">
          <h2>Add many areas</h2>
          <p>One per line: pincode, name, latitude, longitude. Lines without a map position are saved as coming soon.</p>
          <Field label="Areas" as="textarea" rows="6" placeholder={'391410, Bhayli, 22.279, 73.128\n391760, Waghodia'} value={paste} onChange={(e) => setPaste(e.target.value)} />
          <label className="btn btn-quiet file">Choose a CSV file<input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={async (e) => { const f = e.target.files[0]; if (f && f.size < 200000) setPaste(await f.text()); }} /></label>
          {parsed.bad.length > 0 && <Notice>{parsed.bad.length} {parsed.bad.length === 1 ? 'line needs' : 'lines need'} fixing: {parsed.bad.slice(0, 3).join(' / ')}</Notice>}
          <div className="row"><Button busy={busy} disabled={busy || !parsed.rows.length || parsed.bad.length > 0} onClick={() => save(parsed.rows, () => setPaste(null))}>Save {parsed.rows.length || ''} areas</Button><Button kind="quiet" onClick={() => setPaste(null)}>Discard</Button></div>
        </div>
      )}
      {data?.requested.length > 0 && (
        <section className="stack">
          <h2>People are asking for</h2>
          <div className="row">{data.requested.map((r) => <Button key={r.pincode} kind="quiet" onClick={() => edit({ pincode: r.pincode, status: 'soon' })}>{r.pincode}, {r.waiting} waiting</Button>)}</div>
        </section>
      )}
      <div className="toolbar">
        <Tabs label="Show" value={show} onChange={setShow} options={[['all', 'All', list.length], ['live', 'Open', count('live')], ['soon', 'Coming soon', count('soon')], ['paused', 'Paused', count('paused')]]} />
        <Search value={q} onChange={setQ} placeholder="Search pincode or name" />
        <Button kind="quiet" onClick={() => download('service-areas.csv', [['pincode', 'name', 'latitude', 'longitude', 'status'], ...list.map((a) => [a.pincode, a.name, a.lat ?? '', a.lng ?? '', a.status])])}>Download as CSV</Button>
      </div>
      {error && !data && <LoadError error={error} retry={reload} />}
      {loading ? <Skeleton /> : data && (shown.length ? (
        <div className="table-card">
          <table>
            <thead><tr><th>Pincode</th><th>Area</th><th>Status</th><th className="num">From city centre</th><th className="num">Waiting</th><th><span className="sr">Actions</span></th></tr></thead>
            <tbody>
              {shown.map((a) => (
                <tr key={a.pincode}>
                  <td className="track-id">{a.pincode}</td>
                  <td className="grow">{a.name}</td>
                  <td><span className="row nowrap"><span className={`status status-${TONE[a.status]}`} aria-hidden="true" /><select aria-label={`Status of ${a.pincode}`} value={a.status} disabled={busy} onChange={(e) => setStatus(a, e.target.value)}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></span></td>
                  <td className="num" data-label="From centre">{a.km === null ? 'Not set' : `${a.km} km`}{a.km > 60 && <small className="bad">Check the position</small>}</td>
                  <td className="num" data-label={a.waiting ? 'Waiting' : undefined}>{a.waiting || null}</td>
                  <td><div className="row row-end"><button type="button" className="icon-btn" aria-label={`Edit ${a.pincode}`} onClick={() => edit(a)}><Pencil size={17} /></button><button type="button" className="icon-btn danger" aria-label={`Remove ${a.pincode}`} onClick={() => remove(a)}><Trash2 size={17} /></button></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty title="No areas here">{list.length ? 'Nothing fits this view.' : 'Add a pincode to start taking bookings.'}</Empty>)}
    </Page>
  );
}
