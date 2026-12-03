import { afterEach, describe, expect, it, vi } from 'vitest'
import { requestCoverImage } from '@/services/aiCover'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('cover client', () => {
  it('sends only the prompt to our worker', async () => {
    const fetchImpl = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 }))
    vi.stubGlobal('fetch', fetchImpl)
    const blob = await requestCoverImage('обложка')
    expect(blob.size).toBe(3)
    expect(fetchImpl).toHaveBeenCalledWith('/api/ai/covers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: 'обложка' }),
    })
    expect(JSON.stringify(fetchImpl.mock.calls)).not.toMatch(/token|authorization/i)
  })

  it('shows the worker error without inventing an image', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ error: 'Токен не задан' }, { status: 500 })),
    )
    await expect(requestCoverImage('обложка')).rejects.toThrow('Токен не задан')
  })
})
