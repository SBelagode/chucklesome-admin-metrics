// Chucklesome is deployed standalone on Vercel. Every deployment (production, branch preview and
// commit-specific URLs) must stay on its own domain; the original project's rule that sent
// requests to https://admin.crackd.ai must not come back.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import nextConfig from '../next.config'

type Route = { source: string; destination: string }
const vercel = JSON.parse(
  readFileSync(fileURLToPath(new URL('../vercel.json', import.meta.url)), 'utf8'),
) as { redirects?: Route[]; rewrites?: Route[]; routes?: unknown[] }

describe('deployment configuration', () => {
  it('vercel.json sends no request to another site', () => {
    const routes = [...(vercel.redirects ?? []), ...(vercel.rewrites ?? [])]
    expect(routes.filter(route => /^[a-z][a-z0-9+.-]*:/i.test(route.destination))).toEqual([])
    expect(JSON.stringify(vercel)).not.toMatch(/crackd\.ai/)
    expect(vercel.routes).toBeUndefined()
  })

  it('keeps the app’s own redirects, all on the same domain', async () => {
    const redirects = (await nextConfig.redirects?.()) ?? []
    expect(redirects.map(({ source, destination }) => [source, destination])).toEqual([
      ['/sign-in', '/'], ['/forgot-password', '/'], ['/reset-password', '/'],
    ])
  })
})
