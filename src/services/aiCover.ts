export type AiHealth = {
  ok: boolean
  token: boolean
  account: boolean
}

const readError = async (response: Response): Promise<string> => {
  try {
    const payload = (await response.json()) as { error?: unknown }
    if (typeof payload.error === 'string' && payload.error.trim()) return payload.error
  } catch {
    // The worker returns JSON errors. A non-JSON body still becomes a local message.
  }
  return 'Не удалось обратиться к Workers AI'
}

export const fetchAiHealth = async (): Promise<AiHealth> => {
  const response = await fetch('/api/ai/health')
  if (!response.ok) throw new Error(await readError(response))
  const payload = (await response.json()) as Partial<AiHealth>
  return {
    ok: payload.ok === true,
    token: payload.token === true,
    account: payload.account === true,
  }
}

export const fetchAiStatus = async (): Promise<{ model: string }> => {
  const response = await fetch('/api/ai/status')
  if (!response.ok) throw new Error(await readError(response))
  const payload = (await response.json()) as { model?: unknown }
  if (typeof payload.model !== 'string') throw new Error('Workers AI не ответил')
  return { model: payload.model }
}

export const requestCoverImage = async (prompt: string): Promise<Blob> => {
  const response = await fetch('/api/ai/covers', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ prompt }),
  })
  if (!response.ok) throw new Error(await readError(response))
  return response.blob()
}
