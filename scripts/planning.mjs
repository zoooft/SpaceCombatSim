import assert from 'node:assert/strict'
import { run } from './harness.mjs'

const sizes = [
  [1440, 810],
  [1200, 720],
  [844, 390],
  [390, 844],
  [360, 640],
  [320, 568],
]
const tag = process.env.PREFIX || 'lane'
await run(
  async ({ page, wait, press, quality, frame, snap }) => {
    await quality(process.env.QUALITY || 'high')
    const key = (code) => page.keyboard.press(code)
    const resize = async (width, height) => {
      await page.setViewportSize({ width, height })
      await page.waitForFunction((w) => innerWidth === w, width)
    }
    const review = async (name, shots = false) => {
      for (const [w, h] of sizes) {
        await resize(w, h)
        await frame(shots || w === 1440 ? tag + '-' + name + '-' + w : '')
        const data = await page.evaluate(() => {
          const overflow = []
          for (const el of document.querySelectorAll(
            '.recon .actions .action,.launch-mark,.r-notes,.r-controls,.r-mount,.scanner,.brief,.r-notes p,.r-systems',
          )) {
            const r = el.getBoundingClientRect()
            if (!r.width || !r.height) continue
            if (
              r.left < -0.5 ||
              r.top < -0.5 ||
              r.right > innerWidth + 0.5 ||
              r.bottom > innerHeight + 0.5 ||
              el.scrollWidth > el.clientWidth + 3
            )
              overflow.push([
                el.className,
                Math.round(r.x),
                Math.round(r.y),
                Math.round(r.width),
                Math.round(r.height),
                el.clientWidth,
                el.scrollWidth,
              ])
          }
          const rect = (q) => document.querySelector(q)?.getBoundingClientRect()
          if (rect('.launch-mark') && rect('.launch-mark').bottom > rect('.roster').top + 1)
            overflow.push(['deployment button overlap'])
          if (rect('.r-notes') && rect('.r-notes').bottom > rect('.actions').top + 1)
            overflow.push(['recon footer overlap'])
          return overflow
        })
        if (data.length) issues.push({ name, w, h, data })
      }
      await resize(...sizes[0])
    }
    const issues = []
    await key('F9')
    await press('missions')
    await press('mission', 2)
    await wait('hangar')
    await press('craft', 'bomber')
    await key('KeyI')
    await wait('briefing')
    await key('KeyV')
    await wait('recon')
    await page.waitForFunction(() => game.menu.recon.model.plated)
    await press('mount', 'core')
    assert.ok(await page.locator('[data-action=designate]').isDisabled())
    await press('mount', 'battery')
    await key('Enter')
    await key('KeyF')
    const inspect = () =>
      page.evaluate(() => {
        const { lane, model } = game.menu.recon
        return {
          point: model.point.id,
          label: game.designation.label,
          selected: game.designation.marked(model.point),
          state: lane.state,
          meters: lane.range,
          field: lane.depth,
          guns: lane.cover.length,
        }
      })
    await review('guns', true)
    const first = await inspect()
    assert.equal(first.selected, true)
    assert.equal(first.state, 'clear')
    assert.ok(first.meters < first.field && first.guns > 0)
    await press('mount', 'hangar')
    await frame(tag + '-bay')
    const bay = await inspect()
    assert.ok(!bay.selected && bay.label === first.label && !bay.guns && bay.state === 'clear')
    await press('designate')
    assert.ok((await inspect()).selected)
    for (let i = 0; i < 13; i++) await key('KeyD')
    await frame(tag + '-blocked')
    assert.equal((await inspect()).state, 'blocked')
    await press('orient')
    await press('mount', 'defense')
    for (let i = 0; i < 2; i++) await key('KeyE')
    await key('Enter')
    await press('designate')
    await frame(tag + '-ventral')
    const mark = await inspect()
    assert.ok(mark.selected && mark.label.includes('Ventral'))
    await key('Escape')
    await wait('briefing')
    await key('Escape')
    await wait('hangar')
    await review('mark', true)
    await press('craft', 'strike')
    assert.equal(
      await page
        .locator('.launch-mark strong')
        .innerText()
        .then((v) => v.toLowerCase()),
      mark.label.toLowerCase(),
    )
    await press('launch')
    await wait('flight')
    await frame(tag + '-release', 0.08)
    const status = () =>
      page.evaluate(() => {
        const b = game.battle
        return [b.player.target.id, b.player.lock, b.objective.id, game.designation.label]
      })
    const applied = await status()
    assert.equal(applied[0], mark.point)
    assert.equal(applied[1], 0)
    assert.notEqual(applied[0], applied[2])
    assert.equal(applied[3], '')
    await page.evaluate(() => {
      for (let i = 0; i < 120; i++) game.step(true)
    })
    assert.equal(await page.evaluate(() => game.battle.flight.approach.entry), true)
    await frame(tag + '-entry', 0.25)
    await page.keyboard.down('Tab')
    await page.evaluate(() => game.step(true))
    await frame(tag + '-plot')
    await page.keyboard.up('Tab')
    await page.keyboard.down('KeyY')
    await page.evaluate(() => game.step(true))
    await page.keyboard.up('KeyY')
    assert.equal((await status())[0], applied[2])
    assert.equal(await page.evaluate(() => game.battle.flight.approach.entry), false)
    await page.keyboard.down('KeyG')
    await page.evaluate(() => {
      for (let i = 0; i < 200; i++) game.step(true)
    })
    await page.keyboard.up('KeyG')
    await wait('hangar')
    await key('KeyI')
    await wait('briefing')
    await press('recon')
    await wait('recon')
    await press('mount', 'hangar')
    await press('designate')
    await frame(tag + '-reassign')
    assert.equal((await inspect()).point, bay.point)
    // Stage destruction while on the deck. The pilot must never acquire
    // a dead system or carry a stale designation into the next sortie.
    await page.evaluate(() => {
      const b = game.battle,
        t = b.caps[1].find('hangar')
      b.damageCapital(t.cap, t, t.maxHp * 6, b.atlas.find('battery'), 'turret', t.p)
    })
    await key('Enter')
    await frame(tag + '-lost')
    assert.equal((await inspect()).state, 'offline')
    await key('Escape')
    await wait('briefing')
    await key('Escape')
    await wait('hangar')
    assert.equal(await page.locator('.launch-mark').count(), 0)
    await press('launch')
    await wait('flight')
    const again = await status()
    assert.equal(again[0], again[2])
    assert.equal((await snap()).battle.phase, 'combat')
    console.log('Designations', JSON.stringify({ first, bay, mark, applied, again }))
    assert.deepEqual(issues, [])
  },
  { width: 1440, height: 810 },
)
