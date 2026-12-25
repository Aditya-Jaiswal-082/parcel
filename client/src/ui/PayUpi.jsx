// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { money } from '../lib/format';
import { Button, Field, LoadError, Notice, Skeleton } from './bits';
import { useFeedback } from './feedback';

// load() returns the payment, with its QR code and amount set by the server. save(ref) sends the bank reference.
export default function PayUpi({ load, save, onDone }) {
  const [pay, setPay] = useState(null);
  const [error, setError] = useState(null);
  const [problem, setProblem] = useState(null);
  const [busy, setBusy] = useState(false);
  const { toast } = useFeedback();
  const fetchIt = () => { setError(null); load().then(setPay, setError); };
  useEffect(fetchIt, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <LoadError error={error} retry={fetchIt} />;
  if (!pay) return <Skeleton rows={1} />;
  if (pay.status !== 'waiting') return <Notice kind="good">{pay.status === 'confirmed' ? 'This is paid. Thank you.' : "We have your reference and we're checking it."}</Notice>;
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setProblem(null);
    try {
      toast((await save(pay, new FormData(e.target).get('ref').trim())).message);
      onDone?.();
    } catch (err) { setProblem(err.message); }
    setBusy(false);
  };
  return (
    <div className="stack pay">
      {pay.notFound && <Notice>We couldn't find your last payment. Check the reference, or pay again.</Notice>}
      <div className="pay-top">
        <img src={pay.qr} alt={`UPI QR code for ${money(pay.amount)}`} width="180" height="180" />
        <div><strong>{money(pay.amount)}</strong><p>Scan with any UPI app, or pay to<br /><b>{pay.payee}</b></p></div>
      </div>
      <a className="btn btn-primary pay-app" href={pay.link}>Open my UPI app</a>
      <form className="stack" onSubmit={submit} noValidate>
        <Field label="12-digit UPI reference (UTR)" name="ref" inputMode="numeric" maxLength={12} autoComplete="off" error={problem} hint="Shown in your UPI app after you pay" />
        <Button type="submit" kind="quiet" busy={busy}>I have paid</Button>
      </form>
    </div>
  );
}
