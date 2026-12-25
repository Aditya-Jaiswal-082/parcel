// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
export const STATUS = {
  pending: { label: 'Finding an agent', step: 0 },
  created: { label: 'Finding an agent', step: 0 },
  assigned: { label: 'Agent assigned', step: 1 },
  picked_up: { label: 'Picked up', step: 2 },
  in_transit: { label: 'On the way', step: 3 },
  retry: { label: 'Trying again', step: 3 },
  returning: { label: 'Being returned', step: -1 },
  returned: { label: 'Returned', step: -1 },
  delivered: { label: 'Delivered', step: 4 },
  cancelled: { label: 'Cancelled', step: -1 },
};
export const STOPS = ['Booked', 'Agent assigned', 'Picked up', 'On the way', 'Delivered'];
export const OPEN = ['pending', 'created'];
export const ACTIVE = ['pending', 'created', 'assigned', 'picked_up', 'in_transit', 'retry', 'returning'];
// After pickup, only the office can stop a delivery
export const CANCELLABLE = ['pending', 'created', 'assigned'];
export const NEXT = {
  assigned: { to: 'picked_up', action: 'Mark picked up' },
  picked_up: { to: 'in_transit', action: 'Start the trip' },
  in_transit: { to: 'delivered', action: 'Mark delivered' },
  retry: { to: 'in_transit', action: 'Try again now' },
  returning: { to: 'returned', action: 'Mark returned' },
};

export const FAILED = { no_answer: 'Nobody answered', wrong_address: 'The address is wrong', refused: 'They refused it' };
export const PAID_BY = { cash: 'Cash at pickup', upi: 'UPI', prepaid: 'Prepaid drop' };
export const MEDICINE = { otc: 'Medicine, no prescription needed', rx: 'Prescription medicine' };

// The city and state are the same for every address, so cards leave them out
export const short = (address) => (address || '').replace(/, Vadodara, Gujarat/, '').replace(/, India$/, '');

export const PROBLEMS = {
  no_answer: 'Nobody answered',
  wrong_address: 'The address is wrong',
  refused: 'The parcel was refused',
  damaged: 'The parcel is damaged',
  delay: 'Running late',
  other: 'Something else',
};

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
export const money = (n) => inr.format(n || 0);
export const priceOf = (d) => d.estimatedPrice ?? d.price ?? 0;

const make = (options) => {
  const f = new Intl.DateTimeFormat('en-IN', options);
  return (v) => {
    const d = new Date(v);
    return v && !Number.isNaN(+d) ? f.format(d) : 'Not set';
  };
};
export const day = make({ day: 'numeric', month: 'short', year: 'numeric' });
export const dayTime = make({ day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export function ago(v) {
  const s = (Date.now() - new Date(v)) / 1000;
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`;
  if (s < 604800) return `${Math.floor(s / 86400)} d ago`;
  return day(v);
}

// Today's date where the person is, as yyyy-mm-dd
export const today = () => new Date().toLocaleDateString('en-CA');
