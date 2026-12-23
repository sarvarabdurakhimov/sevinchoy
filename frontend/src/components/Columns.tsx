"use client";

import { useEffect, useRef, useState } from "react";

export interface Series { name: string; color: string; values: (number | null)[] }

/** Ustunli diagramma: bitta o'q, legenda (2+ qator), ustiga borilganda/fokusda qiymatlar. */
export default function Columns({ title, labels, series, format, tick, max }: {
  title: string; labels: string[]; series: Series[]; format: (n: number) => string; tick: (n: number) => string; max?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(600);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    if (!box.current) return;
    const o = new ResizeObserver(([e]) => setW(Math.max(260, e.contentRect.width)));
    o.observe(box.current);
    return () => o.disconnect();
  }, []);

  const H = 220, L = 46, B = 24, T = 10;
  const peak = max ?? Math.max(1, ...series.flatMap((s) => s.values.map((v) => v ?? 0)));
  // Yaxlit bo'linma: 1, 2, 2.5, 5 × 10ⁿ
  const raw = peak / 4, p10 = 10 ** Math.floor(Math.log10(raw));
  const step = max ? max / 4 : Math.max(1, ([1, 2, 2.5, 5, 10].find((m) => m * p10 >= raw) ?? 10) * p10);
  const top = max ?? Math.ceil(peak / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const y = (v: number) => T + (H - T - B) * (1 - v / top);
  const band = (W - L) / labels.length;
  const bw = Math.min(24, (band * 0.7 - 2 * (series.length - 1)) / series.length);
  const every = Math.ceil(34 / band);
  const column = (x: number, v: number) => {
    const h = y(0) - y(v), r = Math.min(4, h, bw / 2);
    return `M${x},${y(0)}v${-(h - r)}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}v${h - r}z`;
  };

  return (
    <div>
      {series.length > 1 && (
        <div className="mb-2 flex gap-4 text-xs text-slate-600">
          {series.map((s) => <span key={s.name} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />{s.name}</span>)}
        </div>
      )}
      <div ref={box} className="relative" onMouseLeave={() => setHover(null)}>
        <svg width="100%" height={H} role="group" aria-label={title}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W} y1={y(t)} y2={y(t)} stroke="#e7e7e7" />
              <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#666">{tick(t)}</text>
            </g>
          ))}
          {labels.map((l, i) => {
            const x0 = L + band * i + (band - (bw * series.length + 2 * (series.length - 1))) / 2;
            return (
              <g key={i} tabIndex={0} role="img" onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} onClick={() => setHover(i)}
                aria-label={`${l}: ${series.map((s) => `${s.name} ${s.values[i] == null ? "—" : format(s.values[i]!)}`).join(", ")}`} className="outline-none">
                <rect x={L + band * i} y={T} width={band} height={H - T} fill={hover === i ? "#0f172a" : "transparent"} fillOpacity={0.05} />
                {series.map((s, k) => (s.values[i] ? <path key={k} d={column(x0 + k * (bw + 2), s.values[i]!)} fill={s.color} /> : null))}
                {(labels.length - 1 - i) % every === 0 && <text x={L + band * (i + 0.5)} y={H - 7} textAnchor="middle" fontSize={11} fill="#666">{l}</text>}
              </g>
            );
          })}
        </svg>
        {hover !== null && (
          <div className="pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md"
            style={hover < labels.length / 2 ? { left: L + band * (hover + 1) + 4 } : { right: W - (L + band * hover) + 4 }}>
            <div className="mb-1 font-medium">{labels[hover]}</div>
            {series.map((s) => (
              <div key={s.name} className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm" style={{ background: s.color }} />{s.name}: <b className="font-medium">{s.values[hover] == null ? "—" : format(s.values[hover]!)}</b></div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
