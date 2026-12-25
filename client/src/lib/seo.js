// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// What search engines and AI assistants read. Everything said here must also be true on the pages.
export const SITE = 'https://parcelswift.vercel.app';
export const OWNER = {
  name: 'Aditya Jaiswal',
  url: 'https://jaiswaladitya.vercel.app',
  sameAs: ['https://jaiswaladitya.vercel.app', 'https://github.com/Aditya-Jaiswal-082'],
};

export const FAQ = [
  ['What is Parcel Swift?', `A home-to-home parcel delivery service in Vadodara, Gujarat, run by ${OWNER.name}. An agent collects a parcel from your door and hands it to the person you name, in the same city.`],
  ['Where do you deliver?', 'Between homes in the Vadodara pincodes listed on our home page. Enter two pincodes there to see whether we cover both, and the price.'],
  ['How much does it cost?', 'It depends on the distance, the weight, and extras such as express or packing. The home page shows the price for any two areas, and you see the exact total before you book.'],
  ['How do I pay?', 'By UPI, in cash to the agent who collects your parcel, or with prepaid drops bought in advance. The price you confirm when booking is the price you pay.'],
  ['What is the handover code?', 'A 4-digit code you can open in My deliveries. Share it with the person receiving the parcel, and nobody else. The agent can only finish the delivery with it.'],
  ['How do I track a parcel?', 'Enter the tracking ID, which starts with TRK, on the Track page. You do not need an account.'],
  ['Can I cancel?', 'Yes, in My deliveries, until an agent has collected the parcel. After that, send us a message here.'],
  ['What can I not send?', 'Cash, jewellery, alcohol, tobacco, illegal or controlled drugs, weapons, live animals, or anything flammable or illegal. Sealed shop medicines are fine. Prescription medicines need a photo of the prescription.'],
  ['What if my parcel is lost or damaged?', 'Enter its value when you book and it is covered up to the limit shown. Make a claim within 48 hours of delivery, and we settle it within 48 hours of receiving it.'],
  ['What if nobody is there to receive it?', 'We try once more on the next route, free of charge. After that the parcel comes back to you.'],
  ['You do not deliver to my area. What now?', 'Enter your pincode when booking or on the home page, and we will email you once when we reach it.'],
];

// The pages anyone may read. Each is written out as plain HTML when the site is built.
export const PAGES = {
  '/': ['Parcel Swift: parcel delivery in Vadodara, door to door', 'Send a parcel across Vadodara. An agent collects it from your home, you pay by UPI or cash, and it is handed over with a 4-digit code. See the price before you book.'],
  '/about': [`About Parcel Swift and ${OWNER.name}`, `Parcel Swift is a home-to-home parcel delivery service in Vadodara, Gujarat, created and owned by ${OWNER.name}.`],
  '/help': ['Help and common questions | Parcel Swift', 'How Parcel Swift works in Vadodara: areas, prices, paying in cash, tracking, the handover code, cancelling, and what you cannot send.'],
  '/items': ['What you can send | Parcel Swift', 'What Parcel Swift carries in Vadodara, the rules for medicines and prescriptions, and the items we never accept.'],
  '/track': ['Track a parcel | Parcel Swift', 'Enter your TRK tracking ID to see whether your parcel is booked, collected, on the way or delivered.'],
  '/terms': ['Terms | Parcel Swift', 'The terms for sending parcels with Parcel Swift in Vadodara.'],
  '/privacy': ['Privacy | Parcel Swift', 'What Parcel Swift keeps about you, why, and who sees it.'],
};

export const titleFor = (path) => PAGES[path]?.[0] || 'Parcel Swift';

export function structuredData(path, site) {
  const url = SITE + (path === '/' ? '/' : path);
  const business = {
    '@type': 'LocalBusiness',
    '@id': `${SITE}/#business`,
    name: 'Parcel Swift',
    alternateName: 'ParcelSwift',
    url: `${SITE}/`,
    logo: `${SITE}/icon-512.png`,
    image: `${SITE}/og.jpg`,
    description: PAGES['/'][1],
    address: { '@type': 'PostalAddress', addressLocality: 'Vadodara', addressRegion: 'Gujarat', addressCountry: 'IN' },
    areaServed: { '@type': 'City', name: 'Vadodara' },
    founder: { '@id': `${SITE}/about#owner` },
    paymentAccepted: 'Cash, UPI',
    currenciesAccepted: 'INR',
    ...(site?.supportPhone && { telephone: site.supportPhone }),
    ...(site?.supportEmail && { email: site.supportEmail }),
    makesOffer: { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Home-to-home parcel delivery', serviceType: 'Parcel delivery', areaServed: { '@type': 'City', name: 'Vadodara' } } },
  };
  const graph = [
    business,
    { '@type': 'Person', '@id': `${SITE}/about#owner`, name: OWNER.name, url: OWNER.url, sameAs: OWNER.sameAs, jobTitle: 'Founder and owner of Parcel Swift' },
    { '@type': 'WebSite', '@id': `${SITE}/#website`, name: 'Parcel Swift', url: `${SITE}/`, inLanguage: 'en-IN', publisher: { '@id': `${SITE}/#business` } },
    { '@type': path === '/about' ? 'AboutPage' : path === '/help' ? 'FAQPage' : 'WebPage', '@id': url, url, name: titleFor(path), isPartOf: { '@id': `${SITE}/#website` }, about: { '@id': `${SITE}/#business` },
      ...(path === '/help' && { mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }) },
  ];
  return { '@context': 'https://schema.org', '@graph': graph };
}
