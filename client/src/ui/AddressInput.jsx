// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import Combo from './Combo';

// Suggestions come from our own server. Typing the address in full always works too.
// "B-12, Shanti Society" gives "B-12, ". Map services rarely know house numbers, so we keep the one you typed.
const houseNumber = (text) => text.match(/^\s*[\w/-]*\d[\w/-]*[,\s]+/)?.[0].trimStart() || '';

export default function AddressInput({ value, onChange, area, ...rest }) {
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState('');
  const session = useRef(crypto.randomUUID());

  useEffect(() => {
    const q = query.slice(houseNumber(query).length).trim();
    if (q.length < 3) { setItems([]); return undefined; }
    let stale = false;
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ q: `${q}${area ? `, ${area.split(',')[0]}` : ''}`.slice(0, 120), session: session.current });
      api.get(`/places/suggest?${params}`).then((r) => !stale && setItems(r.items.map((text) => ({ key: text, text }))), () => {});
    }, 350);
    return () => { stale = true; clearTimeout(timer); };
  }, [query, area]);

  return (
    <Combo
      value={value}
      items={items}
      maxLength={200}
      placeholder="12 Shanti Society, near City Mall"
      onType={(v) => { onChange(v); setQuery(v); }}
      onPick={(item) => { onChange(item.text.startsWith(houseNumber(value).trim()) ? item.text : `${houseNumber(value)}${item.text}`.slice(0, 200)); setItems([]); setQuery(''); session.current = crypto.randomUUID(); }}
      {...rest}
    />
  );
}
