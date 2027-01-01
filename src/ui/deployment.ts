import type { Battle } from '../game/battle'
import { classes, distinctions, missions, ships, type Level, type ShipClass, type Side } from '../game/data'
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
function payload(kind: ShipClass) {
  const spec = ships[kind]
  return `<div class="loadout-title micro">Equipped</div>
  <ul class="weapons">
    <li>${icon('primary')}<div><span class="micro">Primary</span><strong>${spec.primary}</strong></div></li>
    <li>${icon('secondary')}<div><span class="micro">Secondary · ×${spec.payload}</span><strong>${spec.secondary}</strong></div></li>
    <li>${icon(kind === 'gunship' ? 'plus' : 'node')}<div><span class="micro">Ability &nbsp; ${kind === 'gunship' ? 'F / R' : 'F'}</span><strong>${kind === 'gunship' ? 'Repair / Overcharge' : spec.ability}</strong></div></li>
  </ul>`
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

export function deployment(profile: Profile, level: Level, kind: ShipClass, b?: Battle) {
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
      <p id="orders">${b ? b.primary + ' · ' + b.detail : stage.orders}</p>
    </div>
    <div class="roster">
      ${barTitle('Select craft')}
      <nav id="airframes" aria-label="Ship class">${flightList(level, kind, newFrame, b)}</nav>
    </div>
    <div id="nameplate">${shipName(kind, newFrame)}</div>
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
  list.innerHTML = flightList(level, kind, newFrame, b)
  document.getElementById('systems')!.innerHTML = payload(kind)
  document.getElementById('specs')!.innerHTML = stats(kind)
  document.getElementById('nameplate')!.innerHTML = shipName(kind, newFrame)
}
function replace(id: string, value: string) {
  const el = document.getElementById(id)!
  if (el.textContent !== value) el.textContent = value
}

export function deploymentTick(kind: ShipClass, b: Battle) {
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
      reselect(b.level, kind, b)
      return
    }
    if (count.textContent !== content) count.textContent = content
  }
}
