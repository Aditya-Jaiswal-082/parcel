// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useData } from '../lib/useData';
import { day, dayTime, STATUS } from '../lib/format';
import { Button, Chip, Field, FromTo, Notice, Page, RouteTrack, Skeleton } from '../ui/bits';
import Scene3D from '../ui/Scene3D';

// Where each status falls in the city scene
const PLACE = { pending: 0.25, created: 0.25, assigned: 0.29, picked_up: 0.5, in_transit: 0.74, retry: 0.74, delivered: 1 };

function Result({ id }) {
  const { data: d, error, loading } = useData(`/delivery/track/${encodeURIComponent(id)}`, { poll: 30000 });
  if (loading) return <Skeleton rows={1} />;
  if (!d) return <Notice>{error.message}</Notice>;
  const place = PLACE[d.status];
  return (
    <article className="tracked">
      <header><h2>{d.trackingId}</h2><Chip status={d.status} /></header>
      {place && <div className="tracked-scene"><Scene3D kind="city" options={{ pace: 0.9 }} value={place} label={`The parcel's stage: ${STATUS[d.status].label}`} /></div>}
      <RouteTrack status={d.status} />
      <div className="split">
        <div className="stack">
          {(d.from || d.to) && <FromTo from={d.from || 'Hidden'} to={d.to || 'Hidden'} />}
          {place && d.status !== 'delivered' && d.deliveryDate && <p>Due <strong>{day(d.deliveryDate)}</strong></p>}
          <p className="muted">Names, phone numbers and full addresses are only shown to the people involved.</p>
        </div>
        <ol className="timeline">
          {[...(d.statusUpdates || [])].reverse().map((u, i) => <li key={i}><span>{STATUS[u.status]?.label}</span><time>{dayTime(u.timestamp)}</time></li>)}
        </ol>
      </div>
    </article>
  );
}

export default function Track() {
  const { id = '' } = useParams();
  const [value, setValue] = useState(id);
  const navigate = useNavigate();
  return (
    <Page title="Track a parcel" intro="Enter the tracking ID, which starts with TRK. It is in the link the sender shared, and in the sender's order history.">
      <form className="inline-form track-form" onSubmit={(e) => { e.preventDefault(); if (value.trim()) navigate(`/track/${encodeURIComponent(value.trim())}`); }}>
        <Field label="Tracking ID" placeholder="TRK-" value={value} maxLength={40} required autoComplete="off" onChange={(e) => setValue(e.target.value)} />
        <Button type="submit">Track</Button>
      </form>
      {id && <Result key={id} id={id} />}
    </Page>
  );
}
