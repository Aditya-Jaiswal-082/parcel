// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/useData';
import { day, dayTime, money, priceOf } from '../lib/format';
import { Button, Empty, FromTo, LoadError, Page, Skeleton } from '../ui/bits';
import { Logo } from '../ui/Nav';

const LINES = [
  ['Starting price', 'baseCharge'], ['Distance', 'distanceCharge'], ['Weight', 'weightCharge'], ['Express', 'urgencyCharge'],
  ['Packing', 'packagingCharge'], ['Fragile handling', 'fragileCharge'], ['Signature on delivery', 'signatureCharge'],
];

export default function Receipt() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data, error, loading, reload } = useData(`/delivery/user/${user.id}`);
  const d = data?.find((x) => x._id === id && x.status === 'delivered');
  const b = d?.pricingBreakdown;
  const delivered = d?.statusUpdates.findLast((u) => u.status === 'delivered');
  return (
    <Page title="Receipt" narrow actions={d && <Button icon={Printer} onClick={() => window.print()}>Print</Button>}>
      {error && !data && <LoadError error={error} retry={reload} />}
      {loading && <Skeleton rows={1} />}
      {data && !d && <Empty title="No receipt here">Receipts are available once a parcel is delivered.</Empty>}
      {d && (
        <article className="receipt">
          <Logo />
          <p className="track-id">{d.trackingId}</p>
          <FromTo from={[d.senderName, d.pickupAddress].filter(Boolean).join(', ')} to={[d.recipientName, d.deliveryAddress].filter(Boolean).join(', ')} />
          <p>Booked {day(d.createdAt)}{delivered && `, delivered ${dayTime(delivered.timestamp)}`}</p>
          <dl className="bill">
            {b && LINES.filter(([, k]) => b[k]).map(([label, k]) => <div key={k}><dt>{label}</dt><dd>{money(b[k])}</dd></div>)}
            {b?.sameBuildingDiscount > 0 && <div><dt>Same building</dt><dd>{money(-b.sameBuildingDiscount)}</dd></div>}
            <div className="bill-total"><dt>Total</dt><dd>{money(priceOf(d))}</dd></div>
          </dl>
        </article>
      )}
    </Page>
  );
}
