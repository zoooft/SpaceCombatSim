import { asset } from '../assets'
import { distinctions, levels, missions, ships } from '../game/data'
import { available, type Profile, type Progress } from '../game/profile'
import { action, barTitle, clock, mast, number, profileHint, ribbon } from './structure'
import { icon, mark } from './icons'

const seal = `<svg viewBox="0 0 240 240" fill="none" class="flight-seal" aria-hidden="true">
  <g stroke="currentColor" stroke-width="1.3">
    <circle cx="120" cy="120" r="112" opacity=".19"/>
    <circle cx="120" cy="120" r="107" stroke-width="5" stroke-dasharray="1.5 5.5" opacity=".48"/>
    <path d="M21 116A99 99 0 0 1 219 116M45 185A99 99 0 0 0 195 185" opacity=".56"/>
    <path d="M9 120h29m164 0h29M120 7v30M61 44l12 15M179 44l-12 15" stroke-width="2.5"/>
    <path d="M17 135h35l29 29m-56-15h19l18 18m161-32h-35l-29 29m56-15h-19l-18 18" opacity=".9"/>
    <path d="m112 192 8-8 8 8-8 8Z"/>
  </g>
</svg>`

const stat = (k: string, v: string | number) => `<div><dt class="micro">${k}</dt><dd>${v}</dd></div>`
const title = (p: Progress) =>
  p.cleared ? 'Campaign complete' : 'Mission ' + number(p.unlocked) + ' unlocked'

export function logbook(profile: Profile, message: string) {
  const p = profile.progress
  const ship = ships[p.ship]
  const total = Object.keys(p.results).length
  const rows = levels
    .map((level) => {
      const stage = missions[level],
        entry = p.results[level]
      const distinction = distinctions[level],
        earned = p.ribbons.includes(level)
      const state = entry
        ? 'Cleared   /   ' + clock(entry.seconds)
        : level > p.unlocked
          ? 'Locked'
          : 'Ready for deployment'
      return `<li class="sortie-row ${entry ? 'flown' : ''}" style="--hue:${stage.color}">
      <div class="strip-shot"><img src="${asset('textures/sector-' + level + '.webp')}" alt=""><b>${number(level)}</b></div>
      <div class="sortie-label">
        <div class="micro">${stage.place} &nbsp; / &nbsp; ${state}</div>
        <h2>${stage.name}</h2>
        <div class="honor-note ${earned ? 'recorded' : ''}">${ribbon}${earned ? distinction.name : distinction.objective}</div>
      </div>
      ${
        entry
          ? `<dl class="sortie-score">
       ${stat('Kills', entry.kills)}${stat('Systems', entry.systems)}${stat('Saves', entry.saves)}${stat('Atlas', entry.carrier + '%')}
      </dl>`
          : '<span class="pending-line"></span>'
      }
    </li>`
    })
    .join('')
  const group = `<span class="micro"><span class="log-origin">ACS Atlas &nbsp; / &nbsp; </span>${profile.dev ? 'Simulation' : 'Service record'}</span>`
  return `<section aria-label="Flight log" class="page screen logbook">
    ${mast('Flight log', profile, group)}
    <div class="log-body">
      <div class="pilot-record">
        <div class="honor-seal">${seal}${mark}<span class="micro">Riftwing</span></div>
        <div class="record-banner">
          <div class="micro">${ship.code} &nbsp; / &nbsp; ${ship.frame}</div>
          <h1>${title(p)}</h1>
        </div>
        <dl class="pilot-score">
          ${stat('Cleared', total + ' / 4')}${stat('Ribbons', p.ribbons.length + ' / 4')}${stat('TP free', available(p))}
        </dl>
      </div>
      <div class="sortie-log">
        ${barTitle('Latest victory by sector')}
        <ul>${rows}</ul>
      </div>
    </div>
    <footer class="actions">
      <span class="log-status micro" role="status">${message || profileHint(profile)}</span>
      <span class="spacer"></span>
      ${profile.dev ? '' : action('export', 'Export save', 'download') + action('import', 'Import save', 'upload')}
      ${action('back', 'Missions', 'back', '', true)}
    </footer>
  </section>`
}

export function confirmBackup(candidate: Progress, active: Progress) {
  return `<section class="screen modal page backup-check" role="alertdialog" aria-label="Import campaign save">
    <div>
      <div class="micro">${icon('log')} Campaign transfer</div>
      <h1>Replace saved campaign?</h1>
      <p>This file will replace your current mission progress and talents. Your controls and settings stay the same.</p>
      <dl>
        ${[active, candidate]
          .map(
            (p, i) => `<div><dt class="micro">${i ? 'Backup' : 'Current'}</dt>
          <dd>${title(p)} &nbsp; · &nbsp; ${p.earned} TP &nbsp; · &nbsp; ${p.ribbons.length} ${p.ribbons.length === 1 ? 'ribbon' : 'ribbons'}</dd>
        </div>`,
          )
          .join('')}
      </dl>
      <div class="dialog-actions">${action('back', 'Cancel')}${action('restore', 'Import save', 'upload', '', true)}</div>
    </div>
  </section>`
}
