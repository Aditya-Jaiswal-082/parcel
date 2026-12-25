// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../../lib/useData';
import { day } from '../../lib/format';
import { Empty, LoadError, Page, Skeleton, Tabs } from '../../ui/bits';
import { Rated } from '../../ui/Stars';

export default function Reviews() {
  const [by, setBy] = useState('customers');
  const { data, error, loading, reload } = useData(`/admin/reviews?by=${by}`);
  return (
    <Page title="Ratings" intro="The two sides are stored separately. Neither side sees who rated them or what was written.">
      <Tabs label="Show" value={by} onChange={setBy} options={[['customers', 'About agents'], ['agents', 'About customers']]} />
      {error && !data && <LoadError error={error} retry={reload} />}
      {loading ? <Skeleton /> : data && (data.length ? (
        <ul className="reviews">{data.map((r) => {
          const [from, about] = by === 'customers' ? [r.customerId, r.agentId] : [r.agentId, r.customerId];
          return <li key={r._id}><Rated stars={r.stars} /><div><strong>{about?.name || 'Deleted account'}</strong>{r.comment && <p>{r.comment}</p>}<small>From {from?.name || 'a deleted account'}, {day(r.at)}{r.deliveryId && <>, <Link to={`/admin/deliveries?id=${r.deliveryId._id}`}>{r.deliveryId.trackingId}</Link></>}</small></div></li>;
        })}</ul>
      ) : <Empty title="No ratings yet">They arrive after deliveries are finished.</Empty>)}
    </Page>
  );
}
