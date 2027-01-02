import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'

// Render the paired runs from npm run benchmark. Percentages use frame
// counts within each window, even when the two refresh rates differ.
const [, , timedFile, uncappedFile, out = 'docs/screens/frame-pacing.svg'] = process.argv
assert.ok(timedFile && uncappedFile, 'Pass the display-timed and uncapped JSON reports, in that order')
const runs = [timedFile, uncappedFile].map((file) => JSON.parse(readFileSync(file, 'utf8')))
const baseline = runs[0][0]
let maxRate = 0
for (const [i, group] of runs.entries()) {
  assert.equal(group.length, 4)
  for (const [j, x] of group.entries()) {
    const m = x.measured
    assert.ok(x.activePilot && x.sameTickReplacements && m.frames > 0)
    assert.equal(x.vsync, i === 0)
    assert.equal(x.level, j + 1)
    assert.equal(x.kind, runs[0][j].kind)
    assert.equal(x.quality, baseline.quality)
    assert.equal(x.adapter, baseline.adapter)
    assert.equal(x.software, baseline.software)
    assert.equal(x.activeSlots, 40)
    assert.ok(x.viewport.length === 2 && x.viewport.every((n) => Number.isInteger(n) && n > 0))
    for (const stat of [m.fps, m.intervalMs.p95, m.intervalMs.p99])
      assert.ok(Number.isFinite(stat) && stat > 0)
    assert.deepEqual(x.viewport, baseline.viewport)
    assert.equal(m.load.fullFleetFrames, m.frames)
    assert.ok(m.over50ms >= 0 && m.over25ms >= m.over50ms && m.over25ms <= m.frames)
    maxRate = Math.max(maxRate, (100 * m.over25ms) / m.frames)
  }
}
const names = ['Blockade', 'Twin Carriers', 'Citadel', 'Reckoning']
const classes = { strike: 'Strike Fighter', bomber: 'Bomber', gunship: 'Gunship', interceptor: 'Interceptor' }
const grid = '#213950',
  muted = '#a8bfd6',
  ink = '#f1f6ff',
  blue = '#5ed4ed',
  amber = '#ff9247'
const svg = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 640" width="1200" height="640" role="img" aria-labelledby="heading description">',
  '<title id="heading">Frame delivery with 20 slots per fleet</title>',
  '<desc id="description">The four missions with display timing on and off. Bar length shows the percentage of intervals longer than 25 milliseconds. The orange section counts intervals above 50 milliseconds. The table also lists average FPS and the 95th and 99th percentiles.</desc>',
  '<g font-family="DejaVu Sans, Arial, sans-serif" font-variant-numeric="tabular-nums">',
]
const round = (x) => Math.round(x * 100) / 100
function rect(x, y, w, h, c) {
  svg.push(`<rect x="${round(x)}" y="${y}" width="${round(w)}" height="${h}" fill="${c}"/>`)
}
function text(x, y, str, sz = 17, c = ink, weight = 400, anchor = 'start') {
  svg.push(
    `<text x="${round(x)}" y="${y}" fill="${c}" font-size="${sz}" font-weight="${weight}" text-anchor="${anchor}">${str}</text>`,
  )
}
rect(0, 0, 1200, 640, '#071322')
rect(0, 0, 7, 640, blue)
text(34, 49, 'Frame delivery in combat', 32, ink, 700)
const adapter = baseline.software ? 'Software WebGL' : 'WebGL'
text(35, 81, `20 slots per fleet   /   ${adapter}   /   ${baseline.viewport.join(' × ')} HUD`, 17, muted)
rect(775, 38, 18, 13, amber)
text(804, 51, 'Over 50 ms')
rect(941, 38, 18, 13, blue)
text(970, 51, 'Over 25 to 50 ms')
text(775, 81, 'Bar length shows the share over 25 ms.', 17, muted)
rect(32, 107, 1136, 1, grid)
const step = maxRate <= 6 ? 1 : maxRate <= 12 ? 2 : maxRate <= 30 ? 5 : maxRate <= 60 ? 10 : 20
const stop = Math.max(step * 3, Math.ceil(maxRate / step) * step)
const x = (percent) => 360 + (372 * percent) / stop
text(36, 141, 'MISSION', 14, muted, 700)
text(218, 141, 'TIMING', 14, muted, 700)
for (let i = 0; i <= stop; i += step) {
  text(x(i), 141, i + '%', 14, muted, 600, 'middle')
  rect(x(i), 157, 1, 376, grid)
}
for (const [pos, label] of [
  [835, '>25 MS'],
  [946, 'FPS'],
  [1058, 'P95 MS'],
  [1166, 'P99 MS'],
])
  text(pos, 141, label, 14, muted, 700, 'end')
for (const [j, name] of names.entries()) {
  const y = 184 + j * 96
  if (j) rect(32, y - 32, 1136, 1, grid)
  text(36, y + 6, name, 20, ink, 700)
  text(36, y + 35, classes[runs[0][j].kind], 16, muted)
  for (let i = 0; i < 2; i++) {
    const line = y + 34 * i
    const m = runs[i][j].measured
    const total = (100 * m.over25ms) / m.frames,
      late = (100 * m.over50ms) / m.frames
    text(218, line + 6, i ? 'Uncapped' : 'Display', 17, i ? muted : ink, 500)
    rect(x(0), line - 8, x(late) - x(0), 16, amber)
    rect(x(late), line - 8, x(total) - x(late), 16, blue)
    const series = [
      total.toFixed(1) + '%',
      m.fps.toFixed(1),
      m.intervalMs.p95.toFixed(1),
      m.intervalMs.p99.toFixed(1),
    ]
    for (const [k, right] of [835, 946, 1058, 1166].entries())
      text(right, line + 6, series[k], 18, k === 0 ? blue : ink, k === 0 ? 700 : 400, 'end')
  }
}
rect(32, 554, 1136, 1, grid)
text(35, 588, 'At 60 FPS a frame lasts 16.7 ms. Each bar counts frames that took longer than 25 ms.', 17, ink)
text(
  35,
  617,
  'P95 and P99 show the time within which 95% and 99% of frames arrived. Shorter intervals are better.',
  16,
  muted,
)
svg.push('</g></svg>')
writeFileSync(out, svg.join('\n') + '\n')
console.log('Saved', out)
