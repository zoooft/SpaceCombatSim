import { asset } from '../assets'
import type { Battle } from '../game/battle'
import { distinctions, levels, missions, type Level } from '../game/data'
import type { Profile } from '../game/profile'
import { icon, mark } from './icons'
import { ribbon, mast, legend, devToggle, number, clock, action, profileHint } from './structure'

const summaries = {
  1: 'Take down the flagship’s shields and break through the blockade.',
  2: 'Breach the launch decks. Destroy both carriers in the ring plane.',
  3: 'Clear two defense rings and strike the reactor inside the trench.',
  4: 'Trap the Harbinger in the eclipse and finish the hunt.',
}
const resolved = {
  1: 'The blockade is broken. The Harbinger escaped into Cinder Reach, where two carriers guard its trail.',
  2: 'Both carriers are gone. Their flight logs point to a repair station above Silex.',
  3: 'The Spindle has fallen. We’ve picked up the Harbinger’s drive signature near Umbra.',
  4: 'The Harbinger is gone. The passage is clear. Bring the wing home.',
}
const medal = (
  l: Level,
) => `<svg class="medal" viewBox="0 0 82 84" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2">
  <path d="M41 2 77 22 77 61 41 82 5 61 5 22Z" fill="currentColor" opacity=".12"/><path d="M42 5 76 24V60L41 79 6 60V24L40 5"/>
  <path d="M40 11 70 27M70 57 41 73 12 57M12 27 41 11" opacity=".54"/>
  <path d="M41 15 62 54 45 43 41 28 37 43 20 54Z" stroke="none" fill="currentColor"/>
  <path d="M41 38 48 53 41 62 34 53Z" stroke="none" fill="currentColor"/>
  ${levels
    .slice(0, l)
    .map((_, i) => `<path d="M${41 + 5 * (i - (l - 1) * 0.5) - 1.2} 66h2.4" stroke-width="3"/>`)
    .join('')}
</svg>`

export function selection(profile: Profile) {
  const p = profile.progress
  const tally = levels.filter((level) => p.results[level]).length
  const line = `<span class="micro season-count">${number(tally)} / 04 &nbsp; Cleared</span>
    <button class="log-link" data-action="logbook" title="Flight log [L]">${icon('log')}Flight log</button>`
  return `<section aria-label="Mission select" class="page screen sector-select">
    ${mast('Mission select', profile, line)}
    <div class="sector-roll">
      ${levels
        .map((level) => {
          const m = missions[level],
            record = p.results[level],
            locked = p.unlocked < level
          const earned = p.ribbons.includes(level)
          const state = locked
            ? 'Locked'
            : earned
              ? 'Decorated'
              : record
                ? 'Cleared'
                : profile.dev
                  ? 'Available'
                  : 'Ready'
          return `<button data-action="mission" data-level="${level}" ${locked ? 'disabled' : ''}
          class="plate${p.selected === level ? ' next-stage' : ''}" style="--spot:${m.color}"
          aria-label="${number(level)} · ${m.name} · ${state}">
          <img draggable="false" src="${asset(`textures/sector-${level}.webp`)}" alt="">
          <span class="plate-shade"></span>
          <span class="sector-top">
            <span class="plate-index">${number(level)}</span>
            <span class="plate-state micro">${earned ? ribbon : icon(locked ? 'lock' : record ? 'check' : 'target')}${state}</span>
          </span>
          <span class="plate-order">
            <span class="micro">${m.place} &nbsp; / &nbsp; ${m.area}</span>
            <strong>${m.name}</strong>
            <span class="plate-copy">${summaries[level]}</span>
          </span>
          <span class="plate-open micro">${locked ? 'Clear mission ' + number(level - 1) : record ? clock(record.seconds) + ' · ' + record.kills + (record.kills === 1 ? ' kill' : ' kills') : 'Enter hangar'}
            ${icon(locked ? 'lock' : 'proceed')}</span>
        </button>`
        })
        .join('')}
    </div>
    <div class="actions">
      <div class="legends micro">${legend('← →', 'Navigate')}${legend('Enter', 'Select')}${legend('Esc', 'Back')}</div>
      <span class="spacer"></span>
      <div class="micro save-hint">${profileHint(profile)}</div>${devToggle(profile)}
    </div>
  </section>`
}
function count(label: string, n: string | number, hot = false) {
  return `<li><span class="micro">${label}</span><strong${hot ? ' class="bright"' : ''}>${n}</strong></li>`
}
export function outcome(profile: Profile, b: Battle) {
  const { level, won, record: r } = b
  const victory = won && level === 4
  const ribbonText = b.decorated
    ? distinctions[level].name + ' · +2 TP'
    : profile.progress.ribbons.includes(level)
      ? distinctions[level].name
      : 'Bonus · ' + distinctions[level].objective
  const endTitle = b.withdrawn
    ? 'Strike wing lost'
    : !won
      ? 'Carrier lost'
      : victory
        ? 'Victory'
        : 'Mission clear'
  const lead = b.withdrawn
    ? 'The last allied siege craft fell with Harbinger’s armor still sealed. Defend the launch bay and battery on Atlas, or escort the bombers to the reactor.'
    : !won
      ? 'The Atlas went down under enemy fire. Intercept bombers and silence heavy batteries to keep your carrier in the fight.'
      : resolved[level]
  return `<section class="result page screen ${won ? 'won' : 'failure'} ${victory ? 'victory' : ''}" aria-label="Mission results">
    <header class="mast">${mark}<strong>${victory ? 'Campaign complete' : 'Flight report'}</strong>
      <span class="spacer"></span><span class="micro">${profile.dev ? 'Dev sortie' : profileHint(profile)}</span><button class="log-link recorder-link" data-action="recorder" title="Flight recorder [I]">${icon('log')}Recorder</button></header>
    <div class="report">
      <div class="overline micro">Mission ${number(level)} &nbsp; / &nbsp; ${missions[level].name}</div>
      <h1>${endTitle}</h1>
      <p>${lead}</p>
      ${level === 1 && won ? `<div class="new-gun">${icon('plus')} <strong>Unlocked</strong> Assault Gunship</div>` : ''}
      <ul class="tally">
        ${count('Flight time', clock(r.seconds))}
        ${count('Ships down', r.kills)}
        ${count('Hardpoints', r.systems)}
        ${count('Wing saves', r.saves)}
        ${count('Aces down', r.aces)}
        ${count('Losses', r.deaths)}
        ${count('Atlas hull', r.carrier + '%')}
        ${count('Talents', '+' + r.points + ' TP', true)}
      </ul>
      ${won ? `<div class="ribbon-result micro ${profile.progress.ribbons.includes(level) ? 'decorated' : ''}">${ribbon} ${ribbonText}</div>` : ''}
    </div>
    ${victory ? `<div class="honors">${levels.map((n) => `<span class="${profile.progress.results[n] ? 'earned' : ''}">${medal(n)}</span>`).join('')}<p class="micro">Riftwing &nbsp; / &nbsp; Service record</p></div>` : ''}
    <div class="actions">
      ${action('home', 'Main menu', 'home')}
      ${victory ? action('retry', 'Replay', 'reload') : action('missions', 'Missions', 'missions')}
      <span class="spacer"></span>
      ${action(!won ? 'retry' : victory ? 'missions' : 'next', !won ? 'Retry' : victory ? 'Mission select' : 'Next mission', !won ? 'reload' : victory ? 'missions' : 'next', 'Enter', true)}
    </div>
  </section>`
}
