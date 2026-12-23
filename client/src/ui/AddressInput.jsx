import { useEffect, useId, useRef, useState } from 'react';
import { api } from '../lib/api';
import { Field } from './bits';

// Suggestions come from our own server, which holds the Google key. Typing an address in full always works too.
export default function AddressInput({ value, onChange, ...rest }) {
  const [items, setItems] = useState([]);
  const [active, setActive] = useState(-1);
  const [query, setQuery] = useState('');
  const session = useRef(crypto.randomUUID());
  const listId = useId();

  useEffect(() => {
    if (query.trim().length < 3) { setItems([]); return undefined; }
    let stale = false;
    const timer = setTimeout(() => {
      api.get(`/places/suggest?${new URLSearchParams({ q: query.trim().slice(0, 120), session: session.current })}`).then(
        (r) => { if (!stale) { setItems(r.items); setActive(-1); } },
        () => {}
      );
    }, 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [query]);

  const close = () => { setItems([]); setActive(-1); };
  const choose = async (item) => {
    close();
    setQuery('');
    onChange(item.text);
    const params = new URLSearchParams({ id: item.id, session: session.current });
    session.current = crypto.randomUUID();
    try {
      const { address } = await api.get(`/places/address?${params}`);
      if (address) onChange(address);
    } catch { /* the shorter text still works */ }
  };
  const keys = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); if (items[active]) choose(items[active]); }
    if (!items.length) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((active + (e.key === 'ArrowDown' ? 1 : items.length + (active < 0 ? 0 : -1))) % items.length);
    }
  };

  return (
    <div className="suggest">
      <Field
        value={value}
        maxLength={300}
        autoComplete="off"
        role="combobox"
        aria-expanded={items.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        placeholder="House, street, area, city and PIN"
        onChange={(e) => { onChange(e.target.value); setQuery(e.target.value); }}
        onKeyDown={keys}
        onBlur={close}
        {...rest}
      />
      <ul id={listId} role="listbox" aria-label="Suggested addresses" hidden={!items.length}>
        {items.map((item, i) => (
          <li key={item.id} id={`${listId}-${i}`} role="option" aria-selected={i === active} onPointerDown={(e) => { e.preventDefault(); choose(item); }}>{item.text}</li>
        ))}
      </ul>
    </div>
  );
}
