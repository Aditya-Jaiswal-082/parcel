// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { Star } from 'lucide-react';
import { api } from '../lib/api';
import { Button, Field } from './bits';
import { useFeedback } from './feedback';
import Sheet from './Sheet';

const WORDS = ['', 'Bad', 'Poor', 'Fine', 'Good', 'Excellent'];

export const Rated = ({ stars }) => <span className="rated" aria-label={`${stars} out of 5`}><Star size={16} fill="currentColor" /> {Number(stars).toFixed(1).replace('.0', '')}</span>;

export default function RateButton({ path, title, intro, label = 'Rate it', kind = 'primary', onDone }) {
  const [open, setOpen] = useState(false);
  const [stars, setStars] = useState(0);
  const [busy, setBusy] = useState(false);
  const { toast } = useFeedback();
  const send = async (e) => {
    e.preventDefault();
    const comment = new FormData(e.target).get('comment');
    setBusy(true);
    try { toast((await api.post(path, { stars, comment })).message); setOpen(false); onDone?.(); } catch (err) { toast(err.message, 'error'); }
    setBusy(false);
  };
  return (
    <>
      <Button kind={kind} icon={Star} onClick={() => setOpen(true)}>{label}</Button>
      {open && (
        <Sheet title={title} intro={intro} onClose={() => setOpen(false)}>
          <form className="stack" onSubmit={send}>
            <fieldset className="stars">
              <legend className="sr">Stars</legend>
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className={n <= stars ? 'is-on' : ''}><input type="radio" name="stars" value={n} checked={stars === n} onChange={() => setStars(n)} /><Star size={34} fill={n <= stars ? 'currentColor' : 'none'} /><span className="sr">{n}, {WORDS[n]}</span></label>
              ))}
              <span aria-hidden="true">{WORDS[stars]}</span>
            </fieldset>
            <Field label="Anything to add? (optional)" name="comment" as="textarea" rows="3" maxLength={500} />
            <Button type="submit" busy={busy} disabled={!stars || busy}>Send rating</Button>
          </form>
        </Sheet>
      )}
    </>
  );
}
