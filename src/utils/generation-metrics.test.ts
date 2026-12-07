// Ported from Funnybone's scripts/metrics-dashboard.test.mjs: the normalizer is unchanged, so
// these assertions are unchanged too.
import { describe, expect, it } from 'vitest'
import {
  formatDuration,
  formatPercent,
  formatUtcDay,
  lastSevenUtcDays,
  normalizeGenerationMetrics,
  normalizeLatencyMetrics,
} from '@/utils/generation-metrics'

const days = ['2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23',
  '2026-11-24', '2026-11-25']
const row = (overrides: Record<string, unknown> = {}) => ({
  jobs_with_captions: 4, nudged_jobs: 1, nudge_usage_percent: '25.0', images_generated: 3,
  images_regenerated: 1, images_regenerated_percent: '33.3',
  daily_jobs: days.map((day, index) => ({ day, jobs: [1, 0, 0, 0, 0, 1, 2][index] })),
  ...overrides,
})

describe('normalizeGenerationMetrics', () => {
  it('turns the database row into typed metrics with seven days', () => {
    const metrics = normalizeGenerationMetrics(row())
    expect(metrics.jobsWithCaptions).toBe(4)
    expect(metrics.nudgedJobs).toBe(1)
    expect(metrics.nudgeUsagePercent).toBe(25)
    expect(metrics.imagesGenerated).toBe(3)
    expect(metrics.imagesRegenerated).toBe(1)
    expect(metrics.imagesRegeneratedPercent).toBe(33.3)
    expect(metrics.daily.map(d => d.day)).toEqual(days)
    expect(metrics.daily.map(d => d.jobs)).toEqual([1, 0, 0, 0, 0, 1, 2])
  })

  it('fills missing days with zero, in UTC, ending today', () => {
    const metrics = normalizeGenerationMetrics(
      row({ daily_jobs: [{ day: '2026-11-24', jobs: 3 }] }), new Date('2026-11-25T23:30:00Z'))
    expect(metrics.daily.map(d => d.day)).toEqual(days)
    expect(metrics.daily.map(d => d.jobs)).toEqual([0, 0, 0, 0, 0, 3, 0])
  })

  it('uses UTC day boundaries regardless of the local timezone', () => {
    expect(lastSevenUtcDays(new Date('2026-11-25T23:59:59.999Z')).at(-1)).toBe('2026-11-25')
    expect(lastSevenUtcDays(new Date('2026-11-26T00:00:00Z')).at(-1)).toBe('2026-11-26')
    expect(lastSevenUtcDays(new Date('2026-11-26T10:00:00+14:00')).at(-1)).toBe('2026-11-25')
    expect(formatUtcDay('2026-11-24'))
      .toEqual({ weekday: 'Tue', date: 'Nov 24', full: 'Tuesday, November 24, 2026' })
  })

  it('never turns malformed or missing values into wrong numbers', () => {
    const metrics = normalizeGenerationMetrics({
      jobs_with_captions: -2, nudged_jobs: 'x', nudge_usage_percent: 140, images_generated: 2.5,
      images_regenerated: 9, images_regenerated_percent: null,
      daily_jobs: [{ day: 'not-a-day', jobs: 4 }, { day: '2026-11-25', jobs: -1 }, null],
    }, new Date('2026-11-25T12:00:00Z'))
    expect(metrics.jobsWithCaptions).toBe(0)
    expect(metrics.nudgeUsagePercent).toBeNull()
    expect(metrics.imagesGenerated).toBe(0)
    expect(metrics.imagesRegenerated).toBe(0)
    expect(metrics.daily).toHaveLength(7)
    expect(metrics.daily.every(d => d.jobs === 0)).toBe(true)
    expect(normalizeGenerationMetrics(null).daily).toHaveLength(7)
    expect([null, 25, 33.3].map(formatPercent)).toEqual(['—', '25%', '33.3%'])
  })
})

describe('normalizeLatencyMetrics', () => {
  it('checks and formats latency rows', () => {
    expect(normalizeLatencyMetrics({ latency_jobs: 13, median_latency_seconds: '131.1',
      p90_latency_seconds: '297.8' })).toEqual({ jobs: 13, medianSeconds: 131.1, p90Seconds: 297.8 })
    expect(normalizeLatencyMetrics({ latency_jobs: 0, median_latency_seconds: null,
      p90_latency_seconds: null })).toEqual({ jobs: 0, medianSeconds: null, p90Seconds: null })
    expect(normalizeLatencyMetrics(null)).toEqual({ jobs: 0, medianSeconds: null, p90Seconds: null })
    for (const bad of [{ median_latency_seconds: '-1' } as Record<string, string>, { median_latency_seconds: 'soon' },
      { median_latency_seconds: '300', p90_latency_seconds: '100' }]) {
      const value = normalizeLatencyMetrics({ latency_jobs: 3, median_latency_seconds: '30',
        p90_latency_seconds: '60', ...bad })
      expect(value.medianSeconds === null || value.p90Seconds === null).toBe(true)
    }
    expect([7.7, 59.4, 60, 120, 131.1, 297.8, null].map(formatDuration))
      .toEqual(['8 s', '59 s', '1 min', '2 min', '2 min 11 s', '4 min 58 s', '—'])
  })
})
