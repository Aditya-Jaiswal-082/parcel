// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { homeFor, useAuth } from '../lib/auth';
import { useSite } from '../lib/site';
import { useData } from '../lib/useData';
import { OWNER } from '../lib/seo';
import { money } from '../lib/format';
import { MessageCircle } from 'lucide-react';
import { whatsapp } from '../ui/Share';
import { Button, Field, Notice } from '../ui/bits';
import { Logo } from '../ui/Nav';
import Pincode from '../ui/Pincode';
import Scene3D from '../ui/Scene3D';

function TrackForm() {
  const [id, setId] = useState('');
  const navigate = useNavigate();
  return (
    <form className="hero-track" onSubmit={(e) => { e.preventDefault(); if (id.trim()) navigate(`/track/${encodeURIComponent(id.trim())}`); }}>
      <Field label="Have a tracking ID?" placeholder="TRK-" value={id} maxLength={40} required autoComplete="off" onChange={(e) => setId(e.target.value)} />
      <Button type="submit" kind="quiet">Track</Button>
    </form>
  );
}

const STORY = [
  ['Book it at home', 'Enter two addresses and what is in the box. You see the price before you agree to anything.'],
  ['An agent comes to your door', 'They collect the parcel and you pay them in cash. No need to find a counter or join a queue.'],
  ['Follow it across town', 'Your tracking page changes at each stage: collected, on the way, delivered.'],
  ['Handed over in person', 'It goes to the person you named. They read out a 4-digit code, so it only goes to the right hands.'],
];

function Prices({ send }) {
  const { data: rates, error, reload } = useData('/delivery/rates');
  const { site, areaOf } = useSite();
  const [trip, setTrip] = useState({ from: '390007', to: '390019', packageWeight: '0-1', express: false });
  const [guide, setGuide] = useState(null);
  const ready = areaOf(trip.from)?.status === 'live' && areaOf(trip.to)?.status === 'live';

  // The server does the sum, so what is shown here matches what is charged
  useEffect(() => {
    if (!ready) { setGuide(null); return undefined; }
    let stale = false;
    const timer = setTimeout(() => {
      api.post('/delivery/estimate', trip).then((r) => !stale && setGuide(r), () => !stale && setGuide(null));
    }, 90);
    return () => { stale = true; clearTimeout(timer); };
  }, [trip, ready]);
  // Opens WhatsApp with the details already typed, ready for the customer to finish
  const order = () => {
    const place = (code) => `${code} ${areaOf(code)?.name.split(',')[0] || ''}`;
    const weight = rates?.weight.find((w) => w.id === trip.packageWeight)?.label || trip.packageWeight;
    return `Hello Parcel Swift, I want to send a parcel.\n\nFrom: ${place(trip.from)}\nTo: ${place(trip.to)}\nWeight: ${weight}\nSpeed: ${trip.express ? 'Express' : 'Standard'}\nPrice shown: ${money(guide.total)}\n\nPickup address: \nDelivery address: \nWhat it is: \nRecipient's name and phone: `;
  };
  const set = (key) => (v) => setTrip((t) => ({ ...t, [key]: v }));

  return (
    <section className="prices wrap" id="prices">
      <h2>Do we go there, and for how much?</h2>
      {error && !rates && <Notice action={<Button kind="quiet" onClick={reload}>Try again</Button>}>Prices didn't load.</Notice>}
      <div className="sum">
        <div className="sum-inputs">
          <Pincode label="From" value={trip.from} onChange={set('from')} />
          <Pincode label="To" value={trip.to} onChange={set('to')} />
          <div className="split">
            <Field label="Weight" as="select" value={trip.packageWeight} onChange={(e) => set('packageWeight')(e.target.value)}>
              {(rates?.weight || [{ id: '0-1', label: 'Up to 1 kg' }]).map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}
            </Field>
            <Field label="Speed" as="select" value={trip.express ? 'express' : 'standard'} onChange={(e) => set('express')(e.target.value === 'express')}>
              <option value="standard">Standard</option>
              <option value="express">Express, collected first</option>
            </Field>
          </div>
        </div>
        <div className="sum-total" aria-live="polite">
          <strong key={guide?.total}>{guide ? money(guide.total) : ''}</strong>
          <span>{guide ? `about ${guide.km} km, paid at pickup or online` : 'Choose two areas we serve to see the price'}</span>
          {guide && (
            <div className="row">
              <Link className="btn btn-primary" to={send}>Send a parcel</Link>
              {site?.whatsapp && <a className="btn btn-quiet" href={whatsapp(site.whatsapp, order())} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} /> Book on WhatsApp</a>}
            </div>
          )}
        </div>
      </div>
      {rates && (
        <table className="rates">
          <caption>Price list</caption>
          <tbody>
            <tr><th scope="row">Every delivery</th><td>{money(rates.base)}</td></tr>
            <tr><th scope="row">Each kilometre</th><td>{money(rates.perKm)}</td></tr>
            {rates.weight.filter((w) => w.charge).map((w) => <tr key={w.id}><th scope="row">Weight, {w.label.toLowerCase()}</th><td>{money(w.charge)}</td></tr>)}
            <tr><th scope="row">Express</th><td>{rates.expressPercent}% extra</td></tr>
            <tr><th scope="row">Fragile handling</th><td>{money(rates.fragile)}</td></tr>
            <tr><th scope="row">Signature on delivery</th><td>{money(rates.signature)}</td></tr>
            <tr><th scope="row">We pack it for you</th><td>from {money(Math.min(...rates.packaging.map((p) => p.charge)))}</td></tr>
            <tr><th scope="row">Within one building</th><td>{money(rates.sameBuildingDiscount)} off</td></tr>
          </tbody>
        </table>
      )}
    </section>
  );
}

