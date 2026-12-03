import type { WorkerEnv } from './env'

export const WORKERS_AI_MODEL = '@cf/black-forest-labs/flux-1-schnell'

const CLOUDFLARE_API = 'https://api.cloudflare.com/client/v4'
const STATUS_TIMEOUT_MS = 15_000
const IMAGE_TIMEOUT_MS = 60_000

export class WorkersAiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'WorkersAiError'
    this.status = status
  }
}

export type GeneratedCover = {
  bytes: Uint8Array
  mediaType: 'image/png' | 'image/jpeg' | 'image/webp'
}

type FetchLike = typeof fetch

const configured = (env: WorkerEnv): { token: string; accountId: string } => {
  const token = env.CF_API_TOKEN?.trim() ?? ''
  const accountId = env.CF_ACCOUNT_ID?.trim() ?? ''
  if (!token) throw new WorkersAiError('CF_API_TOKEN не задан', 500)
  if (!accountId) throw new WorkersAiError('CF_ACCOUNT_ID не задан', 500)
  return { token, accountId }
}

const accountUrl = (accountId: string, path: string): string =>
  `${CLOUDFLARE_API}/accounts/${encodeURIComponent(accountId)}${path}`

const callCloudflare = async (
  url: string,
  token: string,
  init: RequestInit,
  fetchImpl: FetchLike,
  timeoutMs: number,
): Promise<Response> => {
  const headers = new Headers(init.headers)
  headers.set('authorization', `Bearer ${token}`)
  try {
    return await fetchImpl(url, {
      ...init,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
      headers,
    })
  } catch (error) {
    if (error instanceof WorkersAiError) throw error
    throw new WorkersAiError('Нет соединения с Cloudflare', 502)
  }
}

const upstreamError = (status: number): WorkersAiError => {
  if (status === 401) return new WorkersAiError('Cloudflare не принял API Token', 502)
  if (status === 403) return new WorkersAiError('У токена нет доступа к Workers AI', 502)
  if (status === 404) return new WorkersAiError('Account ID не найден в Cloudflare', 502)
  if (status === 429) return new WorkersAiError('Дневной лимит Cloudflare исчерпан', 502)
  if (status >= 300 && status < 400) {
    return new WorkersAiError('Cloudflare вернул неожиданное перенаправление', 502)
  }
  return new WorkersAiError(`Cloudflare вернул ошибку ${status}`, 502)
}

const sniffImage = (bytes: Uint8Array): GeneratedCover['mediaType'] | null => {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png'
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp'
  }
  return null
}

const decodeBase64 = (value: string): Uint8Array => {
  const payload = value.includes(',') ? value.slice(value.indexOf(',') + 1) : value
  const normalized = payload.replace(/\s/g, '')
  if (!normalized || !/^[A-Za-z0-9+/=]+$/.test(normalized)) {
    throw new WorkersAiError('Cloudflare не вернул изображение', 502)
  }
  try {
    const binary = atob(normalized)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index)
    }
    return bytes
  } catch {
    throw new WorkersAiError('Cloudflare не вернул изображение', 502)
  }
}

const imageFromPayload = (payload: unknown): GeneratedCover => {
  if (!payload || typeof payload !== 'object') {
    throw new WorkersAiError('Cloudflare не вернул изображение', 502)
  }
  const record = payload as { success?: boolean; result?: { image?: unknown } }
  if (record.success === false) {
    throw new WorkersAiError('Cloudflare не подтвердил генерацию изображения', 502)
  }
  const image = record.result?.image
  if (typeof image !== 'string') throw new WorkersAiError('Cloudflare не вернул изображение', 502)
  const bytes = decodeBase64(image)
  const mediaType = sniffImage(bytes)
  if (!mediaType) throw new WorkersAiError('Cloudflare не вернул изображение', 502)
  return { bytes, mediaType }
}

const readImage = async (response: Response): Promise<GeneratedCover> => {
  if (response.status >= 300 && response.status < 400) throw upstreamError(response.status)
  const bytes = new Uint8Array(await response.arrayBuffer())
  const sniffed = sniffImage(bytes)
  if (!response.ok) {
    throw upstreamError(response.status)
  }
  if (sniffed) return { bytes, mediaType: sniffed }
  try {
    return imageFromPayload(JSON.parse(new TextDecoder().decode(bytes)) as unknown)
  } catch (error) {
    if (error instanceof WorkersAiError) throw error
    throw new WorkersAiError('Cloudflare не вернул изображение', 502)
  }
}

export const configurationState = (env: WorkerEnv): { token: boolean; account: boolean } => ({
  token: Boolean(env.CF_API_TOKEN?.trim()),
  account: Boolean(env.CF_ACCOUNT_ID?.trim()),
})

export const checkWorkersAi = async (
  env: WorkerEnv,
  fetchImpl: FetchLike = fetch,
): Promise<{ model: string }> => {
  const { token, accountId } = configured(env)
  const response = await callCloudflare(
    `${accountUrl(accountId, '/ai/models/search')}?search=flux-1-schnell&per_page=1`,
    token,
    { method: 'GET' },
    fetchImpl,
    STATUS_TIMEOUT_MS,
  )
  if (response.status >= 300 && response.status < 400) throw upstreamError(response.status)
  if (!response.ok) throw upstreamError(response.status)
  const payload = await response
    .text()
    .then((text) => JSON.parse(text) as unknown)
    .catch(() => null)
  if (
    !payload ||
    typeof payload !== 'object' ||
    (payload as { success?: boolean }).success === false
  ) {
    throw new WorkersAiError('Cloudflare не подтвердил доступ к Workers AI', 502)
  }
  return { model: WORKERS_AI_MODEL }
}

export const generateCover = async (
  env: WorkerEnv,
  prompt: string,
  fetchImpl: FetchLike = fetch,
): Promise<GeneratedCover> => {
  const { token, accountId } = configured(env)
  const subject = Array.from(prompt)
    .map((char) => (char.charCodeAt(0) < 32 ? ' ' : char))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
  if (subject.length < 3 || subject.length > 800) {
    throw new WorkersAiError('Нужен запрос от 3 до 800 символов', 400)
  }
  const response = await callCloudflare(
    accountUrl(accountId, `/ai/run/${WORKERS_AI_MODEL}`),
    token,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        prompt: `${subject}\n\nNo text, no letters, no words, no watermark, no typography.`,
        steps: 4,
      }),
    },
    fetchImpl,
    IMAGE_TIMEOUT_MS,
  )
  return readImage(response)
}
