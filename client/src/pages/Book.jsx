// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useSite } from '../lib/site';
import { day, money, today } from '../lib/format';
import { useData } from '../lib/useData';
import { Button, Check, Field, FromTo, LoadError, Notice, Page, Skeleton } from '../ui/bits';
import ConfirmEmail from '../ui/ConfirmEmail';
import Scene3D from '../ui/Scene3D';
import AddressInput from '../ui/AddressInput';
import Pincode from '../ui/Pincode';
import PayUpi from '../ui/PayUpi';
import { TakePhoto } from '../ui/Photo';
import { HandoverCode, ShareTracking } from '../ui/Share';

const STEPS = ['Addresses', 'The parcel', 'Check and book'];
const TIMES = { anytime: 'Any time', morning: 'Morning, 9 to 12', afternoon: 'Afternoon, 12 to 5', evening: 'Evening, 5 to 8' };
const TYPES = { document: 'Documents', electronics: 'Electronics', clothing: 'Clothing', food: 'Food', gifts: 'Gifts', medicine: 'Medicine', other: 'General parcel' };
const PHONE = /^\+?[\d\s()-]{10,15}$/;

const blank = {
  senderName: '', contactNumber: '', pickupPincode: '', pickupLine: '', additionalInfoPickup: '', pickupUnit: '',
  recipientName: '', recipientContact: '', deliveryPincode: '', deliveryLine: '', additionalInfoDelivery: '', deliveryUnit: '',
  sameBuildingDelivery: false, description: '', packageType: 'other', packageWeight: '0-1', deliveryDate: '',
  deliveryTime: 'anytime', urgency: 'standard', fragile: false, requiresSignature: false, requiresPackaging: false,
  packagingType: 'small', specialInstructions: '', medicine: 'none', declaredValue: '',
};
const FIRST_STEP = ['senderName', 'contactNumber', 'pickupPincode', 'pickupLine', 'pickupUnit', 'recipientName', 'recipientContact', 'deliveryPincode', 'deliveryLine', 'deliveryUnit', 'sameBuildingDelivery'];
const PRICED = ['pickupPincode', 'pickupLine', 'deliveryPincode', 'deliveryLine', 'packageWeight', 'urgency', 'fragile', 'requiresSignature', 'requiresPackaging', 'packagingType', 'sameBuildingDelivery'];

// Same shape the server expects. One building means one address.
const toOrder = (f) => ({
  ...f,
  medicine: f.packageType === 'medicine' ? f.medicine : 'none',
  declaredValue: Math.round(Number(f.declaredValue)) || 0,
  ...(f.sameBuildingDelivery && { deliveryPincode: f.pickupPincode, deliveryLine: f.pickupLine }),
});

function check(f, step, areaOf) {
  const e = {};
  const need = (key, message, ok = (v) => v.trim()) => { if (!ok(f[key])) e[key] = message; };
  if (step === 0) {
    need('senderName', "Enter the sender's name");
    need('contactNumber', 'Enter a valid phone number', (v) => PHONE.test(v.trim()));
    const live = (v) => areaOf(v)?.status === 'live';
    need('pickupPincode', 'Choose an area we collect from', live);
    need('pickupLine', 'Enter the house and street', (v) => v.trim().length >= 5);
    need('recipientName', "Enter the recipient's name");
    need('recipientContact', 'Enter a valid phone number', (v) => PHONE.test(v.trim()));
    if (f.sameBuildingDelivery) {
      need('pickupUnit', 'Enter the pickup unit');
      need('deliveryUnit', 'Enter a different unit from the pickup one', (v) => v.trim() && v.trim() !== f.pickupUnit.trim());
    } else {
      need('deliveryPincode', 'Choose an area we deliver to', live);
      need('deliveryLine', 'Enter the house and street', (v) => v.trim().length >= 5);
    }
  } else {
    need('description', 'Say what you are sending');
    if (f.packageType === 'medicine' && f.medicine === 'none') e.medicine = 'Say which kind it is';
    need('deliveryDate', 'Choose today or a later date', (v) => v && v >= today());
  }
  return e;
}

function SavedAddresses({ items, onUse, onRemove }) {
  if (!items.length) return null;
  return (
    <div className="saved" role="group" aria-label="Saved addresses">
      {items.map((a) => (
        <span key={a.label} className="saved-item">
          <button type="button" title={`${a.line}, ${a.pincode}`} onClick={() => onUse(a)}>{a.label}</button>
          <button type="button" aria-label={`Remove ${a.label}`} onClick={() => onRemove(a)}><X size={14} /></button>
        </span>
      ))}
    </div>
  );
}

