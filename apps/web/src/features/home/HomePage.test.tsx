import { http, HttpResponse } from 'msw/http'
import { expect, it } from 'vite-plus/test'

import { server } from '@/mocks/server'
import { renderWithProviders, screen } from '@/test/render'
import { HomePage } from './HomePage'

it('renders the API reporting period and includes previously unknown issuers', async () => {
  server.use(
    http.get('*/api/holdings', () =>
      HttpResponse.json({
        date: '2027-03-31',
        filed: '2027-05-14',
        filingUrl: 'https://www.sec.gov/',
        companies: [
          { issuer: 'APPLE INC', value: 100 },
          { issuer: 'NEW COMPANY', value: 300 },
        ],
      }),
    ),
  )
  renderWithProviders(<HomePage />)
  expect(
    await screen.findByText(/portfolio research · q1 2027/i),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('option', { name: 'Apple (AAPL)' }),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('button', { name: /Unclassified\s*75%/ }),
  ).toBeInTheDocument()
})
