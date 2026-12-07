import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MetricsDashboard, MetricsDashboardLoading } from './metrics-dashboard'
import { normalizeGenerationMetrics, normalizeLatencyMetrics } from '@/utils/generation-metrics'

vi.mock('@/app/actions/my-generation-metrics', () => ({ fetchMyGenerationMetrics: vi.fn() }))
import MyGenerationMetricsPage from '@/app/(admin)/(menu)/insights/my-generation-metrics/page'

const days = ['2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23',
  '2026-11-24', '2026-11-25']
const row = (overrides: Record<string, unknown> = {}) => ({
  jobs_with_captions: 4, nudged_jobs: 1, nudge_usage_percent: '25.0', images_generated: 3,
  images_regenerated: 1, images_regenerated_percent: '33.3',
  daily_jobs: days.map((day, index) => ({ day, jobs: [1, 0, 0, 0, 0, 1, 2][index] })),
  ...overrides,
})
const latencyRow = { latency_jobs: 13, median_latency_seconds: '131.1', p90_latency_seconds: '297.8' }

type Props = Parameters<typeof MetricsDashboard>[0]
const render = (props: Props) => {
  const html = renderToStaticMarkup(<MetricsDashboard {...props} />)
  const text = html.replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')
  return { html, text }
}

describe('MetricsDashboard', () => {
  it('shows the three KPI cards with values and sample sizes', () => {
    const { html, text } = render({ metrics: normalizeGenerationMetrics(row()) })
    expect(text).toMatch(/Admin Generation Metrics/)
    expect(text).toMatch(/Caption generation performance and usage statistics for the signed-in administrator\. Days are\s+shown in UTC\./)
    expect(html).toMatch(/aria-label="Key metrics" class="grid grid-cols-1 sm:grid-cols-3 gap-4"/)
    expect(text).toMatch(/Jobs with captions4Generations that finished and produced captions/)
    expect(text).toMatch(/Nudge usage25%1 of 4 jobs ran with a nonempty nudge\./)
    expect(text).toMatch(/Images regenerated33\.3%1 of 3 images were generated two or more/)
  })

  it('draws seven labelled days, zero days included, scaled to the maximum', () => {
    const { html, text } = render({ metrics: normalizeGenerationMetrics(row()) })
    expect(text).toMatch(/Generations Over Time/)
    expect([...html.matchAll(/data-day="([^"]+)"/g)].map(m => m[1])).toEqual(days)
    expect([...html.matchAll(/data-day="[^"]+" role="img" aria-label="([^"]+)"/g)].map(m => m[1]))
      .toEqual([
        '1 job on Thursday, November 19, 2026', '0 jobs on Friday, November 20, 2026',
        '0 jobs on Saturday, November 21, 2026', '0 jobs on Sunday, November 22, 2026',
        '0 jobs on Monday, November 23, 2026', '1 job on Tuesday, November 24, 2026',
        '2 jobs on Wednesday, November 25, 2026'])
    expect([...html.matchAll(/data-bar="true"[^>]*style="height:([^"]+)"/g)].map(m => m[1]))
      .toEqual(['50%', '50%', '100%'])
    expect(html).toMatch(/<table class="sr-only">/)
    expect(text).toMatch(/Wednesday, November 25, 20262/)
  })

  it('shows median and P90 latency with sample size after the KPIs', () => {
    const { html, text } = render({ metrics: normalizeGenerationMetrics(row()),
      latency: normalizeLatencyMetrics(latencyRow) })
    expect(html).toMatch(/aria-label="Generation time" class="grid grid-cols-1 sm:grid-cols-2 gap-4"/)
    expect(text).toMatch(/Median generation time2 min 11 sHalf of the measured generations/)
    expect(text).toMatch(/P90 generation time4 min 58 s9 in 10 measured generations/)
    expect(text).toMatch(/Based on 13 jobs with captions/)
    expect(text).not.toMatch(/fewer than 10 jobs/)
    expect(text.indexOf('Images regenerated')).toBeLessThan(text.indexOf('Median generation'))
    expect(text.indexOf('Median generation')).toBeLessThan(text.indexOf('Generations Over Time'))
  })

  it('labels a small latency sample and keeps metrics when 035 is missing', () => {
    const small = render({ metrics: normalizeGenerationMetrics(row()),
      latency: normalizeLatencyMetrics({ latency_jobs: 1, median_latency_seconds: '12',
        p90_latency_seconds: '12' }) })
    expect(small.text).toMatch(/Based on 1 job with captions/)
    expect(small.text).toMatch(/With fewer than 10 jobs, this is close to the slowest one\./)
    const without = render({ metrics: normalizeGenerationMetrics(row()), latency: null,
      latencyError: 'Generation time is not set up yet. Apply database migration 035 to see it.' })
    expect(without.text).toMatch(/Jobs with captions4/)
    expect(without.html).toMatch(/<section aria-label="Generation time"><p role="status"[^>]*>Generation time is not set up yet\. Apply database migration 035/)
    expect(without.text).toMatch(/Generations Over Time/)
  })

  it('shows a friendly empty state without the Funnybone /new link', () => {
    const { html, text } = render({ metrics: normalizeGenerationMetrics(row({
      jobs_with_captions: 0, nudged_jobs: 0, nudge_usage_percent: null, images_generated: 0,
      images_regenerated: 0, images_regenerated_percent: null,
      daily_jobs: days.map(day => ({ day, jobs: 0 })) })),
    latency: normalizeLatencyMetrics({ latency_jobs: 0 }) })
    expect(text).toMatch(/No generations yet/)
    expect(text).toMatch(/Captions are generated in Funnybone; this page only shows results for the signed-in\s+administrator account\./)
    expect(html).not.toMatch(/href="\/new"/)
    expect(html).not.toMatch(/data-day=/)
    expect(html).not.toMatch(/Key metrics/)
    expect(text).not.toMatch(/generation time/i)
  })

  it('shows an error instead of metrics', () => {
    const { html } = render({ metrics: null, error: 'We couldn’t load the metrics right now.' })
    expect(html).toMatch(/<p role="alert"[^>]*>We couldn’t load the metrics right now\.<\/p>/)
    expect(html).not.toMatch(/data-day=/)
    expect(html).not.toMatch(/Key metrics/)
  })

  it('uses the Chucklesome page shell instead of Funnybone’s standalone <main>', () => {
    const { html } = render({ metrics: normalizeGenerationMetrics(row()) })
    expect(html).toMatch(/^<div class="page-shell max-w-5xl"><div class="page-header"><h1 class="page-title">/)
    expect(html).not.toMatch(/<main/)
  })
})

describe('loading state', () => {
  it('renders a loading view with no metrics', () => {
    const html = renderToStaticMarkup(<MetricsDashboardLoading />)
    expect(html).toMatch(/Admin Generation Metrics/)
    expect(html).toMatch(/role="status"[^>]*>Loading generation metrics…/)
    expect(html).toMatch(/data-loading="true"/)
    expect(html).not.toMatch(/data-day=/)
  })

  it('the page shows the loading view until the server action answers', () => {
    const html = renderToStaticMarkup(<MyGenerationMetricsPage />)
    expect(html).toMatch(/Loading generation metrics…/)
    expect(html).not.toMatch(/Key metrics/)
  })
})
