// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { Link } from 'react-router-dom';
import { OWNER } from '../lib/seo';
import { Page } from '../ui/bits';

export default function About() {
  return (
    <Page title="About Parcel Swift" narrow>
      <div className="prose">
        <section>
          <h2>What we do</h2>
          <p>Parcel Swift is a home-to-home parcel delivery service in Vadodara, Gujarat. We move parcels between two addresses in the city, so neither person has to visit a counter.</p>
          <p>You book online and see the full price first. An agent collects the parcel from your door, and you pay by UPI or in cash. At the other end, the person you named reads out a 4-digit code before the parcel is handed over.</p>
        </section>
        <section>
          <h2>Where</h2>
          <p>We work by pincode, and add new areas over time. The <Link to="/">home page</Link> lists every area we serve and those coming soon.</p>
        </section>
        <section>
          <h2>Who runs it</h2>
          <p>Parcel Swift was created by, and belongs to, <a href={OWNER.url} rel="me">{OWNER.name}</a>, a software developer in Vadodara.</p>
        </section>
      </div>
    </Page>
  );
}
