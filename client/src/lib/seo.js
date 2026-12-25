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
  ['Where do you deliver?', 'Between homes in the Vadodara pincodes listed on our Areas page, such as Alkapuri, Akota, Fatehgunj, Karelibaug and Manjalpur. Enter two pincodes on the home page to see the price.'],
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

// How a delivery goes, step by step
export const HOW = [
  ['Book online', 'Enter the two addresses, what you are sending and its weight. The full price appears before you confirm.'],
  ['We collect it from your door', 'An agent comes to you, checks what is inside, takes a photo and collects the parcel. Pay by UPI, in cash, or with a prepaid drop.'],
  ['Share the tracking link', 'Send it to the recipient on WhatsApp or by text message. The page shows each stage: collected, on the way, delivered.'],
  ['Handed over with a code', 'The recipient tells the agent a 4-digit code that only you can share. The agent takes a photo at the door and the delivery is complete.'],
];

export const SELLERS = [
  ['Can you collect several orders at once?', 'Yes. Book each order separately, and the agent collects them in one visit when they are on the same route.'],
  ['Do you collect payment from my customers?', 'No. Your customers pay you directly. We only charge the delivery fee.'],
  ['Can I send food or cakes?', 'Packed food that travels well is fine. Tick "Fragile" for cakes and pack them so they cannot slide. We do not keep parcels cold.'],
  ['What happens to an order nobody accepts?', 'We try once more on the next route at no charge. If that fails too, we bring it back to you.'],
];

// If you verify the site with Bing by meta tag, put the code here
export const BING_CODE = '';

// The pages anyone may read. Each is written out as plain HTML when the site is built.
// [title shown in search results, description under it, name in the breadcrumb]
export const PAGES = {
  '/': ['Parcel Delivery in Vadodara, Door to Door | Parcel Swift', 'Send a parcel across Vadodara from your door. See the price first, pay by UPI or cash, track it online, and have it handed over with a 4-digit code.', 'Home'],
  '/how-it-works': ['How Parcel Pickup and Delivery Works | Parcel Swift', 'Book online, an agent collects from your home in Vadodara, and the recipient gives a 4-digit code. Steps, packing tips, and what happens if nobody is home.', 'How it works'],
  '/prices': ['Parcel Delivery Charges in Vadodara | Parcel Swift', 'What it costs to send a parcel within Vadodara: the price per kilometre, weight and express charges, and example trips. No extra charges at pickup.', 'Prices'],
  '/areas': ['Vadodara Areas and Pincodes We Deliver To | Parcel Swift', 'Check whether we collect and deliver in your part of Vadodara. See every open pincode, areas coming soon, and get an email when we reach yours.', 'Areas'],
  '/for-sellers': ['Local Delivery for Home Sellers in Vadodara | Parcel Swift', 'Deliver Instagram, WhatsApp and shop orders across Vadodara. Doorstep pickup, photo proof, a handover code, prepaid drops and cover for your goods.', 'For sellers'],
  '/items': ['What You Can and Cannot Send | Parcel Swift Vadodara', 'What we carry in Vadodara, the rules for medicines and prescriptions, how to send fragile things, and the items we never accept.', 'What you can send'],
  '/track': ['Track Your Parcel | Parcel Swift Vadodara', 'Enter your TRK tracking ID to see whether your parcel is booked, collected, on the way or delivered. No account needed.', 'Track a parcel'],
  '/help': ['Help and Common Questions | Parcel Swift Vadodara', 'Answers about areas, prices, paying by UPI or cash, tracking, the handover code, cancelling, lost parcels and what you can send.', 'Help'],
  '/about': [`About Parcel Swift, by ${OWNER.name}`, `Parcel Swift is a home-to-home parcel delivery service in Vadodara, Gujarat, created and owned by ${OWNER.name}.`, 'About'],
  '/terms': ['Terms of Service | Parcel Swift', 'The terms for sending parcels with Parcel Swift in Vadodara: prices, cancelling, handover, loss and damage.', 'Terms'],
  '/privacy': ['Privacy Policy | Parcel Swift', 'What Parcel Swift keeps about you, why we keep it, who can see it, and when it is deleted.', 'Privacy'],
};

export const titleFor = (path) => PAGES[path]?.[0] || 'Parcel Swift';

export function structuredData(path, site) {
  const at = (p) => SITE + (p === '/' ? '/' : p);
  const url = at(path);
  const [title, description, crumb] = PAGES[path];
  const live = (site?.areas || []).filter((a) => a.status === 'live');
  const costs = (site?.prices?.examples || []).map((e) => e.total);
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
    areaServed: path === '/areas' && live.length
      ? live.map((a) => ({ '@type': 'DefinedRegion', name: a.name, postalCode: a.pincode, addressCountry: 'IN' }))
      : { '@type': 'City', name: 'Vadodara' },
    founder: { '@id': `${SITE}/about#owner` },
    paymentAccepted: 'Cash, UPI',
    currenciesAccepted: 'INR',
    ...(costs.length && { priceRange: `₹${Math.min(...costs)} to ₹${Math.max(...costs)}` }),
    ...(site?.supportPhone && { telephone: site.supportPhone }),
    ...(site?.supportEmail && { email: site.supportEmail }),
  };
  const service = {
    '@type': 'Service',
    '@id': `${SITE}/#delivery`,
    name: 'Door-to-door parcel delivery within Vadodara',
    serviceType: 'Local parcel delivery',
    provider: { '@id': `${SITE}/#business` },
    areaServed: { '@type': 'City', name: 'Vadodara' },
    url: at('/prices'),
    ...(site?.prices?.rates && { offers: { '@type': 'Offer', priceCurrency: 'INR', price: site.prices.rates.base, description: `Starting charge, plus ₹${site.prices.rates.perKm} for each kilometre` } }),
  };
  const questions = path === '/help' ? FAQ : path === '/for-sellers' ? SELLERS : null;
  const graph = [
    business,
    { '@type': 'Person', '@id': `${SITE}/about#owner`, name: OWNER.name, url: OWNER.url, sameAs: OWNER.sameAs, jobTitle: 'Founder and owner of Parcel Swift' },
    { '@type': 'WebSite', '@id': `${SITE}/#website`, name: 'Parcel Swift', url: `${SITE}/`, inLanguage: 'en-IN', publisher: { '@id': `${SITE}/#business` } },
    ...(['/', '/prices', '/how-it-works', '/for-sellers'].includes(path) ? [service] : []),
    { '@type': path === '/about' ? 'AboutPage' : questions ? 'FAQPage' : 'WebPage', '@id': url, url, name: title, description, inLanguage: 'en-IN', isPartOf: { '@id': `${SITE}/#website` }, about: { '@id': `${SITE}/#business` },
      ...(questions && { mainEntity: questions.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }) },
    ...(path === '/' ? [] : [{ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` }, { '@type': 'ListItem', position: 2, name: crumb, item: url }] }]),
  ];
  return { '@context': 'https://schema.org', '@graph': graph };
}
