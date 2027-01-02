import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const load = (name) => JSON.parse(readFileSync('artifacts/' + name + '.json', 'utf8')).filter((x) => x.evade)
// Run the balance suite once on its default seeds, then with TALENT_PATHS=1.
const groups = [load('balance'), load('talent-paths')]
const metrics = ['Blockade', 'Carriers', 'Citadel', 'Reckoning']
const color = ['#62e4ff', '#ff934c', '#fbf7e8', '#77e8b1']
const kinds = ['interceptor', 'strike', 'bomber', 'gunship']
const names = ['Interceptor', 'Strike Fighter', 'Bomber', 'Gunship']
const marker = [
  '<path d="M0 -6.4 5.7 0 0 6.4 -5.7 0Z"/>',
  '<path d="M0 -7 6 5 -6 5Z"/>',
  '<rect x="-4.8" y="-4.8" width="9.6" height="9.6"/>',
  '<circle r="5.5"/><circle r="2.4" fill="#071321" stroke="none"/>',
]
// Keep the axis tied to the observed range if new balance runs are shorter or longer.
const clocks = groups.flat().map((r) => r.seconds / 60)
const low = Math.floor(Math.min(3, ...clocks)),
  high = Math.ceil(Math.max(11, ...clocks))
const inWindow = groups.map((g) => g.filter((r) => r.fiveToTen).length)
const x = (s) => 270 + ((s / 60 - low) / (high - low)) * 765
const num = (a) => +a.toFixed(2)
const duration = (sec) =>
  Math.floor(Math.round(sec) / 60) + ':' + String(Math.round(sec) % 60).padStart(2, '0')
let svg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 704" width="1200" height="704" role="img" aria-labelledby="charttitle chartdesc">\n'
svg +=
  '<title id="charttitle">Time to clear each mission, by starting ship and talent training</title>\n<desc id="chartdesc">Of 45 simulated flights in each group, ' +
  inWindow[0] +
  ' without talents and ' +
  inWindow[1] +
  ' with one complete talent branch took five to ten minutes.</desc>\n'
function rect(a, b, w, h, c = '#071321') {
  svg += '<rect x="' + a + '" y="' + b + '" width="' + w + '" height="' + h + '" fill="' + c + '"/>\n'
}
function label(a, b, str, c = '#f0f6ff', sz = 16, weight = 500, anchor = 'start', spacing = 0) {
  svg +=
    '<text x="' +
    a +
    '" y="' +
    b +
    '" fill="' +
    c +
    '" font-size="' +
    sz +
    '" font-weight="' +
    weight +
    '" text-anchor="' +
    anchor +
    '" letter-spacing="' +
    spacing +
    '">' +
    str +
    '</text>\n'
}
function symbol(i, a, b, title = '') {
  svg +=
    '<g transform="translate(' +
    a +
    ' ' +
    b +
    ')" stroke="#04111b" stroke-width=".8" fill="' +
    color[i] +
    '">' +
    (title ? '<title>' + title + '</title>' : '') +
    marker[i] +
    '</g>\n'
}
const white = '#eef5ff',
  steel = '#b6c9de',
  warm = '#ff9a58',
  teal = '#75e5cf'
rect(0, 0, 1200, 704, '#060e1c')
svg += '<g font-family="Arial, Liberation Sans, sans-serif">\n'
rect(32, 25, 5, 31, warm)
label(53, 51, 'Mission clear times', white, 30, 700)
label(364, 49, '90 FLIGHTS', steel, 14, 700, 'start', 1.7)
for (let i = 0; i < 4; i++) {
  const a = [561, 707, 875, 1011][i]
  symbol(i, a, 42)
  label(a + 16, 48, names[i], white, 17, 600)
}
for (let i = 0; i < 4; i++) {
  const y = 119 + 125 * i
  rect(32, y, 1136, 125, i % 2 ? '#0d192b' : '#091527')
  rect(x(300), y, x(600) - x(300), 125, i % 2 ? '#0e2b35' : '#0c2431')
  rect(32, y, 1136, 1, '#28384c')
  rect(175, y + 62, 993, 1, '#203148')
}
label(33, 101, 'SECTOR', steel, 13, 700, 'start', 1.6)
label(183, 101, 'BUILD', steel, 13, 700, 'start', 1.6)
label(1123, 101, 'IN RANGE', steel, 13, 700, 'middle', 1.2)
for (let i = low; i <= high; i++) {
  const pos = num(x(i * 60))
  rect(pos, 119, 1, 500, i === 5 || i === 10 ? '#50bcac' : '#2b4051')
  label(pos, 101, i + ':00', i >= 5 && i <= 10 ? teal : steel, 16, 700, 'middle')
}
rect(32, 619, 1136, 1, '#28384c')
for (const [idx, name] of metrics.entries()) {
  const top = 119 + idx * 125
  label(43, top + 49, '0' + (idx + 1), warm, 14, 700, 'start', 1.1)
  label(43, top + 77, name, white, 20, 700)
  for (const [k, group] of groups.entries()) {
    const rows = group.filter((r) => r.level === idx + 1)
    const baseY = top + 31 + k * 62
    label(184, baseY + 5, k ? 'Full' : 'Base', steel, 16, 600)
    const within = rows.filter((a) => a.fiveToTen).length
    label(
      1123,
      baseY + 6,
      within + ' / ' + rows.length,
      within === rows.length ? teal : white,
      17,
      700,
      'middle',
    )
    const used = []
    for (const r of rows.sort((a, b) => a.seconds - b.seconds)) {
      const i = kinds.indexOf(r.kind)
      const xx = num(x(r.seconds))
      const offset = [0, -12, 12, -24, 24, -6, 6, -18, 18].find((a) =>
        used.every(([x, y]) => Math.hypot(xx - x, y - a) >= 11.3),
      )
      assert.notEqual(offset, undefined)
      used.push([xx, offset])
      const hint = names[i] + ' · ' + (r.branch ?? 'Seed ' + r.seed) + ' · ' + duration(r.seconds)
      symbol(i, xx, baseY + offset, hint)
    }
  }
}
rect(33, 643, 13, 13, '#286354')
label(56, 656, 'Target range   5:00 – 10:00', teal, 16, 700)
label(340, 656, 'Base', white, 16, 700)
label(386, 656, 'No talents, three seeds', steel, 16)
label(610, 656, 'Full', white, 16, 700)
label(650, 656, 'All four perks of one branch, three branches', steel, 16)
label(
  33,
  686,
  'Each mark represents one flight. Times include respawns and cinematics. The Gunship is available from Mission 2.',
  steel,
  15,
)
svg += '</g>\n</svg>\n'
assert.ok(groups.every((g) => g.length === 45 && g.every((r) => r.phase === 'won')))
writeFileSync('docs/screens/mission-times.svg', svg)
console.log(svg.length, 'SVG characters')
