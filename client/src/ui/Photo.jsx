// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { Camera, RotateCcw } from 'lucide-react';
import { api } from '../lib/api';
import { shrink } from '../lib/photo';
import { useData } from '../lib/useData';
import { dayTime } from '../lib/format';

// Opens the camera on a phone and sends the picture at once. onDone hears when it is safely saved.
export function TakePhoto({ deliveryId, kind, label, hint, onDone, camera = true }) {
  const [state, setState] = useState({});
  const pick = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setState({ busy: true });
    try {
      const { blob, preview } = await shrink(file);
      setState({ busy: true, preview });
      const { id } = await api.photo(deliveryId, kind, blob);
      setState({ preview, done: true });
      onDone?.(id);
    } catch (err) {
      setState({ error: err.status === undefined ? "That photo couldn't be read. Take it again." : err.message });
    }
  };
  return (
    <div className={`take ${state.done ? 'is-done' : ''}`}>
      <label>
        {state.preview ? <img src={state.preview} alt="Your photo" /> : <span className="take-icon"><Camera size={26} /></span>}
        <span className="take-text">
          <strong>{state.busy ? 'Sending' : state.done ? 'Photo saved' : label}</strong>
          <small>{state.done ? <><RotateCcw size={14} /> Tap to take it again</> : hint}</small>
        </span>
        <input type="file" accept="image/*" capture={camera ? 'environment' : undefined} disabled={state.busy} onChange={pick} />
      </label>
      {state.error && <p className="field-error" role="alert">{state.error}</p>}
    </div>
  );
}

const KIND = { pickup: 'At pickup', drop: 'At delivery', door: 'At the door, nobody took it', return: 'Returned', claim: 'Sent with a claim', prescription: 'Prescription' };

export function Photos({ deliveryId, only }) {
  const { data } = useData(`/photos/of/${deliveryId}`);
  const [big, setBig] = useState(null);
  const list = (data || []).filter((p) => (only ? only.includes(p.kind) : p.kind !== 'prescription'));
  if (!list.length) return null;
  return (
    <div className="photos">
      {list.map((p) => (
        <button key={p._id} type="button" className={big === p._id ? 'is-big' : ''} aria-expanded={big === p._id} onClick={() => setBig(big === p._id ? null : p._id)}>
          <img src={`/api/photos/${p._id}`} alt={KIND[p.kind]} loading="lazy" />
          <span>{KIND[p.kind]}<small>{dayTime(p.at)}</small></span>
        </button>
      ))}
    </div>
  );
}
