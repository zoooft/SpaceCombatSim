import assert from 'node:assert/strict'
import test from 'node:test'
import { Profile, complete, invest, previewCampaign, maxSaveSize } from '../src/game/profile'

function completed() {
  const p = new Profile()
  const s = p.progress
  const card = {
    seconds: 18.5,
    kills: 2,
    aces: 1,
    gunships: 0,
    systems: 6,
    saves: 1,
    deaths: 0,
    carrier: 90,
    points: 11,
  }
  complete(s, 1, card)
  s.ribbons.push(1)
  s.earned += card.points
  assert.ok(invest(s, 'cascade') && invest(s, 'swarm'))
  return p
}
test('a flight-log backup transfers missions, ribbons and talents independently of settings', () => {
  const source = completed()
  const data = source.exportCampaign()!
  assert.deepEqual(previewCampaign(data), source.progress)
  const db = new Map<string, string>()
  const storage = {
    getItem: (k: string) => db.get(k) ?? null,
    setItem: (k: string, v: string) => {
      db.set(k, v)
    },
  }
  const destination = new Profile(storage)
  destination.settings.music = 0.02
  assert.ok(destination.restoreCampaign(data))
  assert.deepEqual(destination.progress, source.progress)
  const restored = new Profile(storage)
  assert.deepEqual(restored.progress, source.progress)
  assert.equal(restored.settings.music, 0.02)
  destination.toggleDev()
  assert.equal(destination.exportCampaign(), null)
  assert.ok(!destination.restoreCampaign(new Profile().exportCampaign()!))
  destination.toggleDev()
  assert.deepEqual(destination.progress, source.progress)
})
test('a failed import leaves all pilot data intact', () => {
  const p = completed(),
    before = p.exportCampaign()!
  const backup = JSON.parse(before)
  const bad = [
    '',
    'null',
    'true',
    '{}',
    '{"unfinished"',
    ' '.repeat(maxSaveSize + 1),
    JSON.stringify(backup.progress),
  ]
  for (const part of [
    { cleared: true },
    { unlocked: 4 },
    { talents: ['rail'] },
    { results: {} },
    { ribbons: [1, 1] },
    { ship: 'carrier' },
    { selected: 6 },
    { earned: -1 },
    { earned: '500' },
    { results: { 1: { kills: 7 } } },
  ]) {
    bad.push(JSON.stringify({ ...backup, progress: { ...backup.progress, ...part } }))
  }
  for (const candidate of bad) {
    assert.equal(p.restoreCampaign(candidate), false)
    assert.equal(p.exportCampaign(), before)
  }
  assert.ok(p.restoreCampaign(new Profile().exportCampaign()!))
  assert.equal(p.progress.unlocked, 1)
})
test('a full storage quota preserves the downloadable record and a later save can recover', () => {
  const data = new Map<string, string>()
  let full = true
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (full) throw new DOMException('Quota reached', 'QuotaExceededError')
      data.set(key, value)
    },
  }
  const pilot = new Profile(storage)
  const backup = completed().exportCampaign()!
  assert.ok(pilot.restoreCampaign(backup))
  assert.equal(pilot.persistent, false)
  assert.equal(pilot.exportCampaign(), backup)
  assert.equal(new Profile(storage).progress.unlocked, 1)
  full = false
  pilot.save()
  assert.ok(pilot.persistent)
  assert.equal(new Profile(storage).exportCampaign(), backup)
})
