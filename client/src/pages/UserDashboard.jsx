// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/useData';
import { ACTIVE, money, priceOf } from '../lib/format';
import { Empty, LoadError, Page, Skeleton, Tally } from '../ui/bits';
import ConfirmEmail from '../ui/ConfirmEmail';
import Install from '../ui/Install';
import { HandoverCode, ShareTracking } from '../ui/Share';
import ParcelCard from '../ui/ParcelCard';

export default function UserDashboard() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useData(`/delivery/user/${user.id}`, { poll: 30000 });
  const list = data || [];
  const active = list.filter((d) => ACTIVE.includes(d.status));
  const done = list.filter((d) => d.status === 'delivered');
  const send = <Link className="btn btn-primary" to="/addtocart">Send a parcel</Link>;
  return (
    <Page title={`Hello, ${user.name.split(' ')[0]}`} intro={active.length ? 'Here is where your parcels are now.' : 'Ready when you are.'} actions={send}>
      <ConfirmEmail />
      <Install />
      <Tally items={[['On the move', active.length], ['Delivered', done.length], ['Spent on deliveries', money(done.reduce((n, d) => n + priceOf(d), 0))]]} />
      {error && !data && <LoadError error={error} retry={reload} />}
      {loading ? <Skeleton /> : data && (active.length ? (
        <section className="ledger">
          <div className="row row-between"><h2>On the move</h2><Link to="/cart">See all deliveries</Link></div>
          {active.slice(0, 5).map((d) => <ParcelCard key={d._id} d={d} track notice={<HandoverCode d={d} />} actions={d.status !== 'returning' && <ShareTracking d={d} kind="primary" />} />)}
        </section>
      ) : (
        <Empty title="No parcels on the move">Book a pickup and follow it from here.</Empty>
      ))}
    </Page>
  );
}
