import { describe, expect, it } from 'vitest'
import { getRequestOrigin } from './request-origin'

const vercel = (host: string) => new Headers({
  host, 'x-forwarded-host': host, 'x-forwarded-proto': 'https',
})

describe('getRequestOrigin', () => {
  it.each([
    ['production alias', 'chucklesome-admin-metrics.vercel.app'],
    ['production team alias', 'chucklesome-admin-metrics-sohum5.vercel.app'],
    ['branch preview', 'chucklesome-admin-metrics-git-main-sohum5.vercel.app'],
    ['commit-specific', 'chucklesome-admin-metrics-ybuxjivc1-sohum5.vercel.app'],
    ['custom domain', 'admin.example.org'],
  ])('keeps the %s host on Vercel', (_, host) => {
    expect(getRequestOrigin(vercel(host))).toBe(`https://${host}`)
  })

  it('keeps localhost:3001 on http, with or without forwarded headers', () => {
    expect(getRequestOrigin(new Headers({ host: 'localhost:3001' }))).toBe('http://localhost:3001')
    expect(getRequestOrigin(new Headers({ host: 'localhost:3001', 'x-forwarded-host': 'localhost:3001',
      'x-forwarded-proto': 'http' }))).toBe('http://localhost:3001')
    expect(getRequestOrigin(new Headers({ host: '127.0.0.1:3001' }))).toBe('http://127.0.0.1:3001')
  })

  it('defaults non-local hosts to https and uses the first forwarded value', () => {
    expect(getRequestOrigin(new Headers({ host: 'admin.example.org' }))).toBe('https://admin.example.org')
    expect(getRequestOrigin(new Headers({ host: 'internal',
      'x-forwarded-host': 'chucklesome-admin-metrics.vercel.app, internal',
      'x-forwarded-proto': 'https,http' }))).toBe('https://chucklesome-admin-metrics.vercel.app')
  })

  it('never invents a fixed or malformed origin', () => {
    for (const host of ['', 'evil.example/path', 'user@evil.example', 'a b', 'host:port']) {
      expect(getRequestOrigin(new Headers(host ? { host } : {}))).toBeNull()
    }
    expect(getRequestOrigin(new Headers())).toBeNull()
  })
})
