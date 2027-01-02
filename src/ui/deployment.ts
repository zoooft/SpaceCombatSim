import type { LaunchTarget } from '../game/planning'
import type { Battle } from '../game/battle'
import { classes, distinctions, missions, ships, type Level, type ShipClass, type Side } from '../game/data'
import { actionName, ordnance as touchWeapon } from './touch'
import { gunRange } from '../game/arsenal'
import { available, type Profile } from '../game/profile'
import { icon, silhouette } from './icons'
import { mast, tool, legend, barTitle, chunks, number, ribbon } from './structure'

function readout(name: string, stat: number, unit: string, cap: number, art: string) {
  return `<li class="stat">${icon(art)}<div><strong>${stat}<small>${unit}</small></strong>
    <span class="micro">${name}</span></div>
    ${chunks(Math.max(1, Math.round((10 * stat) / cap)), 10)}
   </li>`
}
function shipName(kind: ShipClass, newFrame: boolean) {
  const spec = ships[kind]
  return `<div class="callsign"><div class="micro">${spec.code} &nbsp; / &nbsp; ${spec.slots} slot${spec.slots === 1 ? '' : 's'}${spec.slots === 3 ? ' · Limit 1' : ''}</div>
    <h2>${spec.frame}</h2>
    <div class="description">${spec.role}</div>
    ${newFrame && kind === 'gunship' ? '<span class="commissioned micro">New airframe</span>' : ''}
  </div>`
}
const instructions: Record<ShipClass, string[]> = {
  interceptor: [
    'Aim ahead at the green pip. Repeaters shred light craft but barely dent flagship armor.',
    'Track an ace for a four-shot ion burst that drains shields and disrupts pursuit.',
    'Refill boost, vent your guns and reset flares. Overdrive lasts five seconds.',
  ],
  strike: [
    'Follow the green pip in a turning fight. These guns can also strip corvette mounts.',
    'Keep the target inside the reticle until the ring closes. Fire from inside a field to bypass it.',
    'Fire four missiles together. Lock first for guidance. The salvo draws from its own reserve.',
  ],
  bomber: [
    'Lead moving targets. Sweep the flak guns before turning in for a bomb run.',
    'Hold aim inside 1.06 km for 1.5s to lock. For a free drop, put the arc on the mount.',
    'Release eleven bomblets below the keel. Bank to spread them across a row of defenses.',
  ],
  gunship: [
    'Cut down fighters with the forward guns. Take a turret for independent aim and autopilot.',
    'Lock onto a mount and fire rocket pairs. Cross the shield before the salvo to hit armor.',
    'Repair nearby allies and Atlas. Overcharge refills ordnance and boosts guns for eight seconds.',
  ],
}

function payload(kind: ShipClass) {
  const spec = ships[kind]
  const button = (i: number, iconKey: string, tag: string, title: string) =>
    `<li><button data-action="equipment" data-id="${i}" aria-pressed="false" aria-label="Inspect ${title}">
    ${icon(iconKey)}<span><span class="micro">${tag}</span><strong>${title}</strong></span></button></li>`
  return `<div class="loadout-title micro">Inspect equipment <span>Q / E</span></div>
  <ul class="weapons">
    ${button(1, 'primary', 'Primary', spec.primary)}
    ${button(2, 'secondary', 'Secondary · ×' + spec.payload, spec.secondary)}
    ${button(3, kind === 'gunship' ? 'plus' : 'node', kind === 'gunship' ? 'Ability &nbsp; F / R' : 'Ability &nbsp; F', kind === 'gunship' ? 'Repair / Overcharge' : spec.ability)}
  </ul>`
}

