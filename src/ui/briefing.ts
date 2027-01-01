import { type Capital, sector } from '../game/capital'
import { classes, missions, ships, type Level, type ShipClass, REBUILD } from '../game/data'
import { gunRange, lockRange, penetration } from '../game/arsenal'
import type { Profile } from '../game/profile'
import type { Battle } from '../game/battle'
import { action, barTitle, legend, mast, number } from './structure'
import { icon, silhouette } from './icons'
import { mapHull, scaleLabel } from './schematics'
import { Scope, steel, sm, hot, bright, md, cool, mono } from './scope'
import { hullValue, rangeText } from './telemetry'

const plans = {
  1: [
    [
      'Break the shield',
      'Aim at the three generator collars. Stray fire against the barrier deals very little damage.',
    ],
    [
      'Cover the bombers',
      'Only allied torpedoes and Atlas can break the gold seals. Hunt Talon to keep the bomber runs going.',
    ],
    [
      'Chase the corvette',
      'When Harbinger withdraws, break Sable’s shield. Silence the siege gun and cut its drives.',
    ],
  ],
  2: [
    [
      'Cut the repair link',
      'Concentrate fire on one generator at a time. The carrier pair repairs damaged shields every 16 seconds.',
    ],
    [
      'Close the launch bays',
      'After the shield falls, destroy a hangar to stop the link. A disabled bay delays new enemy wings.',
    ],
    [
      'Protect Atlas',
      'Switch your wing to Guard Atlas if its shields dip. Intercept bomber runs or bring the Gunship home for repairs.',
    ],
  ],
  3: [
    [
      'Break four pylons',
      'The pylons are spread across the outer ring. Hold boost and stop firing to cruise between sectors.',
    ],
    [
      'Dismantle the rings',
      'Break four flak mounts to stop ion waves. Silence both heavy batteries. Evade pulses, brace or shelter in the trench.',
    ],
    [
      'Enter the trench',
      'Approach from either end. Stay between the walls, line up the reactor, then pull clear of its collar.',
    ],
  ],
  4: [
    [
      'Breach the shield',
      'Escort bombers to open Harbinger’s seals. The corvette Warden is an optional escort target.',
    ],
    [
      'Stop the lance',
      'Prioritize the bridge when the lance begins charging. Strip the batteries, engines and flak grid.',
    ],
    [
      'Finish the flagship',
      'Open the reactor and keep our bombers alive. Fleet strikes must break three core seals before the final hit.',
    ],
  ],
} as const

const specialties: Record<ShipClass, [string, string]> = {
  interceptor: [
    'Air superiority',
    'Ion bursts disrupt light craft. Surge resets flares, heat and boost. Hunt Talon for fleet salvos.',
  ],
  strike: [
    'Multirole',
    'Turn on pursuing fighters, then fire guided salvos at corvettes, flak turrets and open hangars.',
  ],
  bomber: [
    'Capital assault',
    'Lock torpedoes at long range. Use clusters up close and let the tail gun cover your exit.',
  ],
  gunship: [
    'Fleet support',
    'Strafe and brace for impact. Repair, rearm and overcharge nearby allies. One per side, three slots and a ' +
      REBUILD +
      's rebuild.',
  ],
}
const fmt = (n: number) => Math.round(n * 1000) / 10 + '%'

function row(c: Capital, id: ShipClass, selected: ShipClass, level: Level, b?: Battle) {
  const f = ships[id]
  const shell = penetration(id, c.kind, null, 'laser')
  const locked = id === 'gunship' && level === 1
  const rebuilding = id === 'gunship' && !!b && b.roster.rebuild[0] > 0
  const mark = locked ? 'Mission 02' : rebuilding ? 'Rebuild' : f.frame
  return `<button data-action="craft" data-id="${id}" class="choice-row" aria-pressed="${selected === id}" ${locked || rebuilding ? 'disabled' : ''}>
   ${silhouette(id)}
   <span class="row-label"><strong>${f.name}</strong><span class="micro" data-airframe="${id}">${mark}</span></span>
   <span>${f.speed}<small> / ${f.boost}</small></span>
   <span>${Math.round((f.turn * 180) / Math.PI)}°</span>
   <span>${f.shield}<small> / ${f.hull}</small></span>
   <span>${rangeText(gunRange(id))}</span>
   <span>${rangeText(lockRange(id))}</span>
   <span class="armor-stat ${shell < 0.15 ? 'weak' : shell >= 0.6 ? 'strong' : ''}">${fmt(shell)}</span>
   ${locked ? icon('lock') : rebuilding ? icon('reload') : selected === id ? icon('check') : ''}
 </button>`
}

