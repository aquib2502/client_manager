"use client";

/**
 * Hand-drawn SVG charts. No chart library: nothing extra to download, and they render
 * instantly. Every chart takes live data from the API; hover shows exact values.
 */
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** Width of the chart's box in CSS pixels, so text and bars stay true size at any width. */
function useWidth(fallback = 600) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = Math.round(entries[0]?.contentRect.width ?? 0);
      if (w > 0) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, W: width || fallback };
}

/** Show every n-th label so they never collide (about 38px per label). */
const labelEvery = (count: number, width: number) => Math.max(1, Math.ceil((count * 38) / width));
/** Thinned labels, always keeping the highlighted one and dropping any that would touch it. */
const showLabel = (i: number, every: number, highlight?: number) =>
  i === highlight ||
  (i % every === 0 && (highlight === undefined || Math.abs(i - highlight) >= every));

const NAVY = "var(--c-chrome)";
const ORANGE = "var(--c-chart-orange)";

/** Smooth path through points (monotone-ish cubic). */
function smooth(pts: [number, number][]): string {
  return pts
    .map(([x, y], i) => {
      if (i === 0) return `M${x},${y}`;
      const [px, py] = pts[i - 1]!;
      const cx = (px + x) / 2;
      return `C${cx},${py} ${cx},${y} ${x},${y}`;
    })
    .join(" ");
}

function niceMax(v: number): number {
  if (v <= 0) return 4;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

function Tooltip({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <div
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-chrome px-2.5 py-1.5 text-xs whitespace-nowrap text-white shadow-[var(--shadow-float)]"
      style={{ left: `${x}%`, top: `calc(${y}% - 10px)` }}
    >
      {children}
    </div>
  );
}

/** Tiny area line for KPI cards. */
export function Sparkline({
  values,
  color = ORANGE,
  height = 40,
}: {
  values: number[];
  color?: string;
  height?: number;
}) {
  const id = useId();
  const W = 120;
  const max = Math.max(1, ...values);
  const step = W / Math.max(1, values.length - 1);
  const pts = values.map((v, i) => [i * step, height - 3 - (v / max) * (height - 8)] as [number, number]);
  const line = smooth(pts);
  return (
    <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="h-10 w-full" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.35" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${W},${height} L0,${height} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Area chart with gridlines, month labels and a hover readout. */
export function AreaChart({
  data,
  color = ORANGE,
  height = 220,
  format = String,
  highlight,
}: {
  data: { label: string; value: number; note?: string }[];
  color?: string;
  height?: number;
  format?: (v: number) => string;
  /** Index drawn as "now" (dashed guide). */
  highlight?: number;
}) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const { ref, W } = useWidth();
  const H = height;
  const pad = { t: 12, b: 26, l: 6, r: 6 };
  const every = labelEvery(data.length, W);
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const step = (W - pad.l - pad.r) / Math.max(1, data.length - 1);
  const x = (i: number) => pad.l + i * step;
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const pts = data.map((d, i) => [x(i), y(d.value)] as [number, number]);
  const line = smooth(pts);
  const h = hover !== null ? data[hover] : null;
  return (
    <div ref={ref} className="relative" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full overflow-visible" role="img" aria-label="Chart">
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.32" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <line
            key={f}
            x1="0"
            x2={W}
            y1={y(max * f)}
            y2={y(max * f)}
            stroke="var(--c-line)"
            strokeDasharray={f === 0 ? undefined : "3 5"}
          />
        ))}
        {highlight !== undefined && (
          <line
            x1={x(highlight)}
            x2={x(highlight)}
            y1={pad.t}
            y2={H - pad.b}
            stroke={NAVY}
            strokeOpacity="0.35"
            strokeDasharray="4 4"
          />
        )}
        <path d={`${line} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#${id})`} className="[animation:fade-in_800ms_ease_both]" />
        <path
          d={line}
          fill="none"
          stroke={color}
          strokeWidth="3"
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray="1"
          className="[animation:draw_1.2s_cubic-bezier(0.16,1,0.3,1)_both]"
        />
        {data.map((d, i) =>
          showLabel(i, every, highlight) ? (
            <text
              key={i}
              x={x(i)}
              y={H - 6}
              textAnchor={i === 0 ? "start" : i === data.length - 1 ? "end" : "middle"}
              className={`text-[11px] ${i === highlight ? "fill-ink font-bold" : "fill-[var(--c-subtle)]"}`}
            >
              {d.label}
            </text>
          ) : null,
        )}
        {h && hover !== null && (
          <>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke={color} strokeOpacity="0.5" />
            <circle cx={x(hover)} cy={y(h.value)} r="6" fill="#fff" stroke={color} strokeWidth="3" />
          </>
        )}
        {data.map((_, i) => (
          <rect
            key={i}
            x={x(i) - step / 2}
            y={0}
            width={step}
            height={H}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onTouchStart={() => setHover(i)}
          />
        ))}
      </svg>
      {h && hover !== null && (
        <Tooltip x={(x(hover) / W) * 100} y={(y(h.value) / H) * 100}>
          <span className="font-bold">{format(h.value)}</span>
          <span className="text-white/70"> · {h.note ?? h.label}</span>
        </Tooltip>
      )}
    </div>
  );
}

