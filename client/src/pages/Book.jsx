import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { X } from 'lucide-react';
import { api } from '../lib/api';
import { savedKey, useAuth } from '../lib/auth';
import { day, money, today } from '../lib/format';
import { useData } from '../lib/useData';
import { Button, Check, Field, FromTo, LoadError, Notice, Page, Skeleton } from '../ui/bits';
import ConfirmEmail from '../ui/ConfirmEmail';
import Scene3D from '../ui/Scene3D';
import AddressInput from '../ui/AddressInput';

const STEPS = ['Addresses', 'The parcel', 'Check and book'];
const TIMES = { anytime: 'Any time', morning: 'Morning, 9 to 12', afternoon: 'Afternoon, 12 to 5', evening: 'Evening, 5 to 8' };
const TYPES = { document: 'Documents', electronics: 'Electronics', clothing: 'Clothing', food: 'Food', gifts: 'Gifts', other: 'Something else' };
const PHONE = /^\+?[\d\s()-]{10,15}$/;

const blank = {
  senderName: '', contactNumber: '', pickupAddress: '', additionalInfoPickup: '', pickupUnit: '',
  recipientName: '', recipientContact: '', deliveryAddress: '', additionalInfoDelivery: '', deliveryUnit: '',
  sameBuildingDelivery: false, description: '', packageType: 'document', packageWeight: '0-1', deliveryDate: '',
  deliveryTime: 'anytime', urgency: 'standard', fragile: false, requiresSignature: false, requiresPackaging: false,
  packagingType: 'small', specialInstructions: '',
};
const FIRST_STEP = ['senderName', 'contactNumber', 'pickupAddress', 'pickupUnit', 'recipientName', 'recipientContact', 'deliveryAddress', 'deliveryUnit', 'sameBuildingDelivery'];
const PRICED = ['pickupAddress', 'deliveryAddress', 'packageWeight', 'urgency', 'fragile', 'requiresSignature', 'requiresPackaging', 'packagingType', 'sameBuildingDelivery'];

// Same shape the server expects. One building means one address.
const toOrder = (f) => ({
  ...f,
  ...(f.sameBuildingDelivery && { deliveryAddress: f.pickupAddress }),
});