export function inspectEquipment(kind: ShipClass, selected: number, newFrame: boolean, touch: boolean) {
  const plate = document.getElementById('nameplate')
  if (!plate) return
  for (const item of document.querySelectorAll<HTMLButtonElement>('.weapons button'))
    item.setAttribute('aria-pressed', String(Number(item.dataset.id) === selected))
  const page = plate.closest('.flight-deck')!
  page.classList.toggle('examining', !!selected)
  if (!selected) {
    plate.innerHTML = shipName(kind, newFrame)
    return
  }
  const spec = ships[kind]
  const gun = selected === 1,
    ordnance = selected === 2
  const action = touch
    ? gun
      ? 'Fire'
      : ordnance
        ? touchWeapon[kind]
        : kind === 'gunship'
          ? 'Repair / Charge'
          : actionName[kind]
    : gun
      ? 'LMB  /  RT'
      : ordnance
        ? 'RMB  /  LT'
        : kind === 'gunship'
          ? 'F + R  /  X + B'
          : 'F  /  X'
  const label = gun ? spec.primary : ordnance ? spec.secondary : spec.ability
  const metric = gun ? gunRange(kind) + ' m' : ordnance ? spec.lockTime.toFixed(2) + 's lock' : spec.frame
  plate.innerHTML = `<div class="callsign"><div class="micro">${action} &nbsp; · &nbsp; ${metric}</div>
    <h2>${label}</h2>
    <div class="description">${instructions[kind][selected - 1]}</div></div>`
}
function stats(kind: ShipClass) {
  const spec = ships[kind]
  return `<ul class="specs">
   ${readout('Speed', spec.speed, ' m/s', ships.interceptor.speed, 'speed')}
   ${readout('Shields', spec.shield, '', ships.gunship.shield, 'shield')}
   ${readout('Hull', spec.hull, '', ships.gunship.hull, 'hull')}
  </ul>`
}
function teamLine(team: Side, active: number) {
  return `<div class="fleet-line ${team ? 'hostile' : ''}">
    <span class="micro">${team ? 'Hostile' : 'Allied'}</span>${chunks(active)}
    <b>${active} / 20</b>
  </div>`
}
function strength(b?: Battle) {
  const allied = b?.roster.slots(0, false) ?? 20,
    foe = b?.roster.slots(1, false) ?? 20
  return teamLine(0, allied) + teamLine(1, foe)
}
function flightList(level: Level, kind: ShipClass, newFrame: boolean, b?: Battle) {
  const count = (craft: ShipClass) => b?.roster.count(0, craft) ?? 0
  return classes
    .map((id, i) => {
      const item = ships[id],
        on = kind === id,
        heavy = id === 'gunship'
      const locked = heavy && level === 1
      const rebuilding = heavy && b && b.roster.rebuild[0] > 0
      const tag = locked
        ? 'Mission 02'
        : rebuilding
          ? 'Rebuild · ' + Math.ceil(b.roster.rebuild[0]) + 's'
          : b
            ? count(id) + ' in flight'
            : item.frame
      return `<button class="choice${on ? ' selected' : ''}" data-action="craft" data-id="${id}" aria-pressed="${on}"
      ${locked || rebuilding ? 'disabled' : ''}>
      ${silhouette(id)}
      <span class="choice-main"><strong>${item.name}</strong><span class="micro" data-field="${id}">${tag}</span></span>
      ${locked || rebuilding ? icon(locked ? 'lock' : 'reload') : newFrame && heavy ? '<small class="micro unlock">New</small>' : on ? icon('chev') : `<kbd>${i + 1}</kbd>`}
    </button>`
    })
    .join('')
}

