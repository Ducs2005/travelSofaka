import { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, ArrowRight } from 'lucide-react';
import type { Data } from '../shared';
import { date, fmt, normalize, pages, type Kind } from './model';
import { Photo } from './Photo';

export const metrics = ['accounts', 'trips', 'posts', 'comments'] as const;
export function series(data: Data, count: number) {
  const today = new Date();
  const days = Array.from(
    { length: count * 2 },
    (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - count * 2 + 1 + i),
  );
  const index = new Map(days.map((d, i) => [date(+d), i]));
  const totals = metrics.map((key) => {
    const points = days.map(() => 0);
    for (const item of data[key]) {
      const i = index.get(date(item.createdAt));
      if (i !== undefined) points[i]++;
    }
    return points;
  });
  return { days: days.slice(count), totals };
}

function line(values: number[], width: number, height: number, max: number) {
  const step = width / (values.length - 1);
  const y = (v: number) => height - (v * height) / max;
  return values
    .map((v, i) => {
      const x = i * step;
      return i
        ? `C${x - step * 0.58} ${y(values[i - 1])} ${x - step * 0.42} ${y(v)} ${x} ${y(v)}`
        : `M0 ${y(v)}`;
    })
    .join(' ');
}

type Props = { data: Data; stats: ReturnType<typeof series>; go: (key: Kind, term?: string) => void };
export function Overview({ data, stats, go }: Props) {
  const { days, totals } = stats;
  const count = days.length;
  const [hover, setHover] = useState<number>();
  const [muted, setMuted] = useState<number[]>([]);
  const active = [0, 1, 2].filter((i) => !muted.includes(i));
  const max = Math.max(4, Math.ceil(Math.max(...active.flatMap((i) => totals[i].slice(count))) / 4) * 4);
  const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);
  const ranking = new Map<string, number>();
  for (const trip of data.trips) {
    if (trip.createdAt < +days[0] || trip.createdAt > Date.now()) continue;
    for (const location of new Set(trip.destinations.map((x) => x.trim()).filter(Boolean))) {
      const name =
        data.destinations.find((d) => [normalize(d.name), normalize(d.title)].includes(normalize(location)))
          ?.name || location;
      ranking.set(name, (ranking.get(name) || 0) + 1);
    }
  }
  const top = [...ranking].sort((a, b) => b[1] - a[1]).slice(0, 5);
  return (
    <>
      <section className="metrics">
        {metrics.map((key, i) => {
          const [title, Icon] = pages[key];
          const values = totals[i].slice(count);
          const prior = sum(totals[i].slice(0, count));
          const change = prior ? Math.round(((sum(values) - prior) * 100) / prior) : 0;
          const path = line(values, 108, 38, Math.max(1, ...values));
          return (
            <button className={'panel stat c' + i} key={key} onClick={() => go(key)}>
              <span>
                <i>
                  <Icon size={19} />
                </i>
                {title} mới
              </span>
              <strong>{fmt(sum(values))}</strong>
              <small>
                <b className={change < 0 ? 'negative' : ''}>
                  {change < 0 ? <ArrowDownRight /> : <ArrowUpRight />}
                  {prior ? Math.abs(change) + '%' : '—'}
                </b>{' '}
                so với kỳ trước
              </small>
              <svg viewBox="0 -3 108 45" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id={'g' + i} x1="0" x2="0" y1="0" y2="1">
                    <stop stopColor="currentColor" stopOpacity=".24" />
                    <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d={path + ' L108 42H0Z'} fill={`url(#g${i})`} />
                <path d={path} fill="none" stroke="currentColor" strokeWidth="2" />
              </svg>
            </button>
          );
        })}
      </section>
      <section className="graphs">
        <article className="panel">
          <h2>Hoạt động trên ứng dụng</h2>
          <div className="legend">
            {[0, 1, 2].map((i) => (
              <button
                key={i}
                className={'c' + i}
                aria-pressed={active.includes(i)}
                onClick={() =>
                  setMuted(
                    muted.includes(i)
                      ? muted.filter((n) => n !== i)
                      : active.length > 1
                        ? [...muted, i]
                        : muted,
                  )
                }
              >
                <i />
                {pages[metrics[i]][0]}
              </button>
            ))}
          </div>
          <div
            className="chart"
            onPointerLeave={() => setHover(undefined)}
            onPointerMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              setHover(
                Math.min(
                  count - 1,
                  Math.max(0, Math.round(((e.clientX - box.left) / box.width) * (count - 1))),
                ),
              );
            }}
          >
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="gridline" style={{ top: 25 * i + '%' }}>
                <span>{max - (i * max) / 4}</span>
              </div>
            ))}
            <svg viewBox="0 0 600 200" preserveAspectRatio="none">
              <defs>
                <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
                  <stop stopColor="#10b290" stopOpacity=".2" />
                  <stop offset="1" stopColor="#10b290" stopOpacity="0" />
                </linearGradient>
              </defs>
              {active.map((i) => {
                const path = line(totals[i].slice(count), 600, 200, max);
                return (
                  <g key={i} className={'c' + i}>
                    {i === 0 && <path d={path + ' L600 200H0Z'} fill="url(#area)" />}
                    <path
                      d={path}
                      stroke="var(--ink)"
                      fill="none"
                      strokeWidth="2.6"
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                );
              })}
            </svg>
            {days.map(
              (day, i) =>
                ((i % Math.ceil(count / 8) === 0 && (count === 7 || i < count - 2)) || i === count - 1) && (
                  <span className="tick" key={i} style={{ left: (i * 100) / (count - 1) + '%' }}>
                    {day.getDate()}/{day.getMonth() + 1}
                  </span>
                ),
            )}
            {hover !== undefined && days[hover] && (
              <div className="cross" style={{ left: (hover * 100) / (count - 1) + '%' }}>
                <div style={hover > count / 2 ? { right: 8 } : { left: 8 }}>
                  {date(+days[hover])}
                  {active.map((i) => (
                    <p key={i}>
                      {pages[metrics[i]][0]} <b>{totals[i][hover + count]}</b>
                    </p>
                  ))}
                </div>
              </div>
            )}
          </div>
        </article>
        <article className="panel rank">
          <header>
            <h2>Điểm đến nổi bật</h2>
            <button aria-label="Tất cả điểm đến" onClick={() => go('destinations')}>
              <ArrowRight />
            </button>
          </header>
          {!top.length && <p>Chưa có chuyến đi trong kỳ.</p>}
          {top.map(([name, n], i) => (
            <button key={name} onClick={() => go('trips', name)}>
              <Photo src={data.destinations.find((p) => p.name === name)?.image} name={name} />
              <span>
                {name}
                <i style={{ width: (n * 100) / top[0][1] + '%' }} />
              </span>
              <strong>
                {n} <small>chuyến</small>
              </strong>
            </button>
          ))}
        </article>
      </section>
    </>
  );
}
