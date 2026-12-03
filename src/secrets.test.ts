import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = path.resolve(import.meta.dirname, '..')

const filesUnder = (directory: string): string[] => {
  const entries = readdirSync(directory)
  return entries.flatMap((entry) => {
    const full = path.join(directory, entry)
    if (statSync(full).isDirectory()) return filesUnder(full)
    return [full]
  })
}

const ignored = (file: string): boolean => {
  try {
    execFileSync('git', ['check-ignore', '-q', file], { cwd: root })
    return true
  } catch {
    return false
  }
}

describe('cloudflare secrets stay out of the client', () => {
  it('ignores .dev.vars and keeps the example', () => {
    expect(ignored('.dev.vars')).toBe(true)
    expect(ignored('.dev.vars.example')).toBe(false)
    expect(ignored('cloudflare.local')).toBe(true)
    expect(ignored('cloudflare/keys.txt')).toBe(true)
    expect(ignored('cloudflare/keys.example')).toBe(false)
    const visible = readFileSync(path.join(root, 'cloudflare/keys.example'), 'utf8')
    for (const line of visible.split('\n')) {
      if (!line.includes('=') || line.trim().startsWith('#')) continue
      expect(line.slice(line.indexOf('=') + 1).trim()).toBe('')
    }
    const example = readFileSync(path.join(root, '.dev.vars.example'), 'utf8')
    expect(example).toContain('CF_API_TOKEN=')
    expect(example).toContain('CF_ACCOUNT_ID=')
    for (const line of example.split('\n')) {
      if (!line.includes('=') || line.trim().startsWith('#')) continue
      expect(line.slice(line.indexOf('=') + 1).trim()).toBe('')
    }
  })

  it('does not put the token in frontend source, vite variables, or wrangler config', () => {
    const files = [
      ...filesUnder(path.join(root, 'src')).filter((file) => !file.endsWith('secrets.test.ts')),
      path.join(root, 'wrangler.jsonc'),
      path.join(root, '.env.example'),
      path.join(root, 'vite.config.ts'),
    ]
    const offenders: string[] = []
    for (const file of files) {
      const source = readFileSync(file, 'utf8')
      if (source.includes('CF_API_TOKEN') || source.includes('CF_ACCOUNT_ID')) {
        offenders.push(path.relative(root, file))
      }
      const viteNames = source.match(/VITE_[A-Z0-9_]+/g) ?? []
      if (viteNames.some((name) => name !== 'VITE_BASE')) offenders.push(path.relative(root, file))
      if (/api\.cloudflare\.com/.test(source)) offenders.push(path.relative(root, file))
    }
    expect(offenders).toEqual([])
    const config = readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8')
    expect(config).not.toMatch(/api_token|Bearer\s+[A-Za-z0-9]/)
  })

  it('does not log the worker environment', () => {
    const workerFiles = filesUnder(path.join(root, 'worker', 'src')).filter((file) =>
      file.endsWith('.ts'),
    )
    const logged = workerFiles.filter((file) =>
      /console\.(log|info|debug|error|warn)\([^)]*(CF_API_TOKEN|CF_ACCOUNT_ID|authorization)/.test(
        readFileSync(file, 'utf8'),
      ),
    )
    expect(logged).toEqual([])
  })
})
