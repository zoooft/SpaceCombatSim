import assert from 'node:assert/strict'

// Controlled fixtures in an isolated dev sortie. These checks deliberately
// damage participants and create a live inbound round for the point defense.
export async function lifecycle({ page, press, frame, wait, snap, button }) {
  const step = async (count = 1) =>
    page.evaluate((count) => {
      for (let i = 0; i < count; i++) {
        game.step()
        game.battle?.roster.check()
      }
      return riftwing.snapshot()
    }, count)
  const key = (k) => page.keyboard.press(k)
  const normal = (await snap()).save
  await press('dev')
  await press('missions')
  await press('mission', 2)
  await wait('hangar')
  await press('craft', 'gunship')
  await press('launch')
  await wait('flight')
  const start = await snap()
  const time = start.battle.time
  assert.equal(start.battle.pilots, 36)
  await key('KeyP')
  await wait('pause')
  assert.equal((await step(4)).battle.time, time)
  await frame('pause')
  await press('resume')
  await wait('flight')
  await key('KeyV')
  assert.equal((await snap()).battle.player.nose, true)
  await frame('nose')
  await key('KeyV')
  for (const expected of ['focus', 'guard', 'auto']) {
    await key('KeyC')
    const state = (await step()).battle
    assert.equal(state.order, expected)
    assert.equal(state.wing.length, 4)
    if (expected === 'focus') assert.equal(new Set(state.wing.map((v) => v.target)).size, 1)
    if (expected === 'guard') {
      await page.keyboard.down('Tab')
      await step()
      await frame('guard')
      await page.keyboard.up('Tab')
    }
  }
  await page.evaluate(() => {
    const b = game.battle,
      p = b.player,
      a = b.units[1],
      attacker = b.units[22]
    p.p.copy(b.atlas.bay)
    p.p.z -= 225
    p.snapshot()
    a.p.copy(p.p).x += 87
    a.hp = 15
    a.shield = 0
    a.ammo = 0
    b.atlas.hull -= 1000
    attacker.p.copy(p.p).z -= 221
    b.combat.secondary(attacker, a)
    window.screens = b.combat.interceptions
    window.incoming = b.ordnance.active.find((q) => q.target === a)
    if (!incoming?.tracking) throw Error('No live missile in test setup')
  })
  const beforePulse = (await snap()).battle.support
  assert.ok(beforePulse.carrier && beforePulse.critical > 0 && beforePulse.hurt > 0)
  await frame('wing-save')
  await key('KeyF')
  await key('KeyR')
  // An idle point-defense system scans every 120 ms. Allow a full scan.
  await step(8)
  const support = await page.evaluate(() => {
    const b = game.battle,
      a = b.units[1],
      p = b.player
    return {
      repaired: a.hp > 15 && a.shield > 0 && b.atlas.hull > b.atlas.maxHull - 1000,
      boosted: a.overdrive > 0 && a.ammo === a.spec.payload,
      saved: b.record.saves > 0 && p.specialCd > 0 && p.fieldCd > 0 && p.pulseCd > 0,
      screened: !incoming.active && b.combat.interceptions > screens && a.lastDamage < 0,
    }
  })
  assert.deepEqual(support, { repaired: true, boosted: true, saved: true, screened: true })
  await step(15)
  await frame('support')
  await page.keyboard.down('Tab')
  await step()
  await frame('map')
  await page.keyboard.up('Tab')
  await step()
  await page.evaluate(() => {
    const b = game.battle
    for (const u of [b.player, b.units[20]]) {
      u.invuln = 0
      b.hurtUnit(u, 1e5, null, u.p, 'laser')
    }
  })
  const death = await step(2)
  await wait('hangar')
  assert.ok(await button('craft', 'gunship').isDisabled())
  assert.ok(await button('launch').isDisabled())
  assert.ok(death.rebuild > 10 * death.respawn)
  assert.equal(death.battle.record.deaths, 1)
  await frame('rebuild')
  for (const side of death.battle.team) {
    assert.equal(side.slots, 20)
    assert.equal(side.counts.gunship, 0)
    assert.ok(side.gunshipWait > death.rebuild - 0.2)
  }
  await step(60 * (death.respawn + 1))
  assert.ok(await button('launch').isEnabled())
  assert.ok(await button('craft', 'gunship').isDisabled())
  await press('craft', 'interceptor')
  await press('launch')
  await wait('flight')
  await page.keyboard.down('Shift')
  await page.keyboard.down('KeyD')
  await page.mouse.down()
  const burst = await step(26)
  await page.mouse.up()
  await page.keyboard.up('Shift')
  await page.keyboard.up('KeyD')
  assert.ok(burst.battle.player.boost < 1 && burst.battle.player.speed > 260 && burst.battle.player.heat > 0)
  await key('KeyE')
  assert.ok((await step()).battle.player.evade > 0)
  await page.keyboard.down('KeyG')
  await step(118)
  await page.keyboard.up('KeyG')
  await wait('hangar')
  assert.equal((await snap()).battle.record.deaths, 1)
  assert.ok(await button('craft', 'gunship').isDisabled())
  // The live hangar must advance both the rebuild and the enemy simulation.
  const rebuild = await step(60 * death.rebuild)
  assert.ok(rebuild.battle.time > death.battle.time + death.rebuild)
  assert.equal(rebuild.battle.team[0].gunshipWait, 0)
  assert.equal(rebuild.battle.team[1].counts.gunship, 1)
  assert.ok(await button('craft', 'gunship').isEnabled())
  await press('craft', 'gunship')
  await press('launch')
  await wait('flight')
  const back = await snap()
  assert.equal(back.battle.team[0].counts.gunship, 1)
  assert.equal(back.battle.team[0].slots, 20)
  assert.equal(back.battle.player.kind, 'gunship')
  await page.evaluate(() => game.battle.bleed(game.battle.atlas, 1e6))
  await step(400)
  await wait('outcome')
  assert.equal((await snap()).battle.phase, 'lost')
  await frame('defeat')
  await press('retry')
  await wait('hangar')
  await press('back')
  await wait('missions')
  await press('dev')
  assert.deepEqual((await snap()).save, normal)
  console.log('Support, screening, rebuild, recall, defeat and isolated retry passed.')
}
