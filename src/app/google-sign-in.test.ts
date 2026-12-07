import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  headers: vi.fn(),
  client: { auth: { signInWithOAuth: vi.fn() } },
}))
vi.mock('next/headers', () => ({ headers: mocks.headers, cookies: vi.fn() }))
vi.mock('@/utils/supabase/server', () => ({ createClient: async () => mocks.client }))
vi.mock('server-only', () => ({}))
vi.mock('@/utils/classify-image-category', () => ({ classifyImageCategory: vi.fn() }))
import { signInWithGoogleAction } from '@/app/actions'

// What a browser POST to the server action carries on Vercel.
const vercel = (host: string) => new Headers({
  host, 'x-forwarded-host': host, 'x-forwarded-proto': 'https', origin: `https://${host}`,
})

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  mocks.client.auth.signInWithOAuth.mockResolvedValue({
    data: { url: 'https://project.supabase.co/auth/v1/authorize?provider=google' }, error: null,
  })
})

describe('signInWithGoogleAction redirectTo', () => {
  it.each([
    ['production', 'chucklesome-admin-metrics.vercel.app'],
    ['preview', 'chucklesome-admin-metrics-git-main-sohum5.vercel.app'],
    ['commit-specific', 'chucklesome-admin-metrics-ybuxjivc1-sohum5.vercel.app'],
  ])('returns to the %s deployment that started sign-in', async (_, host) => {
    mocks.headers.mockResolvedValue(vercel(host))
    expect(await signInWithGoogleAction()).toEqual({
      url: 'https://project.supabase.co/auth/v1/authorize?provider=google',
    })
    expect(mocks.client.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: `https://${host}/auth/callback`, skipBrowserRedirect: true },
    })
  })

  it('keeps local sign-in on http://localhost:3001', async () => {
    mocks.headers.mockResolvedValue(new Headers({ host: 'localhost:3001', origin: 'http://localhost:3001' }))
    await signInWithGoogleAction()
    expect(mocks.client.auth.signInWithOAuth.mock.calls[0][0].options.redirectTo)
      .toBe('http://localhost:3001/auth/callback')
  })

  it('still knows its own origin when the browser sends no Origin header', async () => {
    mocks.headers.mockResolvedValue(new Headers({ host: 'chucklesome-admin-metrics.vercel.app',
      'x-forwarded-proto': 'https' }))
    await signInWithGoogleAction()
    expect(mocks.client.auth.signInWithOAuth.mock.calls[0][0].options.redirectTo)
      .toBe('https://chucklesome-admin-metrics.vercel.app/auth/callback')
  })

  it('refuses to start without a usable host instead of sending a "null" redirect', async () => {
    mocks.headers.mockResolvedValue(new Headers({ origin: 'null' }))
    const result = await signInWithGoogleAction()
    expect(result.error).toMatch(/Could not determine this site's address/)
    expect(mocks.client.auth.signInWithOAuth).not.toHaveBeenCalled()
  })
})
