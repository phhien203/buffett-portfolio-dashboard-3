import { pie } from 'd3-shape'
import { z } from 'zod'

export const reportSchema = z.object({
  date: z.iso.date(),
  filed: z.iso.date(),
  filingUrl: z.url(),
  companies: z
    .array(
      z.object({ issuer: z.string(), value: z.number().int().nonnegative() }),
    )
    .min(1),
})
export type Report = z.infer<typeof reportSchema>

// 13F reports issuer names rather than sector or ticker. Unmapped issuers
// remain in the denominator and are shown under Unclassified.
const labels = new Map<
  string,
  { name: string; ticker: string; sector: string; color: string }
>()
const group = (
  sector: string,
  color: string,
  issuers: [string, string, string][],
) => {
  for (const [issuer, name, ticker] of issuers)
    labels.set(issuer, { name, ticker, sector, color })
}
group('Financials', '#19695a', [
  ['AMERICAN EXPRESS CO', 'American Express', 'AXP'],
  ['BANK OF AMER CORP', 'Bank of America', 'BAC'],
  ['MOODYS CORP', 'Moody’s', 'MCO'],
  ['CHUBB LIMITED', 'Chubb', 'CB'],
  ['ALLY FINL INC', 'Ally Financial', 'ALLY'],
  ['CAPITAL ONE FINL CORP', 'Capital One', 'COF'],
  ['JEFFERIES FINANCIAL GROUP IN', 'Jefferies', 'JEF'],
])
group('Information technology', '#365da8', [
  ['APPLE INC', 'Apple', 'AAPL'],
  ['VERISIGN INC', 'Verisign', 'VRSN'],
  ['BENDING SPOONS SPA', 'Bending Spoons', 'BSP'],
])
group('Consumer staples', '#a84d2e', [
  ['COCA COLA CO', 'Coca-Cola', 'KO'],
  ['KRAFT HEINZ CO', 'Kraft Heinz', 'KHC'],
  ['KROGER CO', 'Kroger', 'KR'],
])
group('Communication services', '#785497', [
  ['ALPHABET INC', 'Alphabet', 'GOOG / GOOGL'],
  ['SIRIUSXM HOLDINGS INC', 'SiriusXM', 'SIRI'],
  ['LIBERTY LIVE HOLDINGS INC', 'Liberty Live', 'LLYVA / LLYVK'],
  ['NEW YORK TIMES CO MTN BE', 'New York Times', 'NYT'],
])
group('Energy', '#8a6c1a', [
  ['CHEVRON CORPORATION', 'Chevron', 'CVX'],
  ['OCCIDENTAL PETE CORP', 'Occidental Petroleum', 'OXY'],
])
group('Industrials', '#446772', [
  ['DELTA AIR LINES INC', 'Delta Air Lines', 'DAL'],
  ['LOUISIANA PAC CORP', 'Louisiana-Pacific', 'LPX'],
])
group('Health care', '#9c4961', [['DAVITA INC', 'DaVita', 'DVA']])
group('Consumer discretionary', '#4e7338', [
  ['LENNAR CORP', 'Lennar', 'LEN / LEN.B'],
  ['MACYS INC', 'Macy’s', 'M'],
  ['NVR INC', 'NVR', 'NVR'],
  ['D R HORTON INC', 'D.R. Horton', 'DHI'],
])
group('Materials', '#677381', [['NUCOR CORP', 'Nucor', 'NUE']])

export const buildPortfolio = (report: Report) => {
  const companies = report.companies
    .map(({ issuer, value }) => ({
      ...(labels.get(issuer) ?? {
        name: issuer,
        ticker: '',
        sector: 'Unclassified',
        color: '#62636d',
      }),
      value,
    }))
    .toSorted((a, b) => b.value - a.value)
  const groups = new Map<
    string,
    { name: string; color: string; value: number; companies: typeof companies }
  >()
  for (const company of companies) {
    const sector = groups.get(company.sector) ?? {
      name: company.sector,
      color: company.color,
      value: 0,
      companies: [],
    }
    sector.companies.push(company)
    sector.value += company.value
    groups.set(sector.name, sector)
  }
  const ordered = Array.from(groups.values()).toSorted(
    (a, b) => b.value - a.value,
  )
  const sectors = pie<(typeof ordered)[number]>()
    .sortValues(null)
    .value((g) => g.value)(ordered)
    .map((sector) => ({
      ...sector,
      holdings: pie<(typeof companies)[number]>()
        .sortValues(null)
        .value((c) => c.value)
        .startAngle(sector.startAngle)
        .endAngle(sector.endAngle)(sector.data.companies),
    }))
  return {
    sectors,
    total: companies.reduce((sum, c) => sum + c.value, 0),
    companyCount: companies.length,
  }
}