export function briefing(profile: Profile, level: Level, kind: ShipClass, index: number, b?: Battle) {
  const fleet = sector(level)
  const ship = fleet[index] ?? fleet[1]
  const mission = missions[level]
  const [role, ability] = specialties[kind]
  const live = b ? '<span class="battle-live micro"><i></i>Live battle</span>' : ''
  const switches = fleet
    .slice(1)
    .map(
      (c) =>
        `<button class="micro" data-action="intel" data-id="${fleet.indexOf(c)}" aria-pressed="${ship === c}">${c.name}</button>`,
    )
    .join('')
  return `<section class="page screen briefing" aria-label="Sortie briefing">
  ${mast('Sortie briefing', profile, '<div class="intel-tabs">' + switches + '</div>', live)}
  <div class="intel-scroll">
   <div class="intel-top">
     <div class="intel-plan">
       <div class="micro overline">0${level} &nbsp; / &nbsp; ${mission.place} &nbsp; / &nbsp; ${mission.area}</div>
       <h1>${mission.name}</h1>
       <ol>${plans[level].map(([name, tactic], i) => `<li><b>${number(i + 1)}</b><div><h3>${name}</h3><p>${tactic}</p></div></li>`).join('')}</ol>
     </div>
     <figure class="blueprint">
       <figcaption><b>${ship.name}</b><span class="micro">${ship.label}</span><i class="spacer"></i><span class="micro">${scaleLabel(ship)}</span></figcaption>
       <canvas id="plan" width="1352" height="452" aria-label="Top view of ${ship.name}, length ${scaleLabel(ship)}"></canvas>
       <div class="rated"><span>${icon('shield')}<span>Shield</span> ${hullValue(ship.maxShield)}</span><span>${icon('hull')}<span>Hull</span> ${hullValue(ship.maxHull)}</span><span>${icon('target')}<span>Systems</span> ${ship.points.length}</span></div>
     </figure>
   </div>
   <div class="comparison">
     ${barTitle('Compare craft &nbsp; / &nbsp; ' + ship.name + ' armor')}
     <div class="choice-row row-header"><span></span><span>Airframe</span><span>m/s / boost</span><span>Turn / s</span><span>SHD / hull</span><span>Guns</span><span>Lock</span><span>Gun pen.</span></div>
     ${classes.map((id) => row(ship, id, kind, level, b)).join('')}
     <div class="brief-notes">
       <p><b>${role}</b> ${ability}</p>
       <p><b>Gun penetration</b> Cannon damage that gets through at close range. Three fighter kills or one Talon kill call a fleet salvo.</p>
     </div>
   </div>
  </div>
  <footer class="actions">
   <div class="legends micro">${legend('1–4', 'Select craft')}${fleet.length === 3 ? legend('← →', 'Switch target') : ''}</div>
   <span class="spacer"></span>
   ${action('recon', '3D Recon', 'inspect', 'V')}
   ${action('back', 'Return to hangar', 'back', 'Esc', true)}
  </footer>
 </section>`
}

export function drawBlueprint(level: Level, index: number) {
  const canvas = document.getElementById('plan') as HTMLCanvasElement | null
  if (!canvas) return
  const fleet = sector(level)
  const c = fleet[index] ?? fleet[1]
  const scale = Math.min(
    2,
    Math.max(0.45, Math.min(canvas.clientWidth / 676, canvas.clientHeight / 226) * devicePixelRatio),
  )
  canvas.width = Math.round(676 * scale)
  canvas.height = Math.round(226 * scale)
  const d = new Scope(canvas)
  const brush = d.c
  brush.scale(scale, scale)
  const label = canvas.clientWidth < 419 ? mono(16) : sm
  brush.textBaseline = 'middle'
  const gen = c.find('shield')
  const x = 338,
    y = 109
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 24; j++) d.rect(22 + j * 27.5, i ? 212 : 6, 1.14, j % 4 ? 2 : 6, '#acc9ee7a')
  }
  d.line(12, y, 664, y, '#62dbff40')
  d.line(x, 14, x, 211, '#62dbff40')
  mapHull(d, c, x, y, 507, 190, gen?.id ?? -1)
  d.text('ARMOR SCAN', 16, 25, label, steel)
  d.text('TOP', 660, 25, label, steel, 'right')
  d.text('◆', 16, 189, md, hot)
  d.text(c.station ? 'PYLONS' : 'SHIELDS', 33, 189, label, bright)
  d.text('◇', 16, 205, md, cool)
  d.text('CORE', 33, 205, label, bright)
  d.text('DESIGN LIMITS', 660, 204, label, steel, 'right')
}

export function updateBriefing(b: Battle) {
  if (b.level === 1) return
  const field = document.querySelector<HTMLElement>('[data-airframe="gunship"]')
  const button = field?.closest('button')
  if (!field || !button) return
  const wait = Math.ceil(b.roster.rebuild[0])
  if (wait <= 0 && button.disabled) {
    button.disabled = false
    button.querySelector('.ico')?.remove()
  }
  field.textContent = wait > 0 ? 'Rebuild · ' + wait + 's' : ships.gunship.frame
}
