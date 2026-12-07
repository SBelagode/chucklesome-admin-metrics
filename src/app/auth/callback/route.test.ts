import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  query: { select: vi.fn(), eq: vi.fn(), single: vi.fn() },
  client: {
    from: vi.fn(),
    auth: { exchangeCodeForSession: vi.fn(), getUser: vi.fn(), signOut: vi.fn() },
  },
}))
vi.mock('@/utils/supabase/server', () => ({ createClient: async () => mocks.client }))
import { GET } from './route'

const callback = (origin: string, query = '?code=abc') => {
  const url = new URL(`${origin}/auth/callback${query}`)
  const headers: Record<string, string> = { host: url.host }
  if (url.protocol === 'https:') {
    headers['x-forwarded-host'] = url.host
    headers['x-forwarded-proto'] = 'https'
  }
  return GET(new NextRequest(url, { headers }))
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  mocks.client.auth.exchangeCodeForSession.mockResolvedValue({ data: {}, error: null })
  mocks.client.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null })
  mocks.client.from.mockReturnValue(mocks.query)
  mocks.query.select.mockReturnValue(mocks.query)
  mocks.query.eq.mockReturnValue(mocks.query)
  mocks.query.single.mockResolvedValue({ data: { is_superadmin: true }, error: null })
})

describe('/auth/callback', () => {
  it.each([
    ['production', 'https://chucklesome-admin-metrics.vercel.app'],
    ['preview', 'https://chucklesome-admin-metrics-git-main-sohum5.vercel.app'],
    ['commit-specific', 'https://chucklesome-admin-metrics-ybuxjivc1-sohum5.vercel.app'],
    ['local', 'http://localhost:3001'],
  ])('sends a superadmin to /overview on the same %s host', async (_, origin) => {
    const response = await callback(origin)
    expect(mocks.client.auth.exchangeCodeForSession).toHaveBeenCalledTimes(1)
    expect(mocks.client.auth.exchangeCodeForSession).toHaveBeenCalledWith('abc')
    expect(response.headers.get('Location')).toBe(`${origin}/overview`)
  })

  it('keeps blocking non-superadmins, signing them out on the same host', async () => {
    mocks.query.single.mockResolvedValue({ data: { is_superadmin: false }, error: null })
    const origin = 'https://chucklesome-admin-metrics-ybuxjivc1-sohum5.vercel.app'
    const response = await callback(origin)
    expect(response.headers.get('Location'))
      .toBe(`${origin}/?error=${encodeURIComponent('Access denied. Superadmin privileges required.')}`)
    expect(mocks.client.auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('reports a failed code exchange (e.g. missing PKCE verifier) without checking the profile', async () => {
    mocks.client.auth.exchangeCodeForSession.mockResolvedValue({ data: {},
      error: { name: 'AuthPKCECodeVerifierMissingError', code: 'pkce_code_verifier_not_found' } })
    const origin = 'https://chucklesome-admin-metrics.vercel.app'
    const response = await callback(origin)
    expect(response.headers.get('Location')).toMatch(new RegExp(`^${origin}/\\?error=Sign-in`))
    expect(mocks.client.auth.getUser).not.toHaveBeenCalled()
    expect(mocks.client.auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('stays on the same host when no code is provided', async () => {
    const origin = 'https://chucklesome-admin-metrics-git-main-sohum5.vercel.app'
    const response = await callback(origin, '?error=access_denied')
    expect(response.headers.get('Location')).toMatch(new RegExp(`^${origin}/\\?error=No`))
    expect(mocks.client.auth.exchangeCodeForSession).not.toHaveBeenCalled()
  })
})
