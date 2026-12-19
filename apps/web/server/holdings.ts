import { XMLParser } from 'fast-xml-parser'
import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { z } from 'zod'

const submissions = 'https://data.sec.gov/submissions/CIK0001067983.json'
const secGet = async (url: string) => {
  const response = await fetch(url, {
    headers: {
      'User-Agent':
        process.env.SEC_USER_AGENT ??
        'PortfolioResearch/1.0 (academic holdings dashboard)',
    },
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw new Error(`SEC returned ${response.status}`)
  return response
}

const recentSchema = z.object({
  form: z.array(z.string()),
  reportDate: z.array(z.string()),
  filingDate: z.array(z.string()),
  accessionNumber: z.array(z.string()),
})
const parser = new XMLParser({
  removeNSPrefix: true,
  parseTagValue: false,
  isArray: (name) => name === 'infoTable',
})
const entry = z.object({
  nameOfIssuer: z.string().min(1),
  value: z.coerce.number().int().nonnegative(),
})
const information = z.object({
  informationTable: z.object({ infoTable: z.array(entry).min(1) }),
})
const cover = z.object({
  edgarSubmission: z.object({
    formData: z.object({
      coverPage: z.object({
        amendmentInfo: z.object({ amendmentType: z.string() }).optional(),
      }),
      summaryPage: z.object({
        tableEntryTotal: z.coerce.number(),
        tableValueTotal: z.coerce.number(),
      }),
    }),
  }),
})

const loadReport = async () => {
  const listing = z
    .object({ filings: z.object({ recent: recentSchema }) })
    .parse(await (await secGet(submissions)).json()).filings.recent
  const filings = listing.form
    .flatMap((form, i) => {
      if (form !== '13F-HR' && form !== '13F-HR/A') return []
      return [
        {
          form,
          date: z.iso.date().parse(listing.reportDate[i]),
          filed: z.iso.date().parse(listing.filingDate[i]),
          accession: z
            .string()
            .regex(/^\d{10}-\d{2}-\d{6}$/)
            .parse(listing.accessionNumber[i]),
        },
      ]
    })
    .toSorted((a, b) =>
      a.date === b.date
        ? a.accession.localeCompare(b.accession)
        : b.date.localeCompare(a.date),
    )
  const latest = filings[0]
  if (!latest) throw new Error('No 13F report found')
  const companies = new Map<string, number>()
  let filingUrl = ''
  let filed = ''
  for (const filing of filings.filter((f) => f.date === latest.date)) {
    const base = `https://www.sec.gov/Archives/edgar/data/1067983/${filing.accession.replaceAll('-', '')}/${filing.accession}`
    const text = await (await secGet(`${base}.txt`)).text()
    const documents = Array.from(
      text.matchAll(/<XML>([\s\S]*?)<\/XML>/gi),
      (match) => parser.parse(match[1] ?? '') as unknown,
    )
    const metadata = cover.parse(documents[0]).edgarSubmission.formData
    const rows = information.parse(documents[1]).informationTable.infoTable
    if (
      rows.length !== metadata.summaryPage.tableEntryTotal ||
      rows.reduce((sum, row) => sum + row.value, 0) !==
        metadata.summaryPage.tableValueTotal
    )
      throw new Error('13F totals do not reconcile')
    const amendment = metadata.coverPage.amendmentInfo?.amendmentType
    if (filing.form === '13F-HR' || amendment === 'RESTATEMENT')
      companies.clear()
    else if (amendment !== 'NEW HOLDINGS' || companies.size === 0)
      throw new Error('Unsupported 13F amendment')
    for (const row of rows)
      companies.set(
        row.nameOfIssuer,
        (companies.get(row.nameOfIssuer) ?? 0) + row.value,
      )
    filingUrl = `${base}-index.htm`
    filed = filing.filed
  }
  return {
    date: latest.date,
    filed,
    filingUrl,
    companies: Array.from(companies, ([issuer, value]) => ({ issuer, value })),
  }
}

let pending: ReturnType<typeof loadReport> | undefined
let expires = 0
const currentReport = () => {
  if (!pending || Date.now() >= expires) {
    expires = Infinity
    pending = loadReport().then(
      (report) => {
        expires = Date.now() + 60 * 60 * 1000
        return report
      },
      (error: unknown) => {
        pending = undefined
        throw error
      },
    )
  }
  return pending
}

export const holdingsApi = async (
  req: IncomingMessage,
  res: ServerResponse,
) => {
  res.setHeader('Content-Type', 'application/json')
  if (req.method !== 'GET') {
    res.writeHead(405, { Allow: 'GET' }).end('{}')
    return
  }
  try {
    const report = await currentReport()
    res.end(JSON.stringify(report))
  } catch (error) {
    console.error('SEC holdings request failed:', error)
    res
      .writeHead(502)
      .end(JSON.stringify({ message: 'Unable to load the latest SEC filing.' }))
  }
}

if (import.meta.main) {
  createServer((req, res) => {
    if (req.url?.split('?')[0] === '/api/holdings') void holdingsApi(req, res)
    else res.writeHead(404).end()
  }).listen(Number(process.env.PORT ?? 3000))
}
