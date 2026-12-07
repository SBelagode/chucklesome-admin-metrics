// The existing middleware already protects every admin route; this pins that the new
// /insights/my-generation-metrics route gets the same superadmin check.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  query: { select: vi.fn(), eq: vi.fn(), single: vi.fn() },
  client: { from: vi.fn(), auth: { getUser: vi.fn(), signOut: vi.fn() } },
}))
vi.mock('@supabase/ssr', () => ({ createServerClient: () => mocks.client }))
vi.mock('@/utils/supabase/config', () => ({
  MISSING_SUPABASE_CONFIG_MESSAGE: 'missing',
  getSupabaseConfig: () => ({ supabaseUrl: 'https://project.supabase.co', supabaseKey: 'anon' }),
}))
import { updateSession } from './middleware'

const url = 'http://localhost:3001/insights/my-generation-metrics'

beforeEach(() => {
  vi.resetAllMocks()
  mocks.client.from.mockReturnValue(mocks.query)
  mocks.query.select.mockReturnValue(mocks.query)
  mocks.query.eq.mockReturnValue(mocks.query)
})

describe('/insights/my-generation-metrics access', () => {
  it('redirects signed-out visitors to sign in', async () => {
    mocks.client.auth.getUser.mockResolvedValue({ data: { user: null } })
    const response = await updateSession(new NextRequest(url))
    expect(response.headers.get('Location')).toBe('http://localhost:3001/')
  })

  it('signs out and blocks non-superadmins', async () => {
    mocks.client.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } })
    mocks.query.single.mockResolvedValue({ data: { is_superadmin: false }, error: null })
    const response = await updateSession(new NextRequest(url))
    expect(response.headers.get('Location'))
      .toBe('http://localhost:3001/?error=Access%20denied.%20Superadmin%20privileges%20required.')
    expect(mocks.client.auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('lets superadmins through', async () => {
    mocks.client.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } })
    mocks.query.single.mockResolvedValue({ data: { is_superadmin: true }, error: null })
    const response = await updateSession(new NextRequest(url))
    expect(response.headers.get('Location')).toBeNull()
    expect(response.headers.get('x-middleware-next')).toBe('1')
  })
})
