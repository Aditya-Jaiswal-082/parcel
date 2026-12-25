// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useId, useState } from 'react';
import { Field } from './bits';

// A text box with suggestions that works with mouse, touch, keyboard and screen readers.
export default function Combo({ value, items, onType, onPick, renderItem = (i) => i.text, ...rest }) {
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const listId = useId();
  const show = open && items.length > 0;
  const pick = (item) => { setOpen(false); setActive(-1); onPick(item); };
  const keys = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (show) pick(items[Math.max(active, 0)]);
    } else if (e.key === 'Escape') setOpen(false);
    else if (show && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((active + step + items.length + (active < 0 && step < 0 ? 1 : 0)) % items.length);
    }
  };
  return (
    <div className="suggest">
      <Field
        value={value}
        autoComplete="off"
        role="combobox"
        aria-expanded={show}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={show && active >= 0 ? `${listId}-${active}` : undefined}
        onChange={(e) => { setOpen(true); setActive(-1); onType(e.target.value); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={keys}
        {...rest}
      />
      <ul id={listId} role="listbox" aria-label="Suggestions" hidden={!show}>
        {items.map((item, i) => (
          <li key={item.key} id={`${listId}-${i}`} role="option" aria-selected={i === active} onPointerDown={(e) => e.preventDefault()} onClick={() => pick(item)}>
            {renderItem(item)}
          </li>
        ))}
      </ul>
    </div>
  );
}
