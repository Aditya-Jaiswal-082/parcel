import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { homeFor, useAuth } from '../lib/auth';
import { useData } from '../lib/useData';
import { money } from '../lib/format';
import { Button, Field, Notice } from '../ui/bits';
import { Logo } from '../ui/Nav';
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
  ['Handed over in person', 'It goes to the person you named. Ask for a signature if you want proof.'],
];

function Prices() {
  const { data: rates, error, reload } = useData('/delivery/rates');
  const [km, setKm] = useState(6);
  const [weight, setWeight] = useState('0-1');
  const [express, setExpress] = useState(false);
  const [total, setTotal] = useState(null);

  // The server does the sum, so what is shown here always matches what is charged
  useEffect(() => {
    let stale = false;
    const timer = setTimeout(() => {
      api.post('/delivery/estimate', { km, packageWeight: weight, express }).then((r) => !stale && setTotal(r.total), () => !stale && setTotal(null));
    }, 90);
    return () => { stale = true; clearTimeout(timer); };
  }, [km, weight, express]);

  return (
    <section className="prices wrap">
      <h2>What it costs</h2>
      {error && !rates && <Notice action={<Button kind="quiet" onClick={reload}>Try again</Button>}>Prices didn't load.</Notice>}
      {rates && (
        <>
          <div className="sum">
            <div className="sum-inputs">
              <div className="field">
                <label htmlFor="km">Distance, {km} km</label>
                <input id="km" type="range" min="1" max="40" value={km} style={{ '--fill': `${((km - 1) / 39) * 100}%` }} onChange={(e) => setKm(+e.target.value)} />
              </div>
              <Field label="Weight" as="select" value={weight} onChange={(e) => setWeight(e.target.value)}>
                {rates.weight.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}
              </Field>
              <Field label="Speed" as="select" value={express ? 'express' : 'standard'} onChange={(e) => setExpress(e.target.value === 'express')}>
                <option value="standard">Standard</option>
                <option value="express">Express, collected first</option>
              </Field>
            </div>
            <p className="sum-total" aria-live="polite"><strong key={total}>{total === null ? '' : money(total)}</strong><span>for this trip</span></p>
          </div>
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
        </>
      )}
    </section>
  );
}

export default function Home() {
  const { user } = useAuth();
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
          <Scene3D kind="city" sceneRef={scene} options={{ shift: [0.2, 0.27] }} label="A miniature neighbourhood. A green cargo auto carries a parcel from one house to another as you scroll." />
        </div>
        <div className="story-text wrap">
          <div className="hero">
            <h1>Parcels, carried door to door</h1>
            <p>We collect from your home and deliver to theirs, anywhere in the city.</p>
            <Link className="btn btn-primary btn-big" to={send}>{user?.role === 'agent' ? 'Find jobs' : 'Send a parcel'}</Link>
            <TrackForm />
          </div>
          {STORY.map(([title, text]) => <div key={title} className="beat"><div><h2>{title}</h2><p>{text}</p></div></div>)}
        </div>
      </section>
      <Prices />
      <footer className="footer">
        <div className="wrap">
          <div className="footer-brand"><Logo /><p>Parul University, Vadodara</p></div>
          <p><a href="tel:+919722404430">97224 04430</a><br /><a href="mailto:adityajaiswal2704@gmail.com">adityajaiswal2704@gmail.com</a></p>
          <p><Link to="/track">Track a parcel</Link><br /><Link to={send}>{user?.role === 'agent' ? 'Find jobs' : 'Send a parcel'}</Link></p>
        </div>
      </footer>
    </main>
  );
}
