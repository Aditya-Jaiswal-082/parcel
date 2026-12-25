// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useData } from '../lib/useData';
import { day, money } from '../lib/format';
import { Empty, LoadError, Page, Skeleton, Tally } from '../ui/bits';

export default function AgentEarnings() {
  const { data: e, error, loading, reload } = useData('/work/earnings', { poll: 30000 });
  return (
    <Page title="My pay" narrow>
      {error && !e && <LoadError error={error} retry={reload} />}
      {loading && <Skeleton rows={2} />}
      {e && (
        <>
          <Tally items={[["Today's pay", money(e.today)], ['Owed to you', money(e.due)], ['Drops today', e.dropsToday], ['Your rating', e.rating ? `${e.rating} / 5` : 'None yet']]} />
          <p className="muted">A route pays {money(e.pay.route)} for up to {e.pay.includedDrops} drops, and {money(e.pay.extraDrop)} for each one after that. A single job pays {money(e.pay.single)}.</p>
          {e.rows.length ? (
            <ul className="agents pay-list">
              {e.rows.map((r) => (
                <li key={r.at + r.label}><div><strong>{r.label}</strong><small>{day(r.at)}, {r.drops} {r.drops === 1 ? 'drop' : 'drops'}</small>{r.ref && <small>UPI reference {r.ref}</small>}</div><div className="pay-end"><b>{money(r.amount)}</b><span className={`paid ${r.paidAt ? 'is-paid' : ''}`}>{r.paidAt ? 'Paid' : 'Not paid yet'}</span></div></li>
              ))}
            </ul>
          ) : <Empty title="Nothing earned yet">Finished routes and jobs are listed here, with a mark once they are paid.</Empty>}
        </>
      )}
    </Page>
  );
}
