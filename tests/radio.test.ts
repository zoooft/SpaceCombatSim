import assert from 'node:assert/strict'
import test from 'node:test'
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
    const b = new Battle(level, 'strike', undefined, undefined, { ...silent, call: (key) => calls.push(key) })
    for (const c of [b.caps[2], b.caps[1]]) {
      for (const p of c.points) if (p.system === 'shield') b.damageCapital(c, p, 6000, b.player, 'laser', p.p)
      for (const p of c.points)
        if (p.required && p.vulnerable) b.damageCapital(c, p, 6000, b.player, 'laser', p.p)
      assert.ok(c.coreOpen)
      assert.equal(calls.at(-1), c === b.caps[2] ? 'exposed' : 'core')
      const r = c.find('core')!
      b.damageCapital(c, r, 6000, b.player, 'laser', r.p)
      assert.ok(!c.active)
    }
  }
})
