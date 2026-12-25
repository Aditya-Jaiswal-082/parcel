// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { Search as Icon } from 'lucide-react';

export default function Search({ value, onChange, placeholder }) {
  return (
    <div className="search">
      <Icon size={18} aria-hidden="true" />
      <input type="search" value={value} placeholder={placeholder} aria-label={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
