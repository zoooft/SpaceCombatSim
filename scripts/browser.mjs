import { existsSync, mkdirSync } from 'node:fs'
import { chromium, firefox } from 'playwright'

// A headed Firefox session also tests local-file origins on systems where
// headless Gecko has no WebGL driver. Chromium options stay engine-specific.
async function launch(args) {
  if (process.env.FIREFOX === '1') return firefox.launch({ headless: process.env.HEADED !== '1', args })
  const executablePath =
    process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
  const mesa = process.env.MESA === '1'
  return chromium.launch({
    env: mesa
      ? {
          ...process.env,
          EGL_PLATFORM: 'surfaceless',
          LIBGL_ALWAYS_SOFTWARE: '1',
          GALLIUM_DRIVER: 'llvmpipe',
        }
      : process.env,
    executablePath,
    headless: process.env.HEADED !== '1',
    args: [
      '--enable-unsafe-swiftshader',
      '--disable-dev-shm-usage',
      ...(mesa
        ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist', '--disable-gpu-compositing']
        : []),
      ...args,
    ],
  })
}

export async function openGame({
  url = process.env.GAME_URL || 'http://127.0.0.1:3000/',
  width = 1440,
  height = 900,
  debug = false,
  touch = false,
  portable = false,
  args = [],
  setup,
} = {}) {
  const browser = await launch(args)
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: touch })
  const errors = [],
    warnings = []
  page.on('pageerror', (e) => {
    errors.push(e.stack || e.message)
    console.error(e)
  })
  page.on('console', (msg) => {
    if (
      msg.type() === 'error' ||
      /GL_INVALID|GL_OUT_OF_MEMORY|CONTEXT_LOST_WEBGL|Shader Error|WebGL: (?:INVALID_|OUT_OF_MEMORY)/.test(
        msg.text(),
      )
    ) {
      errors.push(msg.text())
      console.error(msg.text())
    } else if (msg.type() === 'warning') warnings.push(msg.text())
    if (debug && msg.type() !== 'error') console.log(msg.type(), msg.text().slice(0, 800))
  })
  page.on('response', (res) => {
    if (res.status() >= 400) errors.push(res.url() + ' ' + res.status())
  })
  if (portable || new URL(url).protocol === 'file:') {
    // Opening a portable release must require only the one file. Block
    // WAN access and report even a failed attempt to load another resource.
    await page.context().setOffline(true)
    const entry = new URL(url)
    if (portable) {
      // Chromium may be managed with file navigation disabled. Fulfill
      // just this HTML navigation in memory, with all networking offline.
      await page.route(url, (route) =>
        route.fulfill({ path: 'release/Riftwing.html', contentType: 'text/html; charset=utf-8' }),
      )
    }
    page.on('request', (request) => {
      const path = new URL(request.url())
      if (path.protocol === 'data:' || path.protocol === 'blob:') return
      if (path.href === entry.href) return
      errors.push('External request from portable build ' + request.url().slice(0, 160))
    })
  }
  if (setup) await setup(page)
  await page.goto(url, { waitUntil: 'load' })
  mkdirSync('artifacts', { recursive: true })
  const capture = async (name, options = {}) => {
    await page.screenshot({ path: 'artifacts/' + name + '.png', timeout: 30000, ...options })
  }
  const close = async () => browser.close()
  return { browser, page, errors, warnings, capture, close }
}
