import { describe, expect, it, vi } from 'vitest'

vi.mock('@/app/actions/my-generation-metrics', () => ({ fetchMyGenerationMetrics: vi.fn() }))
import { fetchMyGenerationMetrics } from '@/app/actions/my-generation-metrics'
import { LOAD_FAILED_MESSAGE, loadMyGenerationMetrics } from './load-my-generation-metrics'

describe('loadMyGenerationMetrics', () => {
  it('passes the server action result through unchanged', async () => {
    const result = { metrics: null, error: 'Metrics are not set up yet.' }
    vi.mocked(fetchMyGenerationMetrics).mockResolvedValue(result)
    expect(await loadMyGenerationMetrics()).toBe(result)
  })

  it('turns a failed request into the usual error message', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const load = vi.fn().mockRejectedValue(new Error('network down'))
    expect(await loadMyGenerationMetrics(load)).toEqual({ metrics: null, error: LOAD_FAILED_MESSAGE })
  })
})
