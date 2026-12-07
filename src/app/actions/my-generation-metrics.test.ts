import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  query: { select: vi.fn(), eq: vi.fn(), single: vi.fn() },
  client: { from: vi.fn(), rpc: vi.fn(), auth: { getUser: vi.fn() } },
}))
vi.mock('@/utils/supabase/server', () => ({ createClient: async () => mocks.client }))
import { fetchMyGenerationMetrics } from './my-generation-metrics'

const ACCESS_DENIED_MESSAGE = 'Access denied. Superadmin privileges required.'

const days = ['2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23',
  '2026-11-24', '2026-11-25']
const row = {
  jobs_with_captions: 4, nudged_jobs: 1, nudge_usage_percent: 25.0, images_generated: 3,
  images_regenerated: 1, images_regenerated_percent: 33.3,
  daily_jobs: days.map((day, index) => ({ day, jobs: [1, 0, 0, 0, 0, 1, 2][index] })),
}
const latencyRow = { latency_jobs: 13, median_latency_seconds: 131.1, p90_latency_seconds: 297.8 }
const missing = { code: 'PGRST202', message: 'Could not find the function' }
const denied = { code: '42501', message: 'permission denied for function' }

type RpcResult = { data: unknown; error: unknown }
function rpcs({ metrics = { data: [row], error: null } as RpcResult,
  quality = { data: [latencyRow], error: null } as RpcResult } = {}) {
  mocks.client.rpc.mockImplementation(async (name: string) =>
    name === 'get_my_generation_quality_metrics' ? quality : metrics)
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  mocks.client.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } })
  mocks.client.from.mockReturnValue(mocks.query)
  mocks.query.select.mockReturnValue(mocks.query)
  mocks.query.eq.mockReturnValue(mocks.query)
  mocks.query.single.mockResolvedValue({ data: { is_superadmin: true }, error: null })
  rpcs()
})

describe('fetchMyGenerationMetrics', () => {
  it('asks only for the caller’s own metrics, with no arguments, and normalizes them', async () => {
    const result = await fetchMyGenerationMetrics()
    expect(mocks.client.rpc.mock.calls).toEqual(
      [['get_my_generation_metrics'], ['get_my_generation_quality_metrics']])
    expect(result.error).toBeUndefined()
    expect(result.latencyError).toBeUndefined()
    expect(result.metrics).toEqual({
      jobsWithCaptions: 4, nudgedJobs: 1, nudgeUsagePercent: 25, imagesGenerated: 3,
      imagesRegenerated: 1, imagesRegeneratedPercent: 33.3,
      daily: days.map((day, index) => ({ day, jobs: [1, 0, 0, 0, 0, 1, 2][index] })),
    })
    expect(result.latency).toEqual({ jobs: 13, medianSeconds: 131.1, p90Seconds: 297.8 })
    expect(JSON.parse(JSON.stringify(result))).toEqual(result)
  })

  it('returns zeroed metrics for a user with no generations (empty state)', async () => {
    rpcs({ metrics: { data: [], error: null }, quality: { data: [], error: null } })
    const result = await fetchMyGenerationMetrics()
    expect(result.metrics?.jobsWithCaptions).toBe(0)
    expect(result.metrics?.daily).toHaveLength(7)
    expect(result.latency).toEqual({ jobs: 0, medianSeconds: null, p90Seconds: null })
  })

  it('explains a missing migration 034 and hides other error details', async () => {
    rpcs({ metrics: { data: null, error: missing } })
    expect(await fetchMyGenerationMetrics()).toEqual({ metrics: null,
      error: 'Metrics are not set up yet. Apply database migration 034, then reload this page.' })
    rpcs({ metrics: { data: null, error: denied } })
    expect(await fetchMyGenerationMetrics()).toEqual({ metrics: null,
      error: 'We couldn’t load the metrics right now. Please try again.' })
  })

  it('keeps the original metrics when migration 035 is missing or latency fails', async () => {
    rpcs({ quality: { data: null, error: missing } })
    const withoutLatency = await fetchMyGenerationMetrics()
    expect(withoutLatency.metrics?.jobsWithCaptions).toBe(4)
    expect(withoutLatency.error).toBeUndefined()
    expect(withoutLatency.latency).toBeNull()
    expect(withoutLatency.latencyError)
      .toBe('Generation time is not set up yet. Apply database migration 035 to see it.')
    rpcs({ quality: { data: null, error: denied } })
    expect((await fetchMyGenerationMetrics()).latencyError)
      .toBe('We couldn’t load the generation time right now.')
  })

  it.each([
    ['signed-out', null],
    ['anonymous', { id: 'u', is_anonymous: true }],
    ['anonymous-provider', { id: 'u', app_metadata: { provider: 'anonymous' } }],
  ])('blocks %s callers without querying', async (_, user) => {
    mocks.client.auth.getUser.mockResolvedValue({ data: { user } })
    expect(await fetchMyGenerationMetrics()).toEqual({ metrics: null, error: ACCESS_DENIED_MESSAGE })
    expect(mocks.client.rpc).not.toHaveBeenCalled()
  })

  it.each([
    ['a non-superadmin', { data: { is_superadmin: false }, error: null }],
    ['a user without a profile', { data: null, error: { code: 'PGRST116' } }],
  ])('blocks %s without calling the metrics functions', async (_, profile) => {
    mocks.query.single.mockResolvedValue(profile)
    expect(await fetchMyGenerationMetrics()).toEqual({ metrics: null, error: ACCESS_DENIED_MESSAGE })
    expect(mocks.client.from).toHaveBeenCalledWith('profiles')
    expect(mocks.query.eq).toHaveBeenCalledWith('id', 'user-1')
    expect(mocks.client.rpc).not.toHaveBeenCalled()
  })
})
