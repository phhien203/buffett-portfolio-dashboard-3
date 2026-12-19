import { useQuery } from '@tanstack/react-query'
import { arc } from 'd3-shape'
import * as React from 'react'

import { holdingsQueryOptions } from './api/queries'
import { buildPortfolio } from './portfolio'
import type { Report } from './portfolio'

interface Angles {
  startAngle: number
  endAngle: number
}
const ring = (inner: number, outer: number) =>
  arc<Angles>().innerRadius(inner).outerRadius(outer)
const outside = ring(156, 190)
const inside = ring(83, 154)
const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})
const compact = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 2,
})
const percent = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumSignificantDigits: 3,
})

export const HomePage = () => {
  const query = useQuery(holdingsQueryOptions())
  if (!query.data)
    return (
      <main className="mx-auto max-w-5xl px-6 py-10">
        <h1 className="font-serif text-4xl">Berkshire Hathaway holdings</h1>
        {query.isError ? (
          <div role="alert">
            Unable to load SEC holdings.{' '}
            <button type="button" onClick={() => void query.refetch()}>
              Try again
            </button>
          </div>
        ) : (
          <output>Loading the latest SEC filing…</output>
        )}
      </main>
    )
  return <Allocation key={query.data.filingUrl} report={query.data} />
}

const Allocation = ({ report }: { report: Report }) => {
  const { companyCount, sectors, total } = buildPortfolio(report)
  const weight = (value: number) => percent.format(total ? value / total : 0)
  const period = new Date(report.date)
  const [selected, setSelected] = React.useState('')
  const sector = sectors.find(
    (s) =>
      s.data.name === selected ||
      s.holdings.some((c) => c.data.name === selected),
  )
  const holding = sector?.holdings.find((c) => c.data.name === selected)
  const value = holding?.value ?? sector?.value ?? total
  return (
    <main className="mx-auto max-w-5xl px-6 py-10 text-slate-900">
      <p className="text-xs font-bold tracking-widest text-teal-800 uppercase">
        Portfolio research · Q{Math.floor(period.getUTCMonth() / 3) + 1}{' '}
        {period.getUTCFullYear()}
      </p>
      <h1 className="mt-2 font-serif text-4xl">Berkshire Hathaway holdings</h1>
      <p className="mt-3 text-slate-700">
        Reported equity portfolio as of {report.date} · {companyCount} companies
        across {sectors.length} sectors
      </p>
      <section
        className="mt-8 grid items-center gap-8 rounded-xl border border-stone-200 bg-white p-5 sm:p-8 md:grid-cols-2"
        aria-label="Portfolio allocation"
      >
        <figure>
          <svg
            viewBox="-200 -200 400 400"
            role="img"
            aria-label="Portfolio allocation: outer ring shows sectors, inner ring shows companies"
          >
            {sectors.map((s) => (
              <g
                key={s.data.name}
                fill={s.data.color}
                opacity={!sector || sector === s ? 1 : 0.24}
              >
                <path
                  d={outside(s) ?? ''}
                  onPointerUp={() => setSelected(s.data.name)}
                  className="cursor-pointer"
                >
                  <title>
                    {s.data.name}: {weight(s.value)}
                  </title>
                </path>
                {s.holdings.map((h) => (
                  <g
                    key={h.data.name}
                    onPointerUp={() => setSelected(h.data.name)}
                    className="cursor-pointer"
                  >
                    <path
                      d={inside(h) ?? ''}
                      fillOpacity={holding === h ? 1 : 0.76}
                      stroke="white"
                      strokeWidth={Math.min(
                        1,
                        (h.endAngle - h.startAngle) * 50,
                      )}
                    >
                      <title>
                        {h.data.name}: {dollars.format(h.value)} (
                        {weight(h.value)})
                      </title>
                    </path>
                    {h.endAngle - h.startAngle > 0.42 && (
                      <text
                        x={inside.centroid(h)[0]}
                        y={inside.centroid(h)[1]}
                        textAnchor="middle"
                        fill="white"
                        fontSize="10"
                        fontWeight="bold"
                      >
                        {h.data.ticker}
                      </text>
                    )}
                  </g>
                ))}
              </g>
            ))}
            <text y="-8" textAnchor="middle" fontSize="9" letterSpacing="2">
              {selected ? 'SELECTION' : 'PORTFOLIO'}
            </text>
            <text
              y="19"
              textAnchor="middle"
              fontFamily="Georgia, serif"
              fontSize="26"
            >
              {compact.format(value)}
            </text>
          </svg>
          <figcaption className="mt-3 text-center text-sm text-slate-700">
            Outer ring: sectors · Inner ring: companies
            <br />
            Arc angle represents share of reported value.
          </figcaption>
        </figure>
        <div>
          <h2 className="font-serif text-2xl">Explore allocation</h2>
          <label className="mt-4 block text-sm" htmlFor="holding">
            Select a sector or company
          </label>
          <select
            id="holding"
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            className="my-2 w-full rounded border border-slate-400 bg-white p-2"
          >
            <option value="">Entire portfolio</option>
            {sectors.map((s) => (
              <optgroup key={s.data.name} label={s.data.name}>
                <option value={s.data.name}>
                  {s.data.name} — all companies
                </option>
                {s.holdings.map((h) => (
                  <option key={h.data.name} value={h.data.name}>
                    {h.data.name}
                    {h.data.ticker && ` (${h.data.ticker})`}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <p aria-live="polite" className="mb-4 bg-stone-100 p-3 text-sm">
            <strong>{selected || 'Entire portfolio'}</strong> ·{' '}
            {dollars.format(value)} · {weight(value)}
            {holding && ` · ${sector?.data.name}`}
          </p>
          <ul className="space-y-1 text-sm">
            {sectors.map((s) => (
              <li key={s.data.name}>
                <button
                  type="button"
                  className="flex w-full cursor-pointer items-center gap-2 rounded px-1 py-1 hover:bg-stone-100"
                  onClick={() => setSelected(s.data.name)}
                >
                  <span
                    className="size-3 rounded-sm"
                    style={{ background: s.data.color }}
                  />
                  {s.data.name}
                  <span className="ml-auto tabular-nums">
                    {weight(s.value)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <p className="mt-5 text-sm text-slate-700">
        Source:{' '}
        <a className="text-teal-800 underline" href={report.filingUrl}>
          SEC EDGAR · Berkshire Hathaway Form 13F-HR
        </a>
        , filed {report.filed}. Values are quarter-end USD, grouped by issuer
        across managers and share classes. Sector labels are assigned for this
        chart. Cash and wholly owned businesses are outside this filing.
      </p>
    </main>
  )
}
