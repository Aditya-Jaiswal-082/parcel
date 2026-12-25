// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { Link } from 'react-router-dom';
import { HOW } from '../lib/seo';
import { Page } from '../ui/bits';

export default function HowItWorks() {
  return (
    <Page title="How parcel delivery works" narrow intro="Book online, hand the parcel to an agent at your door in Vadodara, and it goes to the person you name. They give a 4-digit code to receive it.">
      <ol className="how">{HOW.map(([t, d]) => <li key={t}><h2>{t}</h2><p>{d}</p></li>)}</ol>
      <div className="prose">
        <section>
          <h2>How to pack a parcel</h2>
          <ul>
            <li>Use a box or strong bag a little larger than the contents, and fill the gaps with paper or cloth.</li>
            <li>Wrap glass and ceramics one by one, and tick "Fragile" when you book.</li>
            <li>Seal food in a leak-proof container. We don't carry loose liquids.</li>
            <li>Leave the parcel open until the agent has checked it, or be ready to open it.</li>
          </ul>
          <p>No box? Tick "Pack it for me" and the agent brings packaging for a small charge.</p>
        </section>
        <section>
          <h2>If nobody is home</h2>
          <p>The agent photographs the door and we try once more on the next route, free of charge. After a second try, or if the parcel is refused, it comes back to you.</p>
        </section>
      </div>
      <div className="row"><Link className="btn btn-primary" to="/addtocart">Send a parcel</Link><Link className="btn btn-quiet" to="/prices">See prices</Link></div>
    </Page>
  );
}
