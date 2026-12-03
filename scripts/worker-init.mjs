import { copyFileSync, existsSync, readFileSync } from 'node:fs'

const example = 'cloudflare.local.example'
const local = 'cloudflare.local'
const devVars = '.dev.vars'

if (!existsSync(example)) {
  console.error('В корне нет cloudflare.local.example')
  process.exit(1)
}

if (!existsSync(local)) {
  copyFileSync(example, local)
  console.log('Создан файл cloudflare.local в корне проекта.')
}

copyFileSync(local, devVars)

const filled = readFileSync(local, 'utf8')
  .split('\n')
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith('#') && line.includes('='))
  .map((line) => line.slice(line.indexOf('=') + 1).trim())
  .filter(Boolean)

if (filled.length < 2) {
  console.log('Открой cloudflare.local и впиши токен и Account ID после знака =. Файл остаётся только на твоём компьютере.')
}