/** Vertical bars with a hover readout. */
export function BarChart({
  data,
  color = NAVY,
  accent = ORANGE,
  height = 200,
  format = String,
  highlight,
}: {
  data: { label: string; value: number; note?: string }[];
  color?: string;
  accent?: string;
  height?: number;
  format?: (v: number) => string;
  highlight?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const { ref, W } = useWidth();
  const H = height;
  const pad = { t: 12, b: 26 };
  const every = labelEvery(data.length, W);
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const slot = W / data.length;
  const bw = Math.min(34, slot * 0.58);
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const h = hover !== null ? data[hover] : null;
  return (
    <div ref={ref} className="relative" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full overflow-visible" role="img" aria-label="Chart">
        {[0, 0.5, 1].map((f) => (
          <line
            key={f}
            x1="0"
            x2={W}
            y1={y(max * f)}
            y2={y(max * f)}
            stroke="var(--c-line)"
            strokeDasharray={f === 0 ? undefined : "3 5"}
          />
        ))}
        {data.map((d, i) => {
          const cx = slot * i + slot / 2;
          const top = y(d.value);
          const barH = Math.max(d.value > 0 ? 3 : 0, y(0) - top);
          const active = i === hover || i === highlight;
          return (
            <g key={i} onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(i)}>
              <rect x={slot * i} y={0} width={slot} height={H} fill="transparent" />
              <rect
                x={cx - bw / 2}
                y={y(0) - barH}
                width={bw}
                height={barH}
                rx="6"
                fill={active ? accent : color}
                fillOpacity={hover !== null && !active ? 0.55 : 1}
                className="origin-bottom transition-[fill,fill-opacity] duration-200 [animation:grow-y_700ms_cubic-bezier(0.16,1,0.3,1)_both] [transform-box:fill-box]"
                style={{ animationDelay: `${i * 35}ms` }}
              />
              {(showLabel(i, every, highlight)) && (
                <text
                  x={cx}
                  y={H - 6}
                  textAnchor="middle"
                  className={`text-[11px] ${i === highlight ? "fill-ink font-bold" : "fill-[var(--c-subtle)]"}`}
                >
                  {d.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {h && hover !== null && (
        <Tooltip x={((slot * hover + slot / 2) / W) * 100} y={(y(h.value) / H) * 100}>
          <span className="font-bold">{format(h.value)}</span>
          <span className="text-white/70"> · {h.note ?? h.label}</span>
        </Tooltip>
      )}
    </div>
  );
}

export interface Slice {
  label: string;
  value: number;
  color: string;
}

/** Donut; hovering a slice or its legend row shows that slice in the middle. */
export function Donut({ slices, center, caption }: { slices: Slice[]; center: string; caption: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const sum = slices.reduce((a, s) => a + s.value, 0);
  const R = 40;
  const C = 2 * Math.PI * R;
  let offset = 0;
  const h = hover !== null ? slices[hover] : null;
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative size-44 shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
          <circle cx="50" cy="50" r={R} fill="none" stroke="var(--c-surface-2)" strokeWidth="14" />
          {sum > 0 &&
            slices.map((s, i) => {
              const len = (s.value / sum) * C;
              const el = (
                <circle
                  key={s.label}
                  cx="50"
                  cy="50"
                  r={R}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={hover === i ? 18 : 14}
                  strokeDasharray={`${Math.max(0, len - 0.6)} ${C - Math.max(0, len - 0.6)}`}
                  strokeDashoffset={-offset}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  className="cursor-pointer transition-[stroke-width] duration-200 [animation:fade-in_700ms_ease_both]"
                />
              );
              offset += len;
              return el;
            })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-3xl leading-none font-black text-ink tabular-nums">
              {h ? h.value : center}
            </p>
            <p className="mt-1 text-xs font-bold text-muted">{h ? h.label : caption}</p>
          </div>
        </div>
      </div>
      <ul className="w-full space-y-1 text-sm">
        {slices.map((s, i) => (
          <li
            key={s.label}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            className={`flex cursor-default items-center gap-3 rounded-lg px-2 py-1.5 transition-colors ${hover === i ? "bg-surface-2" : ""}`}
          >
            <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: s.color }} />
            <span className="flex-1 text-muted">{s.label}</span>
            <span className="font-bold text-ink tabular-nums">{s.value}</span>
            <span className="w-10 text-right text-xs text-subtle tabular-nums">
              {sum > 0 ? `${Math.round((s.value / sum) * 100)}%` : "0%"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Ring gauge for a share (0..1). */
export function Gauge({
  value,
  label,
  color = ORANGE,
  size = 120,
}: {
  value: number;
  label: string;
  color?: string;
  size?: number;
}) {
  const R = 42;
  const C = 2 * Math.PI * R;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={R} fill="none" stroke="var(--c-surface-2)" strokeWidth="10" />
        <circle
          cx="50"
          cy="50"
          r={R}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${v * C} ${C}`}
          className="[animation:fade-in_800ms_ease_both]"
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="text-2xl leading-none font-black text-ink tabular-nums">{Math.round(v * 100)}%</p>
          <p className="mt-0.5 text-[11px] font-bold text-muted">{label}</p>
        </div>
      </div>
    </div>
  );
}

/** Ranked horizontal bars (e.g. top insurers). */
export function RankBars({
  items,
  format = String,
}: {
  items: { label: string; value: number; sub?: string }[];
  format?: (v: number) => string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-3.5">
      {items.map((it, i) => (
        <li key={it.label} className="group">
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span className="grid size-5 shrink-0 place-items-center rounded-md bg-surface-2 text-[11px] font-black text-muted">
                {i + 1}
              </span>
              <span className="truncate text-ink">{it.label}</span>
            </span>
            <span className="shrink-0 font-bold text-ink tabular-nums">
              {format(it.value)}
              {it.sub && <span className="ml-1.5 text-xs font-normal text-subtle">{it.sub}</span>}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full origin-left rounded-full bg-[linear-gradient(90deg,var(--c-chrome),#4b4a8a)] transition-[filter] group-hover:brightness-125 [animation:grow_900ms_cubic-bezier(0.16,1,0.3,1)_both]"
              style={{ width: `${(it.value / max) * 100}%`, animationDelay: `${i * 60}ms` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
