// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// Shown on the "What you can send" page and while booking. The server enforces the same list.
export const ALLOWED = ['Documents and books', 'Clothes and shoes', 'Gifts, toys and handicrafts', 'Packed food that travels well', 'Small electronics, switched off', 'Household items up to the weight you choose'];
export const WITH_RULES = [
  ['Medicines without a prescription', 'Common shop medicines such as paracetamol or antacids. They must be sealed, in the original pack, and in date. Choose "Medicine" when you book.'],
  ['Prescription medicines', 'You must have a valid prescription in the name of the person receiving them. Send us a photo of it after booking. The office checks it before an agent can collect.'],
  ['Fragile things', 'Glass, cakes and ceramics are fine if packed well. Tick "Fragile" when you book.'],
];
export const NEVER = [
  'Cash, gold, silver, jewellery and gift cards',
  'Alcohol, tobacco, gutka, cigarettes and vapes',
  'Illegal drugs, and controlled medicines such as tramadol, codeine, alprazolam or diazepam, even with a prescription',
  'Medicines that must stay cold, such as insulin',
  'Weapons, ammunition, knives and blades',
  'Firecrackers, petrol, gas cylinders, acid, and anything that burns or explodes',
  'Live animals and wildlife products',
  'Loose liquids that can leak',
  'Passports, bank cards and SIM cards',
  'Stolen, fake or illegal goods of any kind',
];
