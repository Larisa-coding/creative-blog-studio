import path from 'node:path'
import { expect, test } from '@playwright/test'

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
  await page.getByRole('button', { name: 'Дальше' }).click()
  await page.getByRole('button', { name: 'Открыть редактор' }).click()
  await expect(page.getByRole('application', { name: 'Холст карусели' })).toBeVisible()
  await page.getByRole('button', { name: 'Текст' }).first().click()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'PNG' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/\.png$/)
  await page.reload()
  await expect(page.getByLabel('Название проекта')).toHaveValue('Карусель')
  expect(errors.filter((error) => !error.includes('favicon'))).toEqual([])
})

test('reels studio probes a real file and exports a cut', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Экспорт видео проверяем в десктопном Chromium')
  await page.goto('/reels/new')
  await expect(page.getByLabel('Загрузить видео')).toBeVisible()
  await page.locator('input[type="file"]').first().setInputFiles(path.join(process.cwd(), 'e2e/fixtures/speech-gap.mp4'))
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