export function deployment(profile: Profile, level: Level, kind: ShipClass, b?: Battle, mark = '') {
  const stage = missions[level],
    points = available(profile.progress)
  const earned = profile.progress.ribbons.includes(level)
  const newFrame = !b && profile.commissionsGunship(level)
  const bonus = distinctions[level]
  const title = b ? (b.destroyed ? 'Redeploy' : 'Docked') : 'Hangar'
  const status = b
    ? `<span class="battle-live micro"><i></i>Live battle</span>`
    : `<span class="micro dock-title">ACS Atlas &nbsp; / &nbsp; Flight deck</span>`
  const extra = `<button data-action="briefing" class="skill-route brief-link" title="Sortie briefing [I]" aria-label="Briefing and ship comparison">${icon('missions')}<span>Briefing</span></button>
    <button class="skill-route" data-action="talents">${icon('node')}Talents<span class="micro">${points} TP</span></button>
   ${tool('controls', 'Flight controls', 'keyboard')}${tool('settings', 'Settings')}`
  return `<section class="page flight-deck screen${b ? ' live' : ''}" aria-label="Deployment hangar">
    ${mast(title, profile, extra, status)}
    <div id="orbit-glass" title="Drag to rotate"></div>
    <div class="brief">
      <div class="overline micro${b?.destroyed ? ' loss-label' : ''}">${b?.destroyed && b.recorder.finisher ? 'Lost to &nbsp; / &nbsp; ' + b.recorder.finisher : 'Mission ' + number(level) + ' &nbsp; / &nbsp; ' + stage.place}</div>
      <h1>${stage.name}</h1>
      <p id="orders" ${mark ? 'hidden' : ''}>${b ? b.primary + ' · ' + b.detail : stage.orders}</p>
      ${mark ? `<button class="launch-mark" data-action="clearTarget" title="Clear launch target" aria-label="Clear launch target ${mark}">${icon('target')}<span>Launch target<strong>${mark}</strong></span><b>×</b></button>` : ''}
    </div>
    <div class="roster">
      ${barTitle('Select craft')}
      <nav id="airframes" aria-label="Ship class">${flightList(level, kind, newFrame, b)}</nav>
    </div>
    <div class="equipment-pin" aria-hidden="true"></div>
    <div id="nameplate" aria-live="polite">${shipName(kind, newFrame)}</div>
    <div class="inspect micro">${icon('inspect')} Drag to rotate</div>
    <div id="specs">${stats(kind)}</div>
    <div class="deployment-belt">
      <div class="slots">
        ${barTitle('Fleet slots')}
        <div id="strength">${strength(b)}</div>
      </div>
      <div id="systems">${payload(kind)}</div>
    </div>
    <div class="actions">
      <div class="legends micro">${legend('1–4', 'Select ship')}${legend('I', 'Briefing')}${legend('Y', 'Talents')}${legend('Esc', b ? 'Pause' : 'Back')}</div>
      <div class="spacer"></div>
      ${
        b
          ? ''
          : `<div class="optional${earned ? ' decorated' : ''}">
        ${ribbon}<div><span class="micro">${earned ? 'Commendation earned' : 'Bonus on victory · +2 TP'}</span>
        <strong>${earned ? bonus.name : bonus.objective}</strong></div></div>`
      }
      <div class="launch-state micro" id="launch-state"></div>
      <button class="action primary launch" data-action="launch">${icon('start')}<span id="launch-text">${b ? 'Relaunch' : 'Launch'}</span><kbd>Enter</kbd><span class="slashes"></span></button>
    </div>
  </section>`
}

export function reselect(level: Level, kind: ShipClass, b?: Battle, newFrame = false) {
  const list = document.getElementById('airframes')
  if (!list) return
  list.closest('.flight-deck')?.classList.remove('examining')
  list.innerHTML = flightList(level, kind, newFrame, b)
  document.getElementById('systems')!.innerHTML = payload(kind)
  document.getElementById('specs')!.innerHTML = stats(kind)
  document.getElementById('nameplate')!.innerHTML = shipName(kind, newFrame)
}
function replace(id: string, value: string) {
  const el = document.getElementById(id)!
  if (el.textContent !== value) el.textContent = value
}

export function deploymentTick(kind: ShipClass, b: Battle, mark: LaunchTarget) {
  if (mark.label && !mark.resolve(b)) {
    mark.clear()
    document.querySelector('.launch-mark')?.remove()
    const orders = document.getElementById('orders')
    if (orders) orders.hidden = false
  }
  const button = document.querySelector<HTMLButtonElement>('[data-action=launch]')
  if (!button) return
  const delay = Math.ceil(b.player.respawn)
  button.disabled = delay > 0 || !b.roster.available(kind, 0)
  replace('launch-text', delay > 0 ? 'Ready in ' + delay + 's' : 'Relaunch')
  const wait = Math.ceil(b.roster.rebuild[0])
  const foe = Math.ceil(b.roster.rebuild[1])
  replace(
    'launch-state',
    wait > 0
      ? 'Gunship rebuild · ' + wait + 's'
      : foe > 0
        ? 'Hostile gunship offline · ' + foe + 's'
        : 'Atlas integrity · ' + Math.ceil(100 * b.atlas.integrity) + '%',
  )
  replace('orders', b.primary + ' · ' + b.detail)
  const stats = document.getElementById('strength')!
  const stamp = b.roster.slots(0, false) + '-' + b.roster.slots(1, false)
  if (stats.dataset.stamp !== stamp) {
    stats.dataset.stamp = stamp
    stats.innerHTML = strength(b)
  }
  for (const id of classes) {
    if (id === 'gunship' && b.level === 1) continue
    const count = document.querySelector<HTMLElement>('[data-field=' + id + ']')!
    const content =
      id === 'gunship' && wait ? 'Rebuild · ' + wait + 's' : b.roster.count(0, id) + ' in flight'
    if (id === 'gunship' && !wait && count.closest('button')!.disabled) {
      document.getElementById('airframes')!.innerHTML = flightList(b.level, kind, false, b)
      return
    }
    if (count.textContent !== content) count.textContent = content
  }
}