function check(f, step) {
  const e = {};
  const need = (key, message, ok = (v) => v.trim()) => { if (!ok(f[key])) e[key] = message; };
  if (step === 0) {
    need('senderName', "Enter the sender's name");
    need('contactNumber', 'Enter a valid phone number', (v) => PHONE.test(v.trim()));
    need('pickupAddress', 'Enter the full pickup address', (v) => v.trim().length >= 10);
    need('recipientName', "Enter the recipient's name");
    need('recipientContact', 'Enter a valid phone number', (v) => PHONE.test(v.trim()));
    if (f.sameBuildingDelivery) {
      need('pickupUnit', 'Enter the pickup unit');
      need('deliveryUnit', 'Enter a different unit from the pickup one', (v) => v.trim() && v.trim() !== f.pickupUnit.trim());
    } else {
      need('deliveryAddress', 'Enter the full delivery address', (v) => v.trim().length >= 10);
    }
  } else {
    need('description', 'Say what you are sending');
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
          <button type="button" title={a.address} onClick={() => onUse(a)}>{a.label}</button>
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
  const o = toOrder(form);
  const join = (...parts) => parts.filter(Boolean).join(', ');
  return (
    <aside className="box">
      <Scene3D
        kind="parcel"
        label="Your parcel in 3D, with the address label filled in from the form. Drag to turn it."
        value={{
          sender: o.senderName, from: join(o.pickupUnit, o.pickupAddress), recipient: o.recipientName, to: join(o.deliveryUnit, o.deliveryAddress),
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
      <div className="bill-total"><dt>Total, paid in cash at pickup</dt><dd>{money(b.total)}</dd></div>
    </dl>
  );
};

export default function Book() {
  const { data: rates, error, reload } = useData('/delivery/rates');
  if (error && !rates) return <Page title="Send a parcel"><LoadError error={error} retry={reload} /></Page>;
  if (!rates) return <Page title="Send a parcel"><Skeleton rows={2} /></Page>;
  return <BookingForm rates={rates} />;
}

function BookingForm({ rates }) {
  const { user } = useAuth();
  const { state } = useLocation();
  const [form, setForm] = useState(() => {
    const again = Object.fromEntries(Object.entries(state?.repeat || {}).filter(([k, v]) => k in blank && v != null));
    return { ...blank, senderName: user.name, ...again, deliveryDate: '' };
  });
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState({});
  const [problem, setProblem] = useState(null);
  const [quote, setQuote] = useState(null);
  const [quoting, setQuoting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [booked, setBooked] = useState(null);
  const [requestId] = useState(() => crypto.randomUUID());
  const top = useRef(null);
  const [saved, setSaved] = useState(() => {
    try { return JSON.parse(localStorage.getItem(savedKey(user.id))) || []; } catch { return []; }
  });
  const store = (list) => {
    setSaved(list);
    try { localStorage.setItem(savedKey(user.id), JSON.stringify(list)); } catch { /* storage is full or blocked */ }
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

  const go = (n) => {
    setStep(n);
    setProblem(null);
    top.current?.scrollIntoView({ block: 'start' });
  };
  const showErrors = (e) => {
    setErrors(e);
    requestAnimationFrame(() => document.querySelector('.has-error input, .has-error select')?.focus());
  };

  const submit = async (event) => {
    event.preventDefault();
    if (step < 2) {
      const e = check(form, step);
      return Object.keys(e).length ? showErrors(e) : go(step + 1);
    }
    setBusy(true);
    setProblem(null);
    try {
      const r = await api.post('/delivery/create', { ...toOrder(form), expectedTotal: quote.breakdown.total, requestId });
      setBooked(r.trackingId);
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
      <Page title="Your parcel is booked" intro="An agent will claim it and come to your door.">
        <div className="booked">
          <Box form={form} step={2} quote={quote} booked={booked} />
          <div className="stack">
            <p>Your tracking ID is</p>
            <p className="big-id">{booked}</p>
            <p>Keep {money(quote.breakdown.total)} in cash ready for the agent at pickup.</p>
            <div className="row">
              <Link className="btn btn-primary" to={`/track/${booked}`}>Track it</Link>
              <Link className="btn btn-quiet" to="/cart">See my deliveries</Link>
            </div>
          </div>
        </div>
      </Page>
    );
  }

  const end = (type) => {
    const pickup = type === 'pickup';
    const [address, info] = pickup
      ? ['pickupAddress', 'additionalInfoPickup']
      : ['deliveryAddress', 'additionalInfoDelivery'];
    return (
      <>
        <SavedAddresses
          items={saved}
          onUse={(a) => set({ [address]: a.address, [info]: a.additionalInfo || '' })}
          onRemove={(a) => store(saved.filter((s) => s !== a))}
        />
        <AddressInput label={pickup ? 'Pickup address' : 'Delivery address'} name={address} value={form[address]} error={errors[address]} onChange={(v) => set({ [address]: v })} />
        <Field label="Flat, floor or landmark (optional)" maxLength={200} {...input(info)} />
        {form[address].trim().length >= 10 && !saved.some((s) => s.address === form[address]) && (
          <SaveAddress onSave={(label) => store([...saved.filter((s) => s.label !== label), { label, address: form[address], additionalInfo: form[info] }])} />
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
                  </div>
                </fieldset>
                <fieldset>
                  <legend>When</legend>
                  <div className="split">
                    <Field label="Date" type="date" min={today()} {...input('deliveryDate')} />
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
              </>
            )}

            {step === 2 && (
              <FromTo
                from={form.senderName} fromNote={[form.pickupUnit, form.pickupAddress, form.additionalInfoPickup, form.contactNumber].filter(Boolean).join(', ')}
                to={form.recipientName} toNote={[toOrder(form).deliveryUnit, toOrder(form).deliveryAddress, form.additionalInfoDelivery, form.recipientContact].filter(Boolean).join(', ')}
              />
            )}
            {step === 2 && <p>{form.description}, to arrive by {day(form.deliveryDate)}.</p>}
            {step === 2 && (quote ? <Breakdown quote={quote} weight={rates.weight.find((w) => w.id === form.packageWeight).label} /> : !problem && <div className="skeleton" />)}
            {problem && <Notice>{problem}</Notice>}
          </div>

          <div className="row row-between">
            {step > 0 ? <Button kind="quiet" onClick={() => go(step - 1)}>Back</Button> : <span />}
            {step < 2 ? (
              <Button type="submit">Continue</Button>
            ) : (
              <Button type="submit" busy={busy} disabled={busy || quoting || !quote || !user.emailVerified}>{quote ? `Book for ${money(quote.breakdown.total)}` : 'Book'}</Button>
            )}
          </div>
        </form>
        <Box form={form} step={step} quote={quote} quoting={quoting} />
      </div>
    </Page>
  );
}
