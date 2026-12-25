// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useSite } from '../lib/site';
import { Page, Skeleton } from '../ui/bits';
import Pincode from '../ui/Pincode';

export default function AreaList() {
  const { site } = useSite();
  const [pin, setPin] = useState('');
  const by = (status) => (site?.areas || []).filter((a) => a.status === status);
  const [live, soon] = [by('live'), by('soon')];
  return (
    <Page title="Areas we serve in Vadodara" intro={live.length ? `We collect and deliver between ${live.length} pincodes in Vadodara. Both the pickup and the delivery address must be in one of them.` : 'We collect and deliver between homes in Vadodara.'}>
      <div className="area-check"><Pincode label="Is your area covered?" value={pin} onChange={setPin} /></div>
      {!site && <Skeleton rows={2} />}
      {live.length > 0 && <section className="stack"><h2>Open now</h2><ul className="area-list">{live.map((a) => <li key={a.pincode}><strong>{a.pincode}</strong> {a.name}</li>)}</ul></section>}
      {soon.length > 0 && <section className="stack"><h2>Coming soon</h2><p>Type one of these pincodes above and leave your email. We write once, when it opens.</p><ul className="area-list">{soon.map((a) => <li key={a.pincode}><strong>{a.pincode}</strong> {a.name}</li>)}</ul></section>}
      <p>Prices depend on the distance between the two areas. <Link to="/prices">See the price list</Link>.</p>
    </Page>
  );
}
