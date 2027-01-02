import assert from 'node:assert/strict'
import { realpathSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { run } from './harness.mjs'

// Start exactly as a local download does. Use the browser's file origin,
// normal animation clock, normal save store and no route interception.
const file = pathToFileURL(realpathSync('release/Riftwing.html')).href
process.env.GAME_URL = file
delete process.env.PORTABLE
process.env.FIREFOX ??= '1'
process.env.HEADED ??= '1'

await run(
  async ({ browser, page, quality, frame, snap, wait, press, checkCockpit }) => {
    console.log('Local file', browser.browserType().name(), browser.version())
    assert.equal(page.url(), file)
    assert.equal(await page.evaluate(() => typeof window.game), 'undefined')
    await frame('disk-title')
    await quality('performance')
    await press('start')
    await wait('hangar')
    await press('craft', 'strike')
    await frame('disk-hangar')
    await press('launch')
    await wait('flight')
    await page.waitForFunction(() => window.riftwing.snapshot().battle?.time >= 2)
    await frame('disk-flight')
    await checkCockpit()
    const state = await snap()
    assert.equal(state.battle.player.kind, 'strike')
    assert.equal(state.battle.phase, 'combat')
    assert.deepEqual(
      state.battle.team.map((x) => x.slots),
      [20, 20],
    )
    assert.equal(state.audio.status, 'ready')
    await page.reload({ waitUntil: 'load' })
    await wait('home')
    assert.equal(page.url(), file)
    assert.equal((await snap()).device.quality, 'performance')
    console.log('Offline file opened, launched 20 vs 20, unlocked audio and saved settings on reload.')
  },
  { manual: false },
)

// A fresh context uses the same local file with the deterministic pilot
// enabled. All file loads, including reloads, remain offline.
if (!process.argv.includes('--launch-only')) await import('./verify.mjs')
