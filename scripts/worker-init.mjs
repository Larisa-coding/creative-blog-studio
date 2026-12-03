import { copyFileSync, existsSync, readFileSync } from 'node:fs'

const keys = 'cloudflare/ключи.txt'
const devVars = '.dev.vars'

if (!existsSync(keys)) {
  console.error('Нет файла cloudflare/ключи.txt')
  process.exit(1)
}

copyFileSync(keys, devVars)

const filled = readFileSync(keys, 'utf8')
  .split('\n')
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith('#') && line.includes('='))
  .map((line) => line.slice(line.indexOf('=') + 1).trim())
  .filter(Boolean)

if (filled.length < 2) {
  console.log('Открой папку cloudflare и файл ключи.txt. Впиши токен и Account ID после знака =.')
}
