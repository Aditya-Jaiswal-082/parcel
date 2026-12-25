// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { api } from '../../lib/api';
import { useSite } from '../../lib/site';
import { useData } from '../../lib/useData';
import { Button, Check, Field, LoadError, Notice, Page, Skeleton } from '../../ui/bits';
import { useFeedback } from '../../ui/feedback';

const RULES = [
  ['maxDistanceKm', 'Longest trip, in km'],
  ['bookingDaysAhead', 'How many days ahead people can book'],
  ['maxActivePerCustomer', 'Parcels one customer can have at once'],
  ['maxActivePerAgent', 'Parcels one agent can claim at once'],
];
const PRICES = [
  ['base', 'Every delivery'], ['perKm', 'Each kilometre'], ['minimum', 'Lowest total price'], ['expressPercent', 'Express, % extra'],
  ['fragile', 'Fragile handling'], ['signature', 'Signature on delivery'], ['sameBuildingDiscount', 'Discount within one building'],
];
const WEIGHT = [['0-1', 'Up to 1 kg'], ['1-3', '1 to 3 kg'], ['3-5', '3 to 5 kg'], ['5-10', '5 to 10 kg'], ['10+', 'Over 10 kg']];
const PACKING = [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large'], ['extra-large', 'Extra large']];

const GROUPS = ['rates', 'payments', 'pay', 'prepaid', 'mail'];
const get = (o, path) => path.split('.').reduce((x, k) => x?.[k], o);
const put = (o, [k, ...rest], v) => ({ ...o, [k]: rest.length ? put(o[k], rest, v) : v });

function Form({ start, onSaved }) {
  const [v, setV] = useState(start);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const { toast } = useFeedback();
  const set = (path, value) => setV((o) => put(o, path.split('.'), value));
  const number = (path, label) => (
    <Field key={path} label={label} type="number" min="0" step="any" inputMode="decimal" error={errors[path]} value={get(v, path)} onChange={(e) => set(path, e.target.value)} />
  );
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    const numbers = (o) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, typeof x === 'object' ? numbers(x) : x === '' ? NaN : Number(x)]));
    try {
      const body = { ...v, rates: numbers(v.rates), pay: numbers(v.pay), prepaid: numbers(v.prepaid), ...numbers(Object.fromEntries([...RULES, ['coverMax']].map(([k]) => [k, v[k]]))) };
      onSaved(await api.patch('/admin/settings', body));
      toast('Saved. New bookings use these now.');
    } catch (err) {
      setErrors(err.fields);
      toast(err.message, 'error');
      requestAnimationFrame(() => document.querySelector('.has-error input')?.focus());
    }
    setBusy(false);
  };
  return (
    <form className="stack settings" onSubmit={submit} noValidate>
      <section className="card stack">
        <h2>Bookings</h2>
        <Check label="Take new bookings" hint="Turn off for holidays, bad weather or when you are too busy" checked={v.bookingsOpen} onChange={(e) => set('bookingsOpen', e.target.checked)} />
        <Field label="Message when bookings are off" maxLength={200} error={errors.closedMessage} value={v.closedMessage} onChange={(e) => set('closedMessage', e.target.value)} />
        <div className="cols">{RULES.map(([k, l]) => number(k, l))}</div>
      </section>
      <section className="card stack">
        <h2>Support contact</h2>
        <p className="muted">Shown to everyone on the home page and in Help.</p>
        <div className="split">
          <Field label="Phone" type="tel" maxLength={18} error={errors.supportPhone} value={v.supportPhone} onChange={(e) => set('supportPhone', e.target.value)} />
          <Field label="WhatsApp for bookings" type="tel" maxLength={18} placeholder="+91 98765 43210" hint="Adds a WhatsApp button to the site" error={errors.whatsapp} value={v.whatsapp} onChange={(e) => set('whatsapp', e.target.value)} />
          <Field label="Email" type="email" error={errors.supportEmail} value={v.supportEmail} onChange={(e) => set('supportEmail', e.target.value)} />
        </div>
      </section>
      <section className="card stack">
        <h2>Taking payment</h2>
        <Check label="Accept cash" hint="Agents collect it at pickup" checked={v.payments.cash} onChange={(e) => set('payments.cash', e.target.checked)} />
        <div className="split">
          <Field label="Your UPI ID" placeholder="name@bank" autoCapitalize="none" autoComplete="off" hint="Turns on UPI and prepaid packs. Customers see it only when they pay." error={errors['payments.upiId']} value={v.payments.upiId} onChange={(e) => set('payments.upiId', e.target.value)} />
          <Field label="Name on that account" maxLength={50} error={errors['payments.upiName']} value={v.payments.upiName} onChange={(e) => set('payments.upiName', e.target.value)} />
        </div>
        <h3>Prepaid packs</h3>
        <div className="cols">{[['smallDrops', 'Small pack, drops'], ['smallPrice', 'Small pack, price'], ['largeDrops', 'Large pack, drops'], ['largePrice', 'Large pack, price'], ['maxKm', 'Longest trip a drop covers, km']].map(([k, l]) => number(`prepaid.${k}`, l))}</div>
        <h3>Loss and damage</h3>
        <div className="cols">{number('coverMax', 'Most you cover per parcel')}</div>
      </section>
      <section className="card stack">
        <h2>Agents</h2>
        <Check label="Agents can choose single jobs" hint="Turn off if the office should give out all work as routes" checked={v.agentsClaim} onChange={(e) => set('agentsClaim', e.target.checked)} />
        <div className="cols">{[['route', 'Pay for a route'], ['includedDrops', 'Drops included in that'], ['extraDrop', 'Pay for each extra drop'], ['single', 'Pay for a single job']].map(([k, l]) => number(`pay.${k}`, l))}</div>
      </section>
      <section className="card stack">
        <h2>Email alerts</h2>
        <p className="muted">Everything also appears in the app. Brevo's free plan sends 300 emails a day, customers' emails included.</p>
        <Check label="Tell admins what needs attention" hint="Claims, payments, prescriptions, problems, failed drops and support messages" checked={v.mail.admins} onChange={(e) => set('mail.admins', e.target.checked)} />
        <Check label="Tell admins about every new booking" checked={v.mail.newBookings} onChange={(e) => set('mail.newBookings', e.target.checked)} />
        <Check label="Tell agents about their own work" hint="New routes, assigned or cancelled parcels, and pay" checked={v.mail.agents} onChange={(e) => set('mail.agents', e.target.checked)} />
        <Check label="Tell all agents about each open job" hint="One email per agent for every booking, so it uses up the limit fast" checked={v.mail.agentJobs} onChange={(e) => set('mail.agentJobs', e.target.checked)} />
      </section>
      <section className="card stack">
        <h2>Maps</h2>
        <Check label="Use Google Maps lookups (Google charges you)" hint="Off: free OpenStreetMap suggestions, and prices from pincodes. Directions for agents are always free." checked={v.useGoogle} onChange={(e) => set('useGoogle', e.target.checked)} />
      </section>
      <section className="card stack">
        <h2>Prices, in rupees</h2>
        <p className="muted">Parcels already booked keep their price.</p>
        <div className="cols">{PRICES.map(([k, l]) => number(`rates.${k}`, l))}</div>
        <h3>Extra for weight</h3>
        <div className="cols">{WEIGHT.map(([k, l]) => number(`rates.weight.${k}`, l))}</div>
        <h3>Extra for packing</h3>
        <div className="cols">{PACKING.map(([k, l]) => number(`rates.packaging.${k}`, l))}</div>
      </section>
      <div className="save-bar"><Button type="submit" busy={busy}>Save changes</Button></div>
    </form>
  );
}

export default function Settings() {
  const { data, error, loading, reload } = useData('/admin/settings');
  const { reload: reloadSite } = useSite();
  return (
    <Page title="Prices and rules">
      {error && !data && <LoadError error={error} retry={reload} />}
      {loading ? <Skeleton /> : data && (GROUPS.every((k) => data[k]) ? <Form start={data} onSaved={reloadSite} /> : <Notice kind="warn">This page needs the newest server. Restart it, then reload this page.</Notice>)}
    </Page>
  );
}
