// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

// A dialog that slides up from the bottom on phones and sits in the middle on larger screens
export default function Sheet({ title, intro, onClose, children }) {
  const box = useRef(null);
  const id = useId();
  useEffect(() => {
    const el = box.current;
    el.showModal();
    return () => { if (el.open) el.close(); };
  }, []);
  // Placed at the end of the page, so styles of the card that opened it don't leak in
  return createPortal(
    <dialog ref={box} className="dialog sheet" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === box.current && onClose()}>
      <div className="sheet-in">
        <header><h2 id={id}>{title}</h2><button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X size={20} /></button></header>
        {intro && <p>{intro}</p>}
        {children}
      </div>
    </dialog>,
    document.body
  );
}
