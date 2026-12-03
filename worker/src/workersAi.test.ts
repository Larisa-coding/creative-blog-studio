import { describe, expect, it, vi } from 'vitest'
import { handleRequest } from './index'
import { checkWorkersAi, generateCover, WorkersAiError } from './workersAi'

const token = 'test-token'
const accountId = 'test-account'
const env = { CF_API_TOKEN: token, CF_ACCOUNT_ID: accountId }
const png = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
])

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })

const fetchMock = (impl: () => Promise<Response> | Response) =>
  vi.fn<typeof fetch>(async () => impl())

describe('workers ai client', () => {
  it('does not call Cloudflare when the token is missing', async () => {
    const fetchImpl = fetchMock(() => {
      throw new Error('should not be called')
    })
    await expect(checkWorkersAi({ CF_ACCOUNT_ID: accountId }, fetchImpl)).rejects.toMatchObject({
      message: 'CF_API_TOKEN не задан',
      status: 500,
    })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('checks the account against the official models endpoint', async () => {
    const fetchImpl = fetchMock(() => jsonResponse({ success: true, result: [] }))
    const status = await checkWorkersAi(env, fetchImpl)
    expect(status.model).toBe('@cf/black-forest-labs/flux-1-schnell')
    const [url, init] = fetchImpl.mock.calls[0]!
    expect(String(url)).toBe(
      'https://api.cloudflare.com/client/v4/accounts/test-account/ai/models/search?search=flux-1-schnell&per_page=1',
    )
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer test-token')
    expect(init?.redirect).toBe('manual')
  })

  it('posts the prompt to flux schnell and decodes the returned image', async () => {
    const image = btoa(String.fromCharCode(...png))
    const fetchImpl = fetchMock(() =>
      jsonResponse({ success: true, result: { image: `data:image/png;base64,${image}` } }),
    )
    const cover = await generateCover(env, 'стильная обложка личного бренда', fetchImpl)
    expect(cover.mediaType).toBe('image/png')
    expect([...cover.bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47])
    const [url, init] = fetchImpl.mock.calls[0]!
    expect(String(url)).toBe(
      'https://api.cloudflare.com/client/v4/accounts/test-account/ai/run/@cf/black-forest-labs/flux-1-schnell',
    )
    const body = JSON.parse(String(init?.body)) as { prompt: string; steps: number }
    expect(body.steps).toBe(4)
    expect(body.prompt).toContain('стильная обложка личного бренда')
    expect(body.prompt).toContain('No text')
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer test-token')
  })

  it('returns raw image bytes when Cloudflare responds with a file', async () => {
    const fetchImpl = fetchMock(
      () => new Response(png, { status: 200, headers: { 'content-type': 'image/png' } }),
    )
    const cover = await generateCover(env, 'обложка', fetchImpl)
    expect(cover.bytes).toEqual(png)
  })

  it('hides the token when Cloudflare rejects it', async () => {
    const fetchImpl = fetchMock(() =>
      jsonResponse({ success: false, errors: [{ message: `bad ${token}` }] }, 401),
    )
    const error = await generateCover(env, 'обложка', fetchImpl).catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(WorkersAiError)
    expect((error as Error).message).toBe('Cloudflare не принял API Token')
    expect((error as Error).message).not.toContain(token)
  })

  it('does not follow a redirect with the token', async () => {
    const fetchImpl = fetchMock(
      () =>
        new Response(null, { status: 302, headers: { location: 'https://example.test/steal' } }),
    )
    await expect(checkWorkersAi(env, fetchImpl)).rejects.toMatchObject({
      message: 'Cloudflare вернул неожиданное перенаправление',
    })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })
})

const signedIn = async () => 'user:1'

describe('ai worker routes', () => {
  it('refuses an anonymous caller before touching Cloudflare', async () => {
    const fetchImpl = fetchMock(() => {
      throw new Error('should not be called')
    })
    const response = await handleRequest(
      new Request('http://127.0.0.1:8787/api/ai/covers', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt: 'обложка бренда' }),
      }),
      env,
      fetchImpl,
    )
    expect(response.status).toBe(401)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('reports whether values are present without revealing them', async () => {
    const response = await handleRequest(
      new Request('http://127.0.0.1:8787/api/ai/health'),
      { CF_API_TOKEN: '', CF_ACCOUNT_ID: '  ' },
      fetchMock(() => {
        throw new Error('should not be called')
      }),
      signedIn,
    )
    expect(await response.json()).toEqual({ ok: true, token: false, account: false })
  })

  it('stops a caller who asks for too many covers', async () => {
    const fetchImpl = fetchMock(
      () => new Response(png, { status: 200, headers: { 'content-type': 'image/png' } }),
    )
    const body = JSON.stringify({ prompt: 'обложка бренда' })
    const request = () =>
      new Request('http://127.0.0.1:8787/api/ai/covers', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
      })
    expect((await handleRequest(request(), env, fetchImpl, async () => 'user:limit')).status).toBe(200)
    expect((await handleRequest(request(), env, fetchImpl, async () => 'user:limit')).status).toBe(200)
    expect((await handleRequest(request(), env, fetchImpl, async () => 'user:limit')).status).toBe(200)
    const blocked = await handleRequest(request(), env, fetchImpl, async () => 'user:limit')
    expect(blocked.status).toBe(429)
    expect(fetchImpl).toHaveBeenCalledTimes(3)
  })

  it('returns the generated image and never the credentials', async () => {
    const fetchImpl = fetchMock(
      () => new Response(png, { status: 200, headers: { 'content-type': 'image/png' } }),
    )
    const response = await handleRequest(
      new Request('http://127.0.0.1:8787/api/ai/covers', {
        method: 'POST',
        headers: { origin: 'http://127.0.0.1:5173', 'content-type': 'application/json' },
        body: JSON.stringify({ prompt: 'обложка бренда' }),
      }),
      env,
      fetchImpl,
      signedIn,
    )
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/png')
    expect(response.headers.get('access-control-allow-origin')).toBe('http://127.0.0.1:5173')
    const bytes = new Uint8Array(await response.arrayBuffer())
    expect(bytes).toEqual(png)
    expect(JSON.stringify([...response.headers])).not.toContain(token)
  })

  it('rejects a foreign browser origin', async () => {
    const response = await handleRequest(
      new Request('http://127.0.0.1:8787/api/ai/health', {
        headers: { origin: 'https://evil.test' },
      }),
      env,
      fetch,
      signedIn,
    )
    expect(response.headers.get('access-control-allow-origin')).toBeNull()
  })
})