function Places() {
  const { site } = useSite();
  if (!site) return null;
  const list = (status) => site.areas.filter((a) => a.status === status);
  const [live, soon] = [list('live'), list('soon')];
  return (
    <section className="places">
      <div className="wrap">
        <h2>Where we deliver</h2>
        <ul>{live.map((a) => <li key={a.pincode}><strong>{a.pincode}</strong> {a.name}</li>)}</ul>
        {soon.length > 0 && (
          <>
            <h3>Coming soon</h3>
            <ul className="soon">{soon.map((a) => <li key={a.pincode}><strong>{a.pincode}</strong> {a.name}</li>)}</ul>
          </>
        )}
      </div>
    </section>
  );
}

export default function Home() {
  const { user } = useAuth();
  const { site } = useSite();
  const story = useRef(null);
  const scene = useRef(null);
  const send = !user ? '/signup' : user.role === 'agent' ? homeFor('agent') : '/addtocart';

  // Scrolling through the story moves the parcel through the city
  useEffect(() => {
    const follow = () => {
      const r = story.current.getBoundingClientRect();
      const stage = story.current.firstElementChild;
      const travelled = parseFloat(getComputedStyle(stage).top) - r.top;
      scene.current?.set(Math.min(1, Math.max(0, travelled / (r.height - stage.offsetHeight))));
    };
    follow();
    addEventListener('scroll', follow, { passive: true });
    return () => removeEventListener('scroll', follow);
  }, []);

  return (
    <main id="main" className="home">
      <section className="story" ref={story}>
        <div className="story-stage">
          <Scene3D kind="city" sceneRef={scene} options={{ shift: [0.2, 0.27] }} label="A miniature neighbourhood. A cargo auto carries a parcel from one house to another as you scroll." />
        </div>
        <div className="story-text wrap">
          <div className="hero">
            <h1>Parcels, carried door to door</h1>
            <p>We collect from your home and deliver to theirs, across Vadodara.</p>
            <Link className="btn btn-primary btn-big" to={send}>{user?.role === 'agent' ? 'Find jobs' : 'Send a parcel'}</Link>
            {site && !site.bookingsOpen && <Notice kind="warn">{site.closedMessage}</Notice>}
            <TrackForm />
          </div>
          {STORY.map(([title, text]) => <div key={title} className="beat"><div><h2>{title}</h2><p>{text}</p></div></div>)}
        </div>
      </section>
      <Prices send={send} />
      <Places />
      <footer className="footer">
        <div className="wrap">
          <div className="footer-brand"><Logo /><p>Vadodara, Gujarat</p><p>© {new Date().getFullYear()} {OWNER.name}. All rights reserved.</p></div>
          {(site?.supportPhone || site?.supportEmail) && (
            <p>
              {site.supportPhone && <><a href={`tel:${site.supportPhone.replace(/[^\d+]/g, '')}`}>{site.supportPhone}</a><br /></>}
              {site.supportEmail && <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a>}
            </p>
          )}
          <p><Link to="/track">Track a parcel</Link><br /><Link to="/help">Help</Link><br /><Link to="/items">What you can send</Link></p>
          <p><Link to="/about">About</Link><br /><Link to="/terms">Terms</Link><br /><Link to="/privacy">Privacy</Link></p>
        </div>
      </footer>
    </main>
  );
}
