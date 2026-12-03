import { readFileSync } from 'node:fs'
import type { Readable } from 'node:stream'
import path from 'node:path'
import JSZip from 'jszip'
import { expect, test } from '@playwright/test'
import { decodePng, rgbAt } from './png'

test('home shows both studios without horizontal overflow', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Две студии/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Создать карусель' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Создать Reels' })).toBeVisible()
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  )
  expect(overflow).toBe(false)
})

test('carousel wizard creates an editable project', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Полный редактор проверяем на десктопе')
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto('/carousel/new')
  await page.getByRole('button', { name: 'Дальше' }).click()
  await page.getByLabel('Тема').fill('утренний кофе')
  await page.getByLabel('Ключевые слова').fill('зерно, пауза')
  await page.getByRole('button', { name: 'Собрать варианты' }).click()
  await expect(page.getByRole('heading', { name: 'Готовые варианты' })).toBeVisible()
  await expect(page.getByText('утренний кофе').first()).toBeVisible()
  await page.getByRole('button', { name: 'Править эту' }).first().click()
  await expect(page.getByRole('application', { name: 'Холст карусели' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Скачать PDF' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Скачать слайды' })).toBeVisible()
  await page.getByRole('button', { name: 'Текст' }).first().click()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Этот слайд PNG' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/\.png$/)
  await page.reload()
  await expect(page.getByLabel('Название проекта')).toHaveValue('утренний кофе')
  expect(errors.filter((error) => !error.includes('favicon'))).toEqual([])
})

test('carousel variants fit the phone width', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'Превью проверяем на узком экране')
  await page.goto('/carousel/new')
  await page.getByRole('button', { name: 'Дальше' }).click()
  await page.getByLabel('Тема').fill('витрина')
  await page.getByRole('button', { name: 'Собрать варианты' }).click()
  await expect(page.getByRole('heading', { name: 'Готовые варианты' })).toBeVisible({
    timeout: 20_000,
  })
  const preview = page.locator('.slide-preview').first()
  await expect(preview).toBeVisible()
  const box = await preview.boundingBox()
  const viewport = page.viewportSize()
  expect(box && viewport && box.width <= viewport.width).toBe(true)
  expect(box?.height ?? 0).toBeGreaterThan(160)
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  )
  expect(overflow).toBe(false)
})

test('photo becomes a finished carousel before the editor', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Превью вариантов проверяем на десктопе')
  await page.goto('/carousel/new')
  await page.getByRole('button', { name: 'Из фото' }).click()
  await page.getByRole('button', { name: 'Дальше' }).click()
  await page.getByLabel('Тема').fill('витрина')
  await page
    .locator('input[type="file"]')
    .setInputFiles(path.join(process.cwd(), 'e2e/fixtures/swatch.png'))
  await expect(page.getByText('swatch.png')).toBeVisible()
  await page.getByRole('button', { name: 'Собрать варианты' }).click()
  await expect(page.getByRole('button', { name: 'Править эту' })).toHaveCount(4)
  await page.getByRole('button', { name: 'Править эту' }).first().click()
  await expect(page.getByRole('application', { name: 'Холст карусели' })).toBeVisible()
  await expect(page.getByLabel('Название проекта')).toHaveValue('витрина')
})

test('downloaded slides keep the photo inside every frame', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Экспорт с фото проверяем на десктопе')
  await page.goto('/carousel/new')
  await page.getByRole('button', { name: 'Из фото' }).click()
  await page.getByRole('button', { name: 'Дальше' }).click()
  await page.getByLabel('Тема').fill('витрина')
  await page
    .locator('input[type="file"]')
    .setInputFiles(path.join(process.cwd(), 'e2e/fixtures/swatch.png'))
  await page.getByRole('button', { name: 'Собрать варианты' }).click()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Скачать слайды' }).first().click()
  const download = await downloadPromise
  const zip = await JSZip.loadAsync(
    await download.createReadStream().then((stream) => streamToBuffer(stream)),
  )
  const names = Object.keys(zip.files)
    .filter((name) => name.endsWith('.png'))
    .sort()
  expect(names.length).toBeGreaterThan(1)
  const fixture = decodePng(readFileSync(path.join(process.cwd(), 'e2e/fixtures/swatch.png')))
  const tan = rgbAt(fixture, fixture.width - 2, Math.round(fixture.height / 2))
  for (const name of names) {
    const png = decodePng(Buffer.from(await zip.files[name]!.async('uint8array')))
    let matches = 0
    for (let y = 0; y < png.height; y += 8) {
      for (let x = 0; x < png.width; x += 8) {
        const pixel = rgbAt(png, x, y)
        const distance =
          Math.abs(pixel[0] - tan[0]) + Math.abs(pixel[1] - tan[1]) + Math.abs(pixel[2] - tan[2])
        if (distance < 48) matches += 1
      }
    }
    expect(matches).toBeGreaterThan(40)
  }
})

const streamToBuffer = async (stream: Readable): Promise<Buffer> => {
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  return Buffer.concat(chunks)
}

test('phone video button is a real gallery control', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'Кнопка галереи проверяется на узком экране')
  await page.goto('/reels/new')
  const button = page.getByText('Добавить видео')
  await expect(button).toBeVisible()
  const box = await button.boundingBox()
  expect(box?.width ?? 0).toBeGreaterThan(40)
  expect(box?.height ?? 0).toBeGreaterThan(32)
  const input = page.locator('input[type="file"][accept*="video"]')
  await expect(input).toHaveCount(1)
  await expect(input).toHaveJSProperty('disabled', false)
})

test('reels studio probes a real file and exports a cut', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Экспорт видео проверяем в десктопном Chromium')
  await page.goto('/reels/new')
  await expect(page.getByText('Добавить видео')).toBeVisible()
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles(path.join(process.cwd(), 'e2e/fixtures/speech-gap.mp4'))
  await expect(page.getByText('speech-gap.mp4')).toBeVisible()
  await page.getByRole('button', { name: 'Сделать красиво' }).click()
  await expect(page.getByText(/по энергии|слова/)).toBeVisible({ timeout: 30_000 })
  const downloadPromise = page.waitForEvent('download', { timeout: 60_000 })
  await page.getByRole('button', { name: 'Скачать видео' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/\.(mp4|webm)$/)
  const filePath = await download.path()
  expect(filePath).toBeTruthy()
})
