import assert from 'node:assert/strict'
import { run } from './harness.mjs'

// Staged encounters check sight calibration, contacts and input. The long
// campaign tests never stage targets, move ships or alter the combat clock.
const width = +(process.env.WIDTH || 1440),
  height = +(process.env.HEIGHT || 810)
await run(
  async ({ press, wait, quality, snap, page, frame }) => {
    await quality(process.env.QUALITY || 'high')
    await page.keyboard.press('F9')
    const tag = process.env.PREFIX || 'flightdeck'
    const player = async () => (await snap()).battle.player
    const image = async (name, sec = 0.088) => frame(tag + '-' + name, sec)
    const step = (n = 1) =>
      page.evaluate((n) => {
        for (let j = 0; j < n; j++) game.step(true)
      }, n)
    const tap = async (code) => {
      await page.keyboard.down(code)
      await step()
      await page.keyboard.up(code)
    }
    const place = async (k) =>
      page.evaluate((k) => {
        const b = game.battle,
          p = b.player,
          u = p.target?.elite ? p.target : b.roster.teams[1][7]
        u.p.copy(p.p).addScaledVector(p.dir, k).addScaledVector(p.up, 32).addScaledVector(p.right, -49)
        u.v.copy(p.right).multiplyScalar(143)
        u.aimAt(u.p.x + u.v.x, u.p.y + u.v.y, u.p.z + u.v.z)
        u.snapshot()
      }, k)
    for (const craft of ['strike', 'gunship']) {
      const heavy = craft === 'gunship'
      await press('missions')
      await press('mission', heavy ? 2 : 1)
      await wait('hangar')
      if (heavy) {
        for (const kind of ['bomber', 'interceptor', 'gunship']) {
          await press('craft', kind)
          await page.waitForFunction((k) => game.hold.kind === k && !!game.hold.ship, kind)
          for (const slot of [1, 2, 3]) {
            if (slot === 1) await press('equipment', 1)
            else await page.keyboard.press('KeyE')
            await image(kind + '-equipment-' + slot, 0.75)
            const active = await page.evaluate(() => {
              const element = document.querySelector('.equipment-pin')
              const p = element.getBoundingClientRect()
              const selected = document.querySelector('.weapons button[aria-pressed=true]')
              return [Number(selected?.dataset.id), p.x / innerWidth, p.y / innerHeight]
            })
            assert.equal(active[0], slot)
            assert.ok(
              active[1] > 0.1 && active[1] < 0.96 && active[2] > 0.1 && active[2] < 0.81,
              kind + ' marker clipped',
            )
          }
          await page.keyboard.press('Escape')
          await wait('hangar')
          assert.equal(await page.locator('.examining').count(), 0)
        }
      } else {
        if ((await snap()).ship !== craft) await press('craft', craft)
        await page.keyboard.press('KeyQ')
        await image(craft + '-equipment-3', 0.75)
        await press('equipment', 3)
        assert.equal(await page.locator('.examining').count(), 0)
      }
      await press('launch')
      await wait('flight')
      await image(craft)
      assert.equal((await player()).guidance.pip, null)
      await page.evaluate(() => {
        const b = game.battle,
          p = b.player
        b.time = 35
        p.ttl = 19
        p.invuln = 0
        b.cover.tick()
        b.cover.save()
      })
      await place(2340)
      await tap('KeyX')
      await image(craft + '-priority')
      let a = await player()
      assert.ok(a.targetElite)
      assert.equal(a.guidance.inGunRange, false)
      assert.equal(a.guidance.pip, null)
      await place(348)
      await step()
      await image(craft + '-lead')
      a = await player()
      assert.ok(a.guidance.inGunRange)
      assert.equal(a.guidance.pip.length, 2)
      await page.keyboard.down('Tab')
      await step()
      await image(craft + '-map')
      await page.keyboard.up('Tab')
      await step()
      await tap('KeyV')
      await image(craft + '-nose')
      assert.ok((await player()).nose)
      await page.evaluate(() => {
        const b = game.battle,
          p = b.player,
          u = b.roster.teams[1][2]
        u.p.copy(p.p).addScaledVector(p.dir, -455).addScaledVector(p.right, 70)
        u.aimAt(p.p.x, p.p.y, p.p.z)
        u.snapshot()
        b.combat.secondary(u, p)
        b.flight.warn(1 / 60)
        b.hurtUnit(p, p.maxShield * 0.64, u, u.p, 'laser')
      })
      await image(craft + '-danger')
      a = await player()
      assert.ok(a.incoming > 0 && a.missileETA > 0)
      assert.ok(a.shield < a.maxShield * 0.5)
      await tap('KeyE')
      await step(7)
      await image(craft + '-dodge')
      a = await player()
      assert.ok(!a.incoming)
      assert.equal(a.brace > 0, heavy)
      assert.equal(a.evade > 9, heavy)
      await tap('KeyV')
      await page.evaluate(() => {
        const b = game.battle,
          p = b.player,
          c = b.caps[1],
          q = c.find('shield')
        p.p.copy(q.p).addScaledVector(p.up, 151)
        p.aimAt(q.p.x, q.p.y, q.p.z)
        p.v.copy(p.dir).multiplyScalar(123)
        p.snapshot()
        b.flight.target(q)
        b.flight.terrainETA = b.collisions.terrain(p)
        game.view.chase.reset()
      })
      await image(craft + '-pullup')
      assert.ok((await player()).collisionETA < 1.87)
      console.log(craft, 'lead, map, priority, missile defense and collision alerts passed')
      if (!heavy) {
        await page.keyboard.press('KeyP')
        await wait('pause')
        await press('leave')
        await press('home')
        await wait('home')
      }
    }
  },
  { width, height },
)
