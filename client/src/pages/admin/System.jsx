// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { api } from '../../lib/api';
import { useData } from '../../lib/useData';
import { dayTime } from '../../lib/format';
import { Button, LoadError, Notice, Page, Skeleton } from '../../ui/bits';

const Item = ({ title, state, good, children, test }) => {
  const [result, setResult] = useState({});
  const run = async () => {
    setResult({ busy: true });
    try { setResult({ kind: 'good', text: (await api.post(test)).message }); } catch (err) { setResult({ kind: 'error', text: err.message }); }
  };
  return (
    <section className="card stack">
      <div className="row row-between"><h2>{title}</h2><span className={`status status-${good ? 'delivered' : 'cancelled'}`}>{state}</span></div>
      {children}
      {test && <div><Button kind="quiet" busy={result.busy} onClick={run}>Test it now</Button></div>}
      {result.text && <Notice kind={result.kind}>{result.text}</Notice>}
    </section>
  );
};

export default function System() {
  const { data: s, error, loading, reload } = useData('/admin/system');
  const mail = s?.email;
  const failing = mail?.last?.ok === false;
  return (
    <Page title="System" intro="Is everything the site depends on working?">
      {error && !s && <LoadError error={error} retry={reload} />}
      {loading && <Skeleton />}
      {s && (
        <>
          <Item title="Email" good={mail.provider && !failing} state={!mail.provider ? 'Not set up' : failing ? 'Failing' : `Using ${mail.provider === 'brevo' ? 'Brevo' : 'Gmail'}`} test="/admin/system/test-email">
            {failing && <p>Last error, {dayTime(mail.last.at)}: {mail.last.error}</p>}
            {(!mail.provider || failing) && <p>Until this works, customers can book without confirming their email, and password resets don't arrive. You can still create password links on the People page.</p>}
            {mail.provider !== 'brevo' && <p>On Render's free plan, Gmail is blocked. Create a free account at brevo.com, verify your sender address, and add <code>BREVO_API_KEY</code> and <code>EMAIL_FROM</code> to the server's settings.</p>}
          </Item>
          <Item title="Address suggestions" good state={s.maps.provider === 'google' ? 'Using Google' : 'Using OpenStreetMap'} test="/admin/system/test-maps">
            <p>{s.maps.provider === 'google' ? 'If Google fails, the site switches to OpenStreetMap and pincode distances.' : 'Free, with no key needed. Distances are worked out from the pincodes. Google is only used if you turn it on in Prices and rules, because it charges for each lookup.'}</p>
            {s.maps.wanted && !s.maps.key && <p>Google is turned on, but <code>GOOGLE_MAPS_API_KEY</code> is missing from the server's settings.</p>}
          </Item>
          <Item title="Limits per visitor" good={s.knownVisitors} state={s.knownVisitors ? 'On' : 'Shared'}>
            <p>{s.knownVisitors ? 'Limits on logins, sign-ups and tracking count each visitor separately.' : <>The server can't tell visitors apart, so one person's abuse can use up limits for everyone. Add the same long random <code>ORIGIN_SECRET</code> on Vercel and Render, then redeploy both.</>}</p>
          </Item>
          <Item title="Website address" good state={s.production ? 'Live rules' : 'Development rules'}><p>Links in emails go to {s.site}</p></Item>
        </>
      )}
    </Page>
  );
}
