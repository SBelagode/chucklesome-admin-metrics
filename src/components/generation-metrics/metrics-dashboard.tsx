// Moved from Funnybone's src/components/metrics-dashboard.tsx. Only the page wrapper, header
// classes, empty-state link and loading view were adapted to Chucklesome's admin UI; the cards,
// chart, sample sizes and messages are unchanged.
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  formatDuration,
  formatPercent,
  formatUtcDay,
  type GenerationMetrics,
  type LatencyMetrics,
} from '@/utils/generation-metrics'

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

function KpiCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-2">
        <CardDescription className="text-sm font-medium">{label}</CardDescription>
        <CardTitle className="text-3xl sm:text-4xl tabular-nums">{value}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-xs sm:text-sm text-muted-foreground">{detail}</p>
      </CardContent>
    </Card>
  )
}

function GenerationsChart({ daily }: { daily: GenerationMetrics['daily'] }) {
  const max = Math.max(1, ...daily.map(entry => entry.jobs))
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg sm:text-xl">Generations Over Time</CardTitle>
        <CardDescription>Jobs with captions per day, last 7 days (UTC).</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="relative">
          <div className="flex items-end justify-between text-xs text-muted-foreground mb-1">
            <span className="tabular-nums">{max}</span>
          </div>
          {/* Recessive top gridline at the maximum; bars rise from the baseline. */}
          <div
            className="relative flex h-48 items-end gap-0.5 sm:gap-2 border-b border-border
                       border-t border-t-border/40"
          >
            {daily.map(entry => {
              const { full } = formatUtcDay(entry.day)
              const height = (entry.jobs / max) * 100
              const label = `${plural(entry.jobs, 'job')} on ${full}`
              return (
                <div
                  key={entry.day}
                  data-day={entry.day}
                  role="img"
                  aria-label={label}
                  tabIndex={0}
                  className="group relative flex h-full flex-1 items-end justify-center rounded
                             outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {entry.jobs > 0 && (
                    <div
                      data-bar
                      className="w-full max-w-10 rounded-t bg-primary"
                      style={{ height: `${height}%` }}
                    />
                  )}
                  <span
                    className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1
                               -translate-x-1/2 whitespace-nowrap rounded-md border bg-popover
                               px-2 py-1 text-xs text-popover-foreground shadow-sm opacity-0
                               transition-opacity group-hover:opacity-100
                               group-focus-visible:opacity-100"
                    aria-hidden="true"
                  >
                    {label}
                  </span>
                </div>
              )
            })}
          </div>
          <div className="mt-2 flex gap-0.5 sm:gap-2">
            {daily.map(entry => {
              const { weekday, date } = formatUtcDay(entry.day)
              return (
                <div key={entry.day} className="flex-1 text-center text-[10px] sm:text-xs
                  text-muted-foreground leading-tight">
                  <div>{weekday}</div>
                  <div>{date}</div>
                </div>
              )
            })}
          </div>
        </div>
        <table className="sr-only">
          <caption>Jobs with captions per day, last 7 days (UTC)</caption>
          <thead>
            <tr><th scope="col">Day (UTC)</th><th scope="col">Jobs with captions</th></tr>
          </thead>
          <tbody>
            {daily.map(entry => (
              <tr key={entry.day}>
                <td>{formatUtcDay(entry.day).full}</td>
                <td>{entry.jobs}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  )
}

// Median and P90 generation time. Shown separately, so the original metrics still appear when
// migration 035 has not been applied.
function LatencyCards({ latency, error }: { latency?: LatencyMetrics | null; error?: string }) {
  if (error) {
    return (
      <section aria-label="Generation time">
        <p role="status" className="text-sm text-muted-foreground">{error}</p>
      </section>
    )
  }
  if (!latency) return null
  const basis = `Based on ${plural(latency.jobs, 'job')} with captions, from start until the last `
    + 'humor flavor finished.'
  return (
    <section aria-label="Generation time" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <KpiCard
        label="Median generation time"
        value={formatDuration(latency.medianSeconds)}
        detail={`Half of the measured generations finished faster than this. ${basis}`}
      />
      <KpiCard
        label="P90 generation time"
        value={formatDuration(latency.p90Seconds)}
        detail={`9 in 10 measured generations finished within this time. ${basis}`
          + (latency.jobs > 0 && latency.jobs < 10
            ? ' With fewer than 10 jobs, this is close to the slowest one.' : '')}
      />
    </section>
  )
}

function DashboardHeader() {
  return (
    <div className="page-header">
      <h1 className="page-title">Admin Generation Metrics</h1>
      <p className="page-subtitle">
        Caption generation performance and usage statistics for the signed-in administrator. Days are
        shown in UTC.
      </p>
    </div>
  )
}

// Shown while the server action loads; Funnybone rendered on the server and had no loading state.
export function MetricsDashboardLoading() {
  return (
    <div className="page-shell max-w-5xl">
      <DashboardHeader />
      <p role="status" className="sr-only">Loading generation metrics…</p>
      <div data-loading aria-hidden="true" className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[0, 1, 2].map(index => <Skeleton key={index} className="h-36 rounded-lg" />)}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[0, 1].map(index => <Skeleton key={index} className="h-36 rounded-lg" />)}
        </div>
        <Skeleton className="h-72 rounded-lg" />
      </div>
    </div>
  )
}

export function MetricsDashboard({
  metrics,
  error,
  latency,
  latencyError,
}: {
  metrics: GenerationMetrics | null
  error?: string
  latency?: LatencyMetrics | null
  latencyError?: string
}) {
  const empty = !error && metrics !== null && metrics.jobsWithCaptions === 0
  return (
    <div className="page-shell max-w-5xl">
      <DashboardHeader />

      {error && (
        <Card>
          <CardContent className="pt-6">
            <p role="alert" className="text-sm text-muted-foreground">{error}</p>
          </CardContent>
        </Card>
      )}

      {empty && (
        <Card>
          <CardContent className="pt-6 text-center space-y-3">
            <p className="font-medium">No generations yet</p>
            <p className="text-sm text-muted-foreground">
              Metrics will appear here once captions are generated for an image.
            </p>
            {/* Funnybone linked to its /new page. Chucklesome has no equivalent: only jobs
                generated in Funnybone are counted (migration 034's "local jobs"). */}
            <p data-empty-hint className="text-sm text-muted-foreground">
              Captions are generated in Funnybone; this page only shows results for the signed-in
              administrator account.
            </p>
          </CardContent>
        </Card>
      )}

      {!error && metrics && !empty && (
        <>
          <section aria-label="Key metrics" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <KpiCard
              label="Jobs with captions"
              value={String(metrics.jobsWithCaptions)}
              detail={'Generations that finished and produced captions, including partly '
                + 'successful ones.'}
            />
            <KpiCard
              label="Nudge usage"
              value={formatPercent(metrics.nudgeUsagePercent)}
              detail={`${metrics.nudgedJobs} of ${plural(metrics.jobsWithCaptions, 'job')} `
                + 'ran with a nonempty nudge.'}
            />
            <KpiCard
              label="Images regenerated"
              value={formatPercent(metrics.imagesRegeneratedPercent)}
              detail={`${metrics.imagesRegenerated} of ${plural(metrics.imagesGenerated, 'image')} `
                + 'were generated two or more times.'}
            />
          </section>
          <LatencyCards latency={latency} error={latencyError} />
          <GenerationsChart daily={metrics.daily} />
        </>
      )}
    </div>
  )
}
