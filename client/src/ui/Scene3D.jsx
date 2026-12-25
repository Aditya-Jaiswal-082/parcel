// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useEffect, useRef, useState } from 'react';
import { calm } from './bits';

// three.js is only downloaded on pages that show a scene. If it can't run, the page simply goes without.
const LOAD = {
  city: () => import('../three/city').then((m) => m.mountCity),
  parcel: () => import('../three/parcel').then((m) => m.mountParcel),
};

export default function Scene3D({ kind, options, value, sceneRef, className = '', label }) {
  const canvas = useRef(null);
  const scene = useRef(null);
  const latest = useRef(value);
  const [state, setState] = useState('loading');
  latest.current = value;

  useEffect(() => {
    let gone = false;
    LOAD[kind]()
      .then((mount) => {
        if (gone) return;
        scene.current = mount(canvas.current, { still: calm(), ...options });
        if (sceneRef) sceneRef.current = scene.current;
        if (latest.current !== undefined) scene.current.set(latest.current);
        setState('ready');
      })
      .catch(() => !gone && setState('off'));
    return () => {
      gone = true;
      scene.current?.dispose();
      scene.current = null;
      if (sceneRef) sceneRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const key = JSON.stringify(value);
  useEffect(() => {
    if (value !== undefined) scene.current?.set(value);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (state === 'off') return null;
  return <canvas ref={canvas} className={`scene is-${state} ${className}`} role="img" aria-label={label} />;
}
