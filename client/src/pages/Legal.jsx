// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { Link } from 'react-router-dom';
import { Page } from '../ui/bits';

const Text = ({ title, sections }) => (
  <Page title={title} narrow>
    <div className="prose">
      {sections.map(([h, ...ps]) => <section key={h}><h2>{h}</h2>{ps.map((p) => <p key={p}>{p}</p>)}</section>)}
      <p>Questions? <Link to="/help">Ask us</Link>.</p>
    </div>
  </Page>
);

export const Terms = () => (
  <Text
    title="Terms"
    sections={[
      ['The service', 'We collect parcels and deliver them between the areas listed on our home page. Delivery dates are targets, not guarantees.'],
      ['Price and payment', 'The price you confirm is what you pay: by UPI, in cash when the parcel is collected, or with a prepaid drop. Our agents never ask for more.', 'Prepaid drops do not expire. Ask us through the Help page if you want unused drops refunded at the price you paid.'],
      ['Cancelling', 'You can cancel free of charge until an agent collects the parcel. After collection, contact support. If we cancel after you have paid, we refund you in full.'],
      ['What you can send', 'Only send what the What you can send page allows. Medicines must be sealed and in date, and prescription medicines need a valid prescription. Agents check parcels at pickup and may refuse them. We report illegal goods to the police.'],
      ['Handover', 'The recipient reads a 4-digit code to the agent. Share the code only with them. We treat a parcel handed over with the right code as delivered.'],
      ['If nobody is there', 'We try once more on the next route at no charge. After a second try, or if the parcel is refused, we return it to you.'],
      ['Loss and damage', 'Declare the value when you book. We cover it up to the limit shown at booking, plus the delivery fee. Claim on the Claims page within 48 hours of delivery and keep the packaging. We settle claims within 48 hours of receiving them. Cover does not apply to banned items, poor packing, or a value you cannot show.'],
      ['Your account', 'Give accurate names, addresses and phone numbers, and keep your password to yourself. We may pause accounts that misuse the service.'],
    ]}
  />
);

export const Privacy = () => (
  <Text
    title="Privacy"
    sections={[
      ['What we keep', 'Your name, email, phone number, saved addresses and deliveries, including the names, addresses and phone numbers of the people you send to. We never store your password in readable form.'],
      ['Why', 'To collect and deliver your parcels, tell you how they are going, answer your questions, and keep the service secure.'],
      ['Who sees it', 'Our office team, and the agent who has your delivery. Agents see phone numbers and names only after accepting. Public tracking pages show the city and stage only.'],
      ['Photos', 'Agents photograph the parcel at pickup and at the door. Only you, the office and that agent can see them, and they are deleted after 90 days, or 180 if there is a claim. Prescriptions are seen by the office only and deleted a week after the delivery ends.'],
      ['Payments', 'You pay in your own UPI app. We keep the reference number so we can check it, never your bank details or PIN. If you make a claim we keep the UPI ID you want to be paid on.'],
      ['Ratings', 'Agents see only the average of the ratings customers give them. Agents rate customers too, and only the office sees those.'],
      ['Services we use', 'The words you type in an address box go to a map service (Google Maps or OpenStreetMap-based Photon) to suggest addresses. Emails are sent through an email provider. Our site and database are run by hosting companies.'],
      ['Cookies', 'One cookie, which keeps you logged in. We use no advertising or tracking cookies.'],
      ['Your choices', 'You can change your details in Your account. To get a copy of your data or have it deleted, contact us through the Help page.'],
      ['Waitlist', 'If you ask to hear when we reach your area, we email you once and then delete your address.'],
    ]}
  />
);
