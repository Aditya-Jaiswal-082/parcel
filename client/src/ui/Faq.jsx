// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// Question and answer pairs, readable by search engines even while they are folded
export default function Faq({ items }) {
  return <div className="faq">{items.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>;
}
