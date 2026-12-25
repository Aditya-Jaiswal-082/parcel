// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useEffect, useState } from 'react';

const words = (ms) => {
  const m = Math.floor(Math.abs(ms) / 60000);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
};

// The time left to settle a claim, counted from when it was raised
export default function Countdown({ raisedAt, dueAt }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const left = new Date(dueAt) - now;
  const part = Math.min(1, Math.max(0, left / (new Date(dueAt) - new Date(raisedAt))));
  return (
    <div className={`countdown ${left < 0 ? 'is-late' : left < 12 * 3600e3 ? 'is-soon' : ''}`} role="timer">
      <strong>{left < 0 ? `Late by ${words(left)}` : `${words(left)} left`}</strong>
      <span className="bar" aria-hidden="true"><span style={{ width: `${part * 100}%` }} /></span>
    </div>
  );
}