function SaveAddress({ onSave }) {
  const [label, setLabel] = useState(null);
  if (label === null) return <button type="button" className="link-btn" onClick={() => setLabel('')}>Save this address</button>;
  const save = () => { if (label.trim()) onSave(label.trim()); setLabel(null); };
  return (
    <div className="inline-form">
      <Field label="Name it" placeholder="Home, Office" value={label} maxLength={30} autoFocus onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } }} />
      <Button kind="quiet" onClick={save}>Save</Button>
    </div>
  );
}

// The box takes its size, stickers and address label from the form.
function Box({ form, step, quote, quoting, booked }) {
  const { areaOf } = useSite();
  const o = toOrder(form);
  o.pickupArea = areaOf(o.pickupPincode)?.name.split(',')[0];
  o.deliveryArea = areaOf(o.deliveryPincode)?.name.split(',')[0];
  const join = (...parts) => parts.filter(Boolean).join(', ');
  return (
    <aside className="box">
      <Scene3D
        kind="parcel"
        label="Your parcel in 3D, with the address label filled in from the form. Drag to turn it."
        value={{
          sender: o.senderName, from: join(o.pickupUnit, o.pickupLine, o.pickupArea, o.pickupPincode), recipient: o.recipientName, to: join(o.deliveryUnit, o.deliveryLine, o.deliveryArea, o.deliveryPincode),
          contents: o.description, weight: o.packageWeight, fragile: o.fragile, express: o.urgency === 'express',
          open: booked || step === 2 ? 0 : step === 1 ? 0.8 : 1, booked: !!booked,
        }}
      />
      {!booked && (
        <p className="box-price" aria-live="polite">
          {quote ? <strong className={quoting ? 'is-stale' : ''}>{money(quote.breakdown.total)}</strong> : quoting ? 'Working out the price' : 'The price appears once both addresses are in.'}
        </p>
      )}
    </aside>
  );
}

const Breakdown = ({ quote, weight }) => {
  const b = quote.breakdown;
  const rows = [
    ['Starting price', b.baseCharge],
    [`Distance, ${quote.distanceKm} km`, b.distanceCharge],
    [`Weight, ${weight.toLowerCase()}`, b.weightCharge],
    ['Same building', -b.sameBuildingDiscount],
    ['Express', b.urgencyCharge],
    ['Packing', b.packagingCharge],
    ['Fragile handling', b.fragileCharge],
    ['Signature on delivery', b.signatureCharge],
  ].filter(([, n]) => n);
  return (
    <dl className="bill">
      {rows.map(([label, n]) => <div key={label}><dt>{label}</dt><dd>{money(n)}</dd></div>)}
      <div className="bill-total"><dt>Total</dt><dd>{money(b.total)}</dd></div>
    </dl>
  );
};

export default function Book() {
  const { data: rates, error, reload } = useData('/delivery/rates');
  const { site } = useSite();
  if (error && !rates) return <Page title="Send a parcel"><LoadError error={error} retry={reload} /></Page>;
  if (site && !site.bookingsOpen) return <Page title="Send a parcel"><Notice kind="warn">{site.closedMessage}</Notice></Page>;
  if (!rates || !site) return <Page title="Send a parcel"><Skeleton rows={2} /></Page>;
  return <BookingForm rates={rates} />;
}

