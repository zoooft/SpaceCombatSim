import { openGame } from './browser.mjs'
import { writeFileSync } from 'node:fs'
const url = new URL('scripts/plates.html', process.env.GAME_URL || 'http://127.0.0.1:3000/').href
const { page, close, errors } = await openGame({ url, width: 680, height: 1160 })
try {
  await page.waitForFunction(() => !!window.compose)
  for (const level of [1, 2, 3, 4]) {
    if (process.argv.length > 2 && !process.argv.includes(String(level))) continue
    const result = await page.evaluate((id) => window.compose(id), level)
    if (errors.length) throw new Error(errors.join('\n'))
    if (!result.startsWith('data:image/webp')) throw Error('WebP export unavailable')
    const path = 'public/textures/sector-' + level + '.webp'
    writeFileSync(path, Buffer.from(result.split(',')[1], 'base64'))
    console.log('Rendered ' + path)
  }
} finally {
  await close()
}
