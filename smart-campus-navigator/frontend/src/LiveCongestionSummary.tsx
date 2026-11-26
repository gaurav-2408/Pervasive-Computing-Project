import type { LabeledWalkway } from './walkwayLabels';

export default function LiveCongestionSummary({ways, unavailable}: {ways: LabeledWalkway[]; unavailable: boolean}) {
  const measured = ways.filter(way => way.liveCongestionLevel && !way.blocked);
  const rank = {HIGH: 2, MEDIUM: 1, LOW: 0};
  measured.sort((a, b) => rank[b.liveCongestionLevel!] - rank[a.liveCongestionLevel!] || a.label.localeCompare(b.label));
  return <section className="pace-summary" aria-label="Live congestion">
    <h3>Live congestion</h3>
    {unavailable ? <p>Live updates unavailable.</p> : measured.length === 0 ?
      <p>Waiting for pace data from three walkers on the same path.</p> :
      <details><summary>{measured.length} {measured.length === 1 ? 'path' : 'paths'} with recent walking pace · last 2 min</summary>
        <ul>{measured.map(way => <li key={way.id}><span>{way.label} <small>#{way.id}</small></span>
          <strong data-level={way.liveCongestionLevel}>{way.liveCongestionLevel!.toLowerCase()}</strong></li>)}</ul>
      </details>}
  </section>;
}
