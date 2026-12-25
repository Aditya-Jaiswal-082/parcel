// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// What we refuse to carry. The booking form explains this; here it is enforced.
const { fail } = require('./areas');

const BANNED = [
  ['cash or valuables', /\b(cash|currency notes?|jewell?ery|gold|silver|diamonds?|bullion|gift cards?|lottery)\b/],
  ['alcohol', /\b(alcohol|beer|whisk(e)?y|vodka|rum|wine|liquor|daru|desi sharab|sharab)\b/],
  ['tobacco or vapes', /\b(tobacco|cigarettes?|cigars?|gutk(h)?a|bidis?|beedis?|hookah|vapes?|e-?cigarettes?|nicotine)\b/],
  ['illegal drugs', /\b(drugs|narcotics?|ganja|weed|cannabis|marijuana|charas|hashish|cocaine|heroin|mdma|lsd|opium|afeem|meth)\b/],
  ['weapons or sharp objects', /\b(guns?|pistols?|rifles?|ammunition|bullets?|knife|knives|swords?|daggers?|blades?|razors?|pepper spray)\b/],
  ['anything flammable or explosive', /\b(fire ?crackers?|crackers? \(diwali\)|fireworks?|explosives?|petrol|diesel|kerosene|lpg|gas cylinders?|acid|thinner|matchbox(es)?|lighters?)\b/],
  ['animals', /\b(live (animals?|birds?|fish)|pupp(y|ies)|kittens?|parrots?|pets?|ivory|animal skins?)\b/],
  ['identity documents or bank cards', /\b(passports?|(credit|debit|atm) cards?|sim cards?)\b/],
];
// Controlled under Indian law. We don't carry these even with a prescription.
const CONTROLLED = /\b(morphine|codeine|tramadol|fentanyl|methadone|buprenorphine|ketamine|alprazolam|diazepam|clonazepam|lorazepam|nitrazepam|zolpidem|methylphenidate|pentazocine|corex|phensedyl|abortion pills?|mifepristone|misoprostol)\b/;
const MEDICINE = /\b(medicines?|medication|antibiotics?|insulin|syrup|capsules?|paracetamol|crocin|dolo|painkillers?|strips? of tablets?|dawai|dawa)\b/;

function checkItems(order) {
  const text = [order.description, order.specialInstructions].join(' ').toLowerCase();
  const stop = (message, field = 'description') => { throw fail(422, message, { [field]: message }); };
  if (CONTROLLED.test(text)) stop("We can't carry controlled medicines, even with a prescription.");
  if (/\b(insulin|vaccines?)\b/.test(text)) stop("We can't keep parcels cold, so we can't carry medicines like this.");
  const banned = BANNED.find(([, words]) => words.test(text));
  if (banned) stop(`We can't carry ${banned[0]}. If that isn't what this is, describe it in different words.`);
  if (order.packageType === 'medicine' && order.medicine === 'none') stop('Say whether the medicine needs a prescription.', 'medicine');
  if (order.packageType !== 'medicine' && MEDICINE.test(text)) stop('Choose "Medicine" as the type, so we can check it properly.', 'packageType');
}

module.exports = { checkItems };
