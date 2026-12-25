// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useState } from 'react';
import { useData } from '../../lib/useData';
import { dayTime } from '../../lib/format';
import { Empty, LoadError, Page, Skeleton } from '../../ui/bits';
import Search from '../../ui/Search';

export default function Activity() {
  const { data, error, loading, reload } = useData('/admin/audit');
  const [q, setQ] = useState('');
  const shown = (data || []).filter((a) => `${a.adminName} ${a.action}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Page title="Activity" intro="Everything admins have changed. This record can't be edited from the site.">
      <Search value={q} onChange={setQ} placeholder="Search by person or action" />
      {error && !data && <LoadError error={error} retry={reload} />}
      {loading ? <Skeleton /> : data && (shown.length ? (
        <div className="table-card">
          <table><thead><tr><th>When</th><th>Admin</th><th>What they did</th></tr></thead>
            <tbody>{shown.map((a, i) => <tr key={i}><td className="nowrap">{dayTime(a.at)}</td><td>{a.adminName}</td><td className="wide">{a.action}</td></tr>)}</tbody></table>
        </div>
      ) : <Empty title="Nothing recorded">Changes to prices, areas, people and deliveries are listed here.</Empty>)}
    </Page>
  );
}
