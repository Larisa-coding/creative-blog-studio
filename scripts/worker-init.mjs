import { copyFileSync, existsSync, readFileSync } from 'node:fs'

const example = 'cloudflare/keys.example'
const keys = 'cloudflare/keys.txt'
const devVars = '.dev.vars'

if (!existsSync(example)) {
  console.error('Нет файла cloudflare/keys.example')
  process.exit(1)
}

if (!existsSync(keys)) copyFileSync(example, keys)
copyFileSync(keys, devVars)

const filled = readFileSync(keys, 'utf8')
  .split('\n')
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith('#') && line.includes('='))
  .map((line) => line.slice(line.indexOf('=') + 1).trim())
  .filter(Boolean)

if (filled.length < 2) {
  console.log('Открой cloudflare/keys.txt и впиши токен и Account ID после знака =. Этот файл не коммить.')
}
