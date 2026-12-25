// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { Link } from 'react-router-dom';
import { useSite } from '../lib/site';
import { useData } from '../lib/useData';
import { money } from '../lib/format';
import { LoadError, Page, Skeleton } from '../ui/bits';

export default function PriceList() {
  const { site } = useSite();
  const live = useData('/delivery/rates');
  // The build passes in the prices of that day, so the page has them before the server answers
  const r = live.data || site?.prices?.rates;
  const examples = live.data?.examples || site?.prices?.examples || [];
  return (
    <Page title="Parcel delivery prices in Vadodara" narrow intro={r ? `A delivery costs ${money(r.base)} plus ${money(r.perKm)} for each kilometre, for parcels up to 1 kg. You see the exact price before you book, and that is what you pay.` : 'The price depends on the distance and weight. You see the exact amount before you book, and that is what you pay.'}>
      {live.error && !r && <LoadError error={live.error} retry={live.reload} />}
      {!r && !live.error && <Skeleton rows={2} />}
      {examples.length > 0 && (
        <section className="stack"><h2>Example prices</h2>
          <div className="table-card"><table className="price-table"><thead><tr><th>Trip</th><th className="num">Distance</th><th className="num">Up to 1 kg</th></tr></thead><tbody>{examples.map((e) => <tr key={e.from + e.to}><td>{e.from} to {e.to}</td><td className="num">{e.km} km</td><td className="num"><strong>{money(e.total)}</strong></td></tr>)}</tbody></table></div>
        </section>
      )}
      {r && (
        <section className="stack"><h2>What can change the price</h2>
          <div className="table-card"><table className="price-table"><tbody>
            {r.weight.filter((w) => w.charge).map((w) => <tr key={w.id}><td>Weight, {w.label.toLowerCase()}</td><td className="num">+{money(w.charge)}</td></tr>)}
            <tr><td>Express, collected first</td><td className="num">+{r.expressPercent}%</td></tr>
            <tr><td>Fragile handling</td><td className="num">+{money(r.fragile)}</td></tr>
            <tr><td>Signature on delivery</td><td className="num">+{money(r.signature)}</td></tr>
            <tr><td>We pack it for you</td><td className="num">from +{money(Math.min(...r.packaging.map((p) => p.charge)))}</td></tr>
            <tr><td>Both addresses in one building</td><td className="num">-{money(r.sameBuildingDiscount)}</td></tr>
          </tbody></table></div>
        </section>
      )}
      <div className="prose">
        <section><h2>Paying</h2><p>Pay by UPI, in cash to the agent at pickup, or with <Link to="/for-sellers">prepaid drops</Link> if you send often. Agents never ask for more than the price you confirmed.</p></section>
        <section><h2>Is anything free?</h2><p>A second delivery try is free, and so is cancelling before the parcel is collected.</p></section>
      </div>
      <div className="row"><Link className="btn btn-primary" to="/#prices">Check the price for your trip</Link></div>
    </Page>
  );
}
