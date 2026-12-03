import { requireIdentity } from '../../../cursor/identity'

const recentCalls = new Map<string, number[]>()

const allowed = (caller: string): boolean => {
  const now = Date.now()
  const calls = (recentCalls.get(caller) ?? []).filter((time) => now - time < 60_000)
  if (calls.length >= 6) return false
  calls.push(now)
  recentCalls.set(caller, calls)
  return true
}

const json = (body: unknown, status = 200): Response =>
  Response.json(body, { status, headers: { 'cache-control': 'private, no-store' } })

export async function GET(request: Request): Promise<Response> {
  const identity = await requireIdentity(request)
  if (identity instanceof Response) return identity
  if (!allowed(identity.sub)) return json({ ok: false, error: 'Слишком часто. Подождите минуту.' }, 429)

  const token = process.env.CF_API_TOKEN?.trim() ?? ''
  const accountId = process.env.CF_ACCOUNT_ID?.trim() ?? ''
  if (!token || !accountId) {
    return json({ ok: false, configured: false, error: 'На этом сервере секрет Cloudflare ещё не подставлен' })
  }

  try {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/models/search?search=flux-1-schnell&per_page=1`,
      {
        headers: { authorization: `Bearer ${token}` },
        redirect: 'manual',
        signal: AbortSignal.timeout(15_000),
      },
    )
    if (response.status >= 300 && response.status < 400) return json({ ok: false, error: 'Cloudflare вернул перенаправление' }, 502)
    if (response.status === 401) return json({ ok: false, error: 'Cloudflare не принял токен' }, 502)
    if (response.status === 403) return json({ ok: false, error: 'У токена нет доступа к Workers AI' }, 502)
    if (response.status === 404) return json({ ok: false, error: 'Account ID не найден' }, 502)
    if (!response.ok) return json({ ok: false, error: `Cloudflare вернул ошибку ${response.status}` }, 502)
    return json({ ok: true, model: '@cf/black-forest-labs/flux-1-schnell' })
  } catch {
    return json({ ok: false, error: 'Нет соединения с Cloudflare' }, 502)
  }
}