function BookingForm({ rates }) {
  const { user, setUser } = useAuth();
  const { site, areaOf } = useSite();
  const { state } = useLocation();
  const [form, setForm] = useState(() => {
    const again = Object.fromEntries(Object.entries(state?.repeat || {}).filter(([k, v]) => k in blank && v != null));
    return { ...blank, senderName: user.name, contactNumber: user.phone || '', ...again, deliveryDate: '' };
  });
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState({});
  const [problem, setProblem] = useState(null);
  const [quote, setQuote] = useState(null);
  const [quoting, setQuoting] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [booked, setBooked] = useState(null);
  const [method, setMethod] = useState(null);
  const [paid, setPaid] = useState(false);
  const [paying, setPaying] = useState(false);
  const [requestId] = useState(() => crypto.randomUUID());
  const top = useRef(null);
  const { data: account } = useData('/user/addresses');
  const [changed, setChanged] = useState(null);
  const saved = changed ?? account ?? [];
  const store = async (list) => {
    setChanged(list);
    try { await api.patch('/user/addresses', { addresses: list }); } catch (err) { setChanged(saved); setProblem(err.message); }
  };

  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch))));
  };
  const input = (name) => ({ name, value: form[name], error: errors[name], onChange: (e) => set({ [name]: e.target.value }) });
  const tick = (name) => ({ name, checked: form[name], onChange: (e) => set({ [name]: e.target.checked }) });

  // Ask for a price once the addresses are done, and again whenever something that affects it changes
  const pricedKey = useMemo(() => JSON.stringify(Object.fromEntries(PRICED.map((k) => [k, toOrder(form)[k]]))), [form]);
  useEffect(() => {
    if (step === 0) return undefined;
    let stale = false;
    setQuoting(true);
    const timer = setTimeout(async () => {
      try {
        const q = await api.post('/delivery/quote', JSON.parse(pricedKey));
        if (!stale) { setQuote(q); setProblem(null); }
      } catch (err) {
        if (!stale) { setQuote(null); setProblem(err.message); }
      } finally {
        if (!stale) setQuoting(false);
      }
    }, 350);
    return () => { stale = true; clearTimeout(timer); };
  }, [pricedKey, step === 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const lastDay = new Date(Date.now() + site.bookingDaysAhead * 864e5).toLocaleDateString('en-CA');
  const go = (n) => {
    setStep(n);
    setProblem(null);
    top.current?.scrollIntoView({ block: 'start' });
  };
  const showErrors = (e) => {
    setErrors(e);
    requestAnimationFrame(() => document.querySelector('.has-error input, .has-error select')?.focus());
  };

  // Prepaid first, because it costs nothing more. Otherwise the first way that is open.
  const pay = quote?.pay;
  const ways = pay ? [
    ['prepaid', 'Prepaid drop', pay.prepaid || `${pay.balance} left`, pay.balance > 0 || method === 'prepaid', !pay.prepaid],
    ['upi', 'UPI', 'Pay from any UPI app after booking', pay.upi, true],
    ['cash', 'Cash', 'Give it to the agent at pickup', pay.cash, true],
  ].filter(([, , , shown]) => shown) : [];
  const usable = ways.filter(([, , , , ok]) => ok).map(([k]) => k);
  const chosen = usable.includes(method) ? method : usable[0];

  const submit = async (event) => {
    event.preventDefault();
    if (step < 2) {
      const e = check(form, step, areaOf);
      if (step === 1 && !agreed) e.agreed = 'Confirm this to continue';
      return Object.keys(e).length ? showErrors(e) : go(step + 1);
    }
    setBusy(true);
    setProblem(null);
    try {
      const r = await api.post('/delivery/create', { ...toOrder(form), paymentMethod: chosen, expectedTotal: quote.breakdown.total, requestId });
      setBooked(r);
      if (!user.phone) setUser({ ...user, phone: form.contactNumber });
      window.scrollTo({ top: 0 });
    } catch (err) {
      if (err.data?.breakdown) setQuote(err.data);
      const keys = Object.keys(err.fields);
      if (keys.length) { setStep(keys.some((k) => FIRST_STEP.includes(k)) ? 0 : 1); showErrors(err.fields); }
      setProblem(err.message);
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  if (booked) {
    return (
      <Page title="Your parcel is booked" intro="An agent will come to your door to collect it.">
        <div className="booked">
          <Box form={form} step={2} quote={quote} booked />
          <div className="stack">
            <p>Your tracking ID is</p>
            <p className="big-id">{booked.trackingId}</p>
            {booked.needsPrescription && <TakePhoto deliveryId={booked.deliveryId} kind="prescription" camera={false} label="Add the prescription" hint="We check it before an agent collects. Only the office sees it." />}
            {booked.paymentMethod === 'upi' && (paid ? <Notice kind="good">Thanks. We're checking your payment.</Notice> : paying
              ? <PayUpi load={() => api.get(`/payments/delivery/${booked.deliveryId}`)} save={(p, ref) => api.post(`/payments/delivery/${booked.deliveryId}/reference`, { ref })} onDone={() => setPaid(true)} />
              : <Notice kind="warn" action={<Button onClick={() => setPaying(true)}>Pay {money(booked.price)}</Button>}>Pay by UPI before the agent comes.</Notice>)}
            {booked.paymentMethod === 'cash' && <p>Keep {money(booked.price)} in cash ready for the agent at pickup.</p>}
            {booked.paymentMethod === 'prepaid' && <p>Paid with one of your prepaid drops.</p>}
            <HandoverCode d={{ ...form, _id: booked.deliveryId, status: 'pending' }} />
            <div className="acts">
              <ShareTracking kind="primary" d={{ ...form, trackingId: booked.trackingId }} />
              <Link className="btn btn-quiet" to="/cart">See my deliveries</Link>
            </div>
          </div>
        </div>
      </Page>
    );
  }

  const end = (type) => {
    const pickup = type === 'pickup';
    const [code, line, info] = pickup
      ? ['pickupPincode', 'pickupLine', 'additionalInfoPickup']
      : ['deliveryPincode', 'deliveryLine', 'additionalInfoDelivery'];
    const now = { pincode: form[code], line: form[line].trim(), note: form[info].trim() };
    const known = saved.some((s) => s.line === now.line && s.pincode === now.pincode);
    return (
      <>
        <SavedAddresses
          items={saved}
          onUse={(a) => set({ [code]: a.pincode, [line]: a.line, [info]: a.note || '' })}
          onRemove={(a) => store(saved.filter((s) => s !== a))}
        />
        <Pincode name={code} value={form[code]} error={errors[code]} onChange={(v) => set({ [code]: v })} />
        <AddressInput label="House and street" name={line} area={areaOf(form[code])?.name} value={form[line]} error={errors[line]} onChange={(v) => set({ [line]: v })} />
        <Field label="Floor or landmark (optional)" maxLength={200} {...input(info)} />
        {areaOf(now.pincode)?.status === 'live' && now.line.length >= 5 && !known && (
          <SaveAddress onSave={(label) => store([...saved.filter((s) => s.label !== label), { label, ...now }])} />
        )}
      </>
    );
  };

  return (
    <Page title="Send a parcel">
      <ConfirmEmail />
      <div className="book" ref={top}>
        <form className="book-form" onSubmit={submit} noValidate>
          <ol className="steps">
            {STEPS.map((s, i) => (
              <li key={s} className={i < step ? 'is-done' : ''} aria-current={i === step ? 'step' : undefined}>
                <button type="button" disabled={i >= step} onClick={() => go(i)}>{s}</button>
              </li>
            ))}
          </ol>

          <div key={step} className="step stack">
            {step === 0 && (
              <>
                <fieldset>
                  <legend>Pick up from</legend>
                  <div className="split">
                    <Field label="Sender's name" autoComplete="name" maxLength={80} {...input('senderName')} />
                    <Field label="Phone" type="tel" autoComplete="tel" maxLength={15} {...input('contactNumber')} />
                  </div>
                  {end('pickup')}
                </fieldset>
                <Check label="Both addresses are in one building" extra={`-${money(rates.sameBuildingDiscount)}`} {...tick('sameBuildingDelivery')} />
                <fieldset>
                  <legend>Deliver to</legend>
                  <div className="split">
                    <Field label="Recipient's name" autoComplete="off" maxLength={80} {...input('recipientName')} />
                    <Field label="Phone" type="tel" autoComplete="off" maxLength={15} {...input('recipientContact')} />
                  </div>
                  {form.sameBuildingDelivery ? (
                    <div className="split">
                      <Field label="Pickup unit" placeholder="A-301" maxLength={40} {...input('pickupUnit')} />
                      <Field label="Delivery unit" placeholder="B-405" maxLength={40} {...input('deliveryUnit')} />
                    </div>
                  ) : end('delivery')}
                </fieldset>
              </>
            )}

            {step === 1 && (
              <>
                <fieldset>
                  <legend>What you are sending</legend>
                  <Field label="Contents" placeholder="Two books and a card" maxLength={200} {...input('description')} />
                  <div className="split">
                    <Field label="Type" as="select" {...input('packageType')}>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Field>
                    <Field label="Weight" as="select" {...input('packageWeight')}>
                      {rates.weight.map((w) => <option key={w.id} value={w.id}>{w.label}{w.charge ? ` (+${money(w.charge)})` : ''}</option>)}
                    </Field>
                    <Field label="Value of the contents, in rupees" type="number" inputMode="numeric" min="0" step="1" placeholder="0" hint={`Covers loss or damage, up to ${money(site.coverMax)}. Leave empty for no cover.`} {...input('declaredValue')} />
                    {form.packageType === 'medicine' && (
                      <Field label="Kind of medicine" as="select" {...input('medicine')}>
                        <option value="none">Choose one</option><option value="otc">No prescription needed (over the counter)</option><option value="rx">Prescription medicine</option>
                      </Field>
                    )}
                  </div>
                  {form.packageType === 'medicine' && <Notice kind="warn">Sealed, in date and in the original pack. {form.medicine === 'rx' && "You'll add a photo of the prescription after booking. "}We can't carry controlled medicines or ones that must stay cold.</Notice>}
                </fieldset>
                <fieldset>
                  <legend>When</legend>
                  <div className="split">
                    <Field label="Date" type="date" min={today()} max={lastDay} {...input('deliveryDate')} />
                    <Field label="Time" as="select" {...input('deliveryTime')}>{Object.entries(TIMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Field>
                  </div>
                  <Check label="Express" hint="Agents see it before standard parcels" extra={`+${rates.expressPercent}%`} checked={form.urgency === 'express'} onChange={(e) => set({ urgency: e.target.checked ? 'express' : 'standard' })} />
                </fieldset>
                <fieldset>
                  <legend>Extra care</legend>
                  <Check label="Fragile" hint="Handled and carried with extra care" extra={`+${money(rates.fragile)}`} {...tick('fragile')} />
                  <Check label="Signature on delivery" hint="The recipient signs for it" extra={`+${money(rates.signature)}`} {...tick('requiresSignature')} />
                  <Check label="Pack it for me" hint="The agent brings packaging" extra={`+${money(rates.packaging.find((p) => p.id === form.packagingType).charge)}`} {...tick('requiresPackaging')} />
                  {form.requiresPackaging && (
                    <Field label="Packaging size" as="select" {...input('packagingType')}>
                      {rates.packaging.map((p) => <option key={p.id} value={p.id}>{p.label} (+{money(p.charge)})</option>)}
                    </Field>
                  )}
                  <Field label="Instructions for the agent (optional)" as="textarea" rows="3" maxLength={500} {...input('specialInstructions')} />
                </fieldset>
                <div className={errors.agreed ? 'has-error' : ''}>
                  <Check label="Nothing here is banned" hint="No cash, jewellery, alcohol, tobacco, drugs, blades, animals, or anything flammable" checked={agreed} onChange={(e) => { setAgreed(e.target.checked); set({ agreed: undefined }); }} />
                  {errors.agreed && <p className="field-error">{errors.agreed}</p>}
                  <p className="after-check"><a href="/items" target="_blank" rel="noopener">See everything you can and can't send</a></p>
                </div>
              </>
            )}

            {step === 2 && (
              <FromTo
                from={form.senderName} fromNote={[form.pickupUnit, form.pickupLine, areaOf(form.pickupPincode)?.name.split(',')[0], form.pickupPincode, form.additionalInfoPickup, form.contactNumber].filter(Boolean).join(', ')}
                to={form.recipientName} toNote={[toOrder(form).deliveryUnit, toOrder(form).deliveryLine, areaOf(toOrder(form).deliveryPincode)?.name.split(',')[0], toOrder(form).deliveryPincode, form.additionalInfoDelivery, form.recipientContact].filter(Boolean).join(', ')}
              />
            )}
            {step === 2 && <p>{form.description}, to arrive by {day(form.deliveryDate)}.</p>}
            {step === 2 && (quote ? <Breakdown quote={quote} weight={rates.weight.find((w) => w.id === form.packageWeight).label} /> : !problem && <div className="skeleton" />)}
            {step === 2 && ways.length > 0 && (
              <fieldset className="ways">
                <legend>How will you pay?</legend>
                {ways.map(([key, name, note, , ok]) => (
                  <label key={key} className={ok ? '' : 'is-off'}><input type="radio" name="method" checked={chosen === key} disabled={!ok} onChange={() => setMethod(key)} /><span><strong>{name}</strong><small>{note}</small></span></label>
                ))}
              </fieldset>
            )}
            {step === 2 && quote && !usable.length && <Notice>No way to pay is open right now. Contact support.</Notice>}
            {problem && <Notice>{problem}</Notice>}
          </div>

          <div className="row row-between book-bar">
            {step > 0 ? <Button kind="quiet" onClick={() => go(step - 1)}>Back</Button> : <span />}
            {step === 1 && quote && <strong className={`bar-price ${quoting ? 'is-stale' : ''}`}>{money(quote.breakdown.total)}</strong>}
            {step < 2 ? (
              <Button type="submit">Continue</Button>
            ) : (
              <Button type="submit" busy={busy} disabled={busy || quoting || !quote || !chosen || !user.emailVerified}>{quote ? `Book for ${money(quote.breakdown.total)}` : 'Book'}</Button>
            )}
          </div>
        </form>
        <Box form={form} step={step} quote={quote} quoting={quoting} />
      </div>
    </Page>
  );
}
