const readError = async (response: Response): Promise<string> => {
  try {
    const payload = (await response.json()) as { error?: unknown }
    if (typeof payload.error === 'string' && payload.error.trim()) return payload.error
  } catch {
    // The worker returns JSON errors. A non-JSON body still becomes a local message.
  }
  return 'Не удалось обратиться к Workers AI'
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
