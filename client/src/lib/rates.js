// For display and rough estimates only. The server (server/utils/pricing.js) decides what is charged.
export const BASE = 25;
export const PER_KM = 10;
export const MINIMUM = 30;
export const FRAGILE = 25;
export const SIGNATURE = 15;
export const SAME_BUILDING = 10;

export const WEIGHTS = {
  '0-1': { label: 'Up to 1 kg', charge: 0 },
  '1-3': { label: '1 to 3 kg', charge: 20 },
  '3-5': { label: '3 to 5 kg', charge: 40 },
  '5-10': { label: '5 to 10 kg', charge: 80 },
  '10+': { label: 'Over 10 kg', charge: 150 },
};

export const PACKAGING = {
  small: { label: 'Small: documents, cards', charge: 15 },
  medium: { label: 'Medium: books, electronics', charge: 25 },
  large: { label: 'Large: clothing, gifts', charge: 40 },
  'extra-large': { label: 'Extra large: appliances', charge: 60 },
};

export function estimate({ km, weight, express }) {
  const subtotal = BASE + km * PER_KM + WEIGHTS[weight].charge;
  return Math.round(Math.max(MINIMUM, subtotal + (express ? Math.round(subtotal * 0.5) : 0)));
}
