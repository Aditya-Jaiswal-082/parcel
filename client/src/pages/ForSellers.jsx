// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { Link } from 'react-router-dom';
import { SELLERS } from '../lib/seo';
import { useSite } from '../lib/site';
import { money } from '../lib/format';
import { Page } from '../ui/bits';
import Faq from '../ui/Faq';
import { whatsapp } from '../ui/Share';

export default function ForSellers() {
  const { site } = useSite();
  return (
    <Page title="Delivery for home sellers and shops" narrow intro="If you sell from home, a shop, Instagram or WhatsApp in Vadodara, we collect your orders from your door and take them to your customers across the city.">
      <div className="prose">
        <section><h2>Proof for every order</h2><p>The agent takes a photo at pickup and another at your customer's door. The parcel is handed over only when your customer gives the 4-digit code, so "I never got it" is easy to settle.</p></section>
        <section><h2>Pay less when you send often</h2><p>Buy 30 or 60 drops in advance and use one per delivery. They don't expire, and a drop comes back if you cancel before pickup.</p></section>
        <section><h2>Cover for your goods</h2><p>Enter the value of each order when you book{site?.coverMax ? ` and it is covered up to ${money(site.coverMax)}` : ''}. If something is lost or damaged, claim within 48 hours of delivery and we settle it within 48 hours of your claim.</p></section>
        <section><h2>Less typing</h2><p>Save your shop's address, repeat an old order with one tap, and send customers a tracking link on WhatsApp.</p></section>
      </div>
      <div className="row">
        <Link className="btn btn-primary" to="/signup">Create a free account</Link>
        {site?.whatsapp && <a className="btn btn-quiet" href={whatsapp(site.whatsapp, 'Hello Parcel Swift, I sell in Vadodara and want to know about regular deliveries.')} target="_blank" rel="noopener noreferrer">Ask on WhatsApp</a>}
      </div>
      <section className="stack"><h2>Questions from sellers</h2><Faq items={SELLERS} /></section>
    </Page>
  );
}
