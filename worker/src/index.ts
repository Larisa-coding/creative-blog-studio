import { getIdentity } from '../../cursor/identity'
import type { WorkerEnv } from './env'
import { checkWorkersAi, configurationState, generateCover, WorkersAiError } from './workersAi'

const calls = new Map<string, number[]>()

const withinLimit = (caller: string, bucket: string, limit: number, windowMs: number): boolean => {
  const now = Date.now()
  const key = `${bucket}:${caller}`
  const recent = (calls.get(key) ?? []).filter((time) => now - time < windowMs)
  if (recent.length >= limit) {
    calls.set(key, recent)
    return false
  }
  recent.push(now)
  calls.set(key, recent)
  return true
}

export const identifyCaller = async (request: Request): Promise<string | null> => {
  const identity = await getIdentity(request)
  if (!identity.verified || identity.simulated || identity.sub.trim() === '') return null
  return identity.sub
}

const json = (body: unknown, status: number, cors: Headers): Response => {
  const headers = new Headers(cors)
  headers.set('content-type', 'application/json; charset=utf-8')
  headers.set('cache-control', 'no-store')
  return new Response(JSON.stringify(body), { status, headers })
}

const allowedOrigins = (env: WorkerEnv): string[] => {
  const raw = env.CF_ALLOWED_ORIGIN?.trim()
  if (!raw) return ['http://127.0.0.1:5173', 'http://localhost:5173']
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}

const corsHeaders = (request: Request, env: WorkerEnv): Headers => {
  const headers = new Headers()
  const origin = request.headers.get('origin')
  if (origin && allowedOrigins(env).includes(origin)) {
    headers.set('access-control-allow-origin', origin)
    headers.set('vary', 'origin')
  }
  headers.set('access-control-allow-methods', 'GET, POST, OPTIONS')
  headers.set('access-control-allow-headers', 'content-type')
  headers.set('access-control-max-age', '86400')
  return headers
}

const readPrompt = async (request: Request): Promise<string | Response> => {
  const claimed = Number(request.headers.get('content-length') || 0)
  if (claimed > 20_000) return json({ error: 'Слишком большой запрос' }, 413, new Headers())
  const raw = await request.text().catch(() => null)
  if (raw === null) return json({ error: 'Нужен JSON с полем prompt' }, 400, new Headers())
  if (raw.length > 20_000) return json({ error: 'Слишком большой запрос' }, 413, new Headers())
  try {
    const payload = JSON.parse(raw) as { prompt?: unknown }
    if (typeof payload.prompt !== 'string') {
      return json({ error: 'Нужен JSON с полем prompt' }, 400, new Headers())
    }
    return payload.prompt
  } catch {
    return json({ error: 'Нужен JSON с полем prompt' }, 400, new Headers())
  }
}

export const handleRequest = async (
  request: Request,
  env: WorkerEnv,
  fetchImpl: typeof fetch = fetch,
  identify: (request: Request) => Promise<string | null> = identifyCaller,
): Promise<Response> => {
  const cors = corsHeaders(request, env)
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })

  const path = new URL(request.url).pathname.replace(/\/$/, '') || '/'
  const paid =
    (request.method === 'GET' && (path === '/api/ai/health' || path === '/api/ai/status')) ||
    (request.method === 'POST' && path === '/api/ai/covers')
  if (paid) {
    const caller = await identify(request)
    if (!caller) return json({ error: 'Нужен вход' }, 401, cors)
    const limit =
      path === '/api/ai/covers'
        ? withinLimit(caller, 'covers', 3, 60 * 60 * 1000)
        : withinLimit(caller, path, 8, 60_000)
    if (!limit) return json({ error: 'Слишком часто. Подождите.' }, 429, cors)
  }
  try {
    if (request.method === 'GET' && path === '/api/ai/health') {
      return json({ ok: true, ...configurationState(env) }, 200, cors)
    }
    if (request.method === 'GET' && path === '/api/ai/status') {
      const status = await checkWorkersAi(env, fetchImpl)
      return json({ ok: true, model: status.model }, 200, cors)
    }
    if (request.method === 'POST' && path === '/api/ai/covers') {
      const prompt = await readPrompt(request)
      if (prompt instanceof Response) {
        const headers = new Headers(prompt.headers)
        cors.forEach((value, key) => headers.set(key, value))
        return new Response(prompt.body, { status: prompt.status, headers })
      }
      const image = await generateCover(env, prompt, fetchImpl)
      const headers = new Headers(cors)
      headers.set('content-type', image.mediaType)
      headers.set('cache-control', 'no-store')
      headers.set('x-content-type-options', 'nosniff')
      return new Response(image.bytes, { status: 200, headers })
    }
    return json({ error: 'Не найдено' }, 404, cors)
  } catch (error) {
    if (error instanceof WorkersAiError) return json({ error: error.message }, error.status, cors)
    console.error('workers ai request failed')
    return json({ error: 'Не удалось обратиться к Workers AI' }, 502, cors)
  }
}

export default {
  fetch: (request: Request, env: WorkerEnv): Promise<Response> => handleRequest(request, env),
}
