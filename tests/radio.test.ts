import assert from 'node:assert/strict'
import test from 'node:test'
import { breakMount } from './fixtures'
import { Mixer } from '../src/sound/mixer'
import { radio } from '../src/sound/radio'
import { silent } from '../src/game/actors'
import { Battle } from '../src/game/battle'
import { defaults } from '../src/game/profile'

test('simultaneous drive and reactor calls play in sequence while the core is exposed', () => {
  const b = new Battle(4)
  b.enemy.coreOpen = true
  const channel = new Mixer({ ...defaults })
  channel.call('pinned')
  channel.call('core')
  assert.equal(channel.caption, radio.pinned[2])
  channel.tick(b, radio.pinned[1] + 0.005)
  assert.equal(channel.caption, radio.core[2])
  channel.tick(b, radio.core[1] + 0.005)
  assert.equal(channel.caption, '')
})

test('an interrupted order never leaks into a victory, lost carrier or later mission', () => {
  for (const key of ['victory', 'lost', 'oneLeft'] as const) {
    const b = new Battle(4),
      radioFeed = new Mixer({ ...defaults })
    b.enemy.coreOpen = true
    radioFeed.call('pinned')
    radioFeed.call('core')
    radioFeed.call(key)
    assert.equal(radioFeed.caption, radio[key][2])
    radioFeed.tick(b, 6)
    assert.equal(radioFeed.caption, '')
  }
  const b = new Battle(2),
    channel = new Mixer({ ...defaults })
  channel.call('carriers')
  channel.tick(b, radio.carriers[1] - 0.35)
  channel.call('core')
  assert.equal(channel.caption, radio.carriers[2])
  channel.tick(b, 1)
  assert.equal(channel.caption, '')
})

test('the jump and Corvette redirect take priority over idle chatter', () => {
  const b = new Battle(1),
    channel = new Mixer({ ...defaults })
  channel.call('ace')
  channel.call('jump')
  channel.call('bombers')
  assert.equal(channel.caption, radio.jump[2])
  channel.tick(b, radio.jump[1] + 0.1)
  channel.call('corvette')
  assert.equal(channel.caption, radio.corvette[2])
})

test('carrier and escort calls end after the first sentence, keeping the frequency free', () => {
  for (const level of [2, 4] as const) {
    const calls: string[] = []
    const b = new Battle(level, 'strike', undefined, undefined, {
      ...silent,
      call: (key) => {
        calls.push(key)
      },
    })
    for (const c of [b.caps[2], b.caps[1]]) {
      for (const p of c.points) if (p.system === 'shield') breakMount(b, p)
      for (const p of c.points) if (p.required && p.vulnerable) breakMount(b, p)
      assert.ok(c.coreOpen)
      assert.equal(calls.at(-1), c === b.caps[2] ? 'exposed' : 'core')
      const r = c.find('core')!
      breakMount(b, r)
      assert.ok(!c.active)
    }
  }
})

test('a busy channel leaves the next charging battery eligible and a disabled weapon cancels its order', () => {
  const mixer = new Mixer({ ...defaults })
  const b = new Battle(4, 'strike', undefined, undefined, { ...silent, call: (key) => mixer.call(key) })
  const [a, c] = b.enemy.points.filter((p) => p.system === 'battery')
  b.time = 26
  a.timer = 3.602
  c.timer = 9.1
  mixer.clearRadio()
  mixer.call('breach')
  b.fleet.update(b.enemy, 1 / 60)
  assert.ok(a.charge > 0)
  assert.equal(b.fleet.warning, null)
  assert.equal(mixer.caption, radio.breach[2])
  mixer.tick(b, 5)
  b.time += 5
  c.timer = 3.602
  b.fleet.update(b.enemy, 1 / 60)
  assert.equal(mixer.caption, radio.beam[2])
  assert.ok(b.fleet.warning === c)
  breakMount(b, c)
  mixer.tick(b, 1 / 60)
  assert.equal(b.fleet.warning, null)
  assert.equal(mixer.caption, '')
})

test('a live belly emplacement prevents a false all-clear for bomber pilots', () => {
  const calls: string[] = []
  const b = new Battle(4, 'strike', undefined, undefined, {
    ...silent,
    call: (key) => {
      calls.push(key)
    },
  })
  const guns = b.enemy.points.filter((p) => p.system === 'defense')
  for (const p of guns) if (!p.ventral) breakMount(b, p)
  assert.equal(b.enemy.grid, 0)
  assert.ok(!calls.includes('flak'))
  for (const p of guns) if (p.ventral) breakMount(b, p)
  assert.equal(calls.filter((k) => k === 'flak').length, 1)
})
