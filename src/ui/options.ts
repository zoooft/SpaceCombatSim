import type { Profile, Settings } from '../game/profile'
import type { Battle } from '../game/battle'
import { missions, type Level } from '../game/data'
import { action, barTitle, clock, legend, mast, number, profileHint, tool } from './structure'
import { icon, mark } from './icons'
import { tactics } from './tactics'

export const settingsOptions = {
  quality: [
    ['auto', 'Adaptive'],
    ['performance', 'Performance'],
    ['high', 'High'],
    ['ultra', 'Ultra'],
  ],
  controls: [
    ['relative', 'Direct mouse'],
    ['stick', 'Virtual stick'],
  ],
} as const
export function valueFor(key: keyof Settings, s: Settings) {
  if (key === 'controls' || key === 'quality') return settingsOptions[key].find((a) => a[0] === s[key])![1]
  if (typeof s[key] === 'boolean') return s[key] ? 'On' : 'Off'
  return Math.round(Number(s[key]) * 100) + '%'
}
export function settings(profile: Profile) {
  const s = profile.settings
  function row(label: string, key: keyof Settings, alt = '') {
    const value = s[key]
    const desc = alt ? `<span class="sub-option">${alt}</span>` : ''
    const title = `<span class="option-name">${label}${desc}</span>`
    if (typeof value === 'boolean')
      return `<button class="option" data-action="option" data-key="${key}" aria-checked="${value}" role="switch">${title}
      <span class="option-switch micro"><i></i><b>${valueFor(key, s)}</b></span></button>`
    if (typeof value === 'number')
      return `<label class="option">${title}
      <input type="range" data-key="${key}" aria-label="${label}" min="${key === 'sensitivity' ? 20 : 0}" max="${key === 'sensitivity' ? 250 : 100}" value="${Math.round(value * 100)}" step="1">
      <output class="micro">${valueFor(key, s)}</output></label>`
    return `<button class="option" data-action="option" data-key="${key}">${title}
      <span class="option-cycle micro">${icon('chev')}<b>${valueFor(key, s)}</b>${icon('chev')}</span></button>`
  }
  return `<section class="page screen options" aria-label="Settings">
    ${mast('Settings', profile, tool('full', 'Toggle fullscreen', document.fullscreenElement ? 'shrink' : 'full'))}
    <div class="option-groups">
      <div class="options-column">
        ${barTitle('Flight')}
        ${row('Steering', 'controls', 'Direct uses mouse motion. Stick follows cursor position.')}
        ${row('Sensitivity', 'sensitivity')}
        ${row('Invert pitch', 'invert')}
        ${row('Auto-level', 'autoLevel', 'Return to the horizon when you release roll.')}
        ${row('Aim assist', 'aimAssist', 'Correct small misses and track the next fighter.')}
        ${row('Flight hints', 'hints')}
        ${row('Camera shake', 'shake')}
        ${row('Controller rumble', 'rumble')}
      </div>
      <div class="options-column">
        ${barTitle('Video')}
        ${row('Quality', 'quality', 'Adaptive scales 3D resolution to maintain frame rate.')}
        ${row('Reduced motion', 'reducedMotion')}
        ${row('Performance meter', 'stats')}
        ${barTitle('Audio')}
        ${row('Mute audio', 'muted')}
        ${row('Master', 'volume')}
        ${row('Music', 'music')}
        ${row('Radio', 'radio')}
        ${row('Radio captions', 'captions')}
      </div>
    </div>
    <footer class="actions">
      <div class="legends micro">${legend('Esc', 'Return')}<span>${profileHint(profile)}</span></div>
      <div class="spacer"></div>
      ${action('defaults', 'Defaults', 'reload')}${action('back', 'Done', 'check', '', true)}
    </footer>
  </section>`
}

const keyboard = [
  [
    'Flight',
    'Mouse|Steer',
    '← → ↑ ↓|Keyboard steering',
    'W S|Throttle up / down',
    'A D|Roll or Gunship strafe',
    'Shift|Boost',
    'Space|Brake drift / turret zoom',
    'E|Evade or Gunship brace',
    'L|Toggle auto-level',
    'Z|Gunship pilot / turret',
  ],
  [
    'Weapons',
    'LMB J|Fire cannons',
    'RMB K|Launch secondary',
    'Q|Cycle targets in sight',
    'T|Close attackers / threats',
    'X|Talon / priority target',
    'H Y|Hardpoint / objective',
    'F|Ship ability',
    'R|Gunship overcharge',
    'C|Cycle wing orders',
  ],
  [
    'Systems',
    'G|Hold to return to bay',
    'V|Camera / swap turrets',
    'B|Hold to look back',
    'Tab|Map · click to target',
    'Esc P|Pause',
    'M|Mute audio',
    'N|Approach target as gunner',
    'F8 F9|Frame meter / dev mode',
    'I|Hangar briefing',
  ],
]
const controller = [
  [
    'Flight',
    'Left•stick|Steer',
    'Right•Y|Throttle',
    'Right•X|Roll or Gunship strafe',
    'RB|Boost',
    'LB|Brake drift / turret zoom',
    'View →|Gunship pilot / turret',
    'View ←|Gunner approach',
    'A|Evade or Gunship brace',
  ],
  [
    'Weapons',
    'RT|Fire cannons',
    'LT|Launch secondary',
    'Y|Reticle target',
    '↑|Nearest threat',
    'View ↑|Talon / priority target',
    '←|Cycle hardpoints',
    'X|Ship ability',
    'B|Gunship overcharge',
    'L3|Cycle wing orders',
  ],
  [
    'Systems',
    '↓|Hold to return',
    '→|Camera / swap turrets',
    'R3|Hold to look back',
    'View|Map · RT selects',
    'Menu|Pause',
    'View Y|Mission objective',
    'X|Hangar briefing',
    'A|Select',
    'B|Back',
  ],
]
const touch = [
  [
    'Flight',
    'Left•pad|Steer',
    '＋ −|Throttle up / down',
    'Boost|Afterburners',
    'Brake|Drift',
    'Evade|Roll & flares',
    'Brace|Gunship defense',
    'Gunner|Gunship turret',
    'Approach|Send copilot to target',
    'Zoom|Magnify gun sight',
  ],
  [
    'Weapons',
    'Fire|Cannons',
    'Bomb•/•etc.|Secondary weapon',
    'Target|Cycle in sight',
    'Threat|Cycle enemy craft',
    'Priority|Talon / bombers',
    'System|Capital targets',
    'Ability|Ship power',
    'Charge|Overcharge',
    'Wing|Cycle wing orders',
  ],
  [
    'Systems',
    'Objective|Mission target',
    'Dock|Hold to return',
    'View|Chase / nose',
    'Swap|Switch bow / aft',
    'Pilot|Take the helm',
    'Map|Hold and tap a target',
    'Ⅱ|Pause',
  ],
]
export type Guide = 'keyboard' | 'controller' | 'touch'
export const guides = ['keyboard', 'controller', 'touch', 'tactics'] as const
export type GuidePage = (typeof guides)[number]
export function controls(profile: Profile, guide: GuidePage) {
  const tabs = `<div class="guide-tabs" role="group" aria-label="Controls for">${guides.map((id) => `<button class="micro" aria-pressed="${id === guide}" data-action="guide" data-id="${id}">${id === 'keyboard' ? 'Mouse & keys' : id === 'controller' ? 'Gamepad' : id === 'touch' ? 'Touch' : 'Tactics'}</button>`).join('')}</div>`
  if (guide === 'tactics') return tactics(profile, tabs)
  const table = guide === 'keyboard' ? keyboard : guide === 'controller' ? controller : touch
  return `<section class="page screen handbook" aria-label="Flight controls">
    ${mast('Flight controls', profile, tabs)}
    <div class="guides">
      ${table
        .map(
          ([header, ...list]) => `<div class="control-block">${barTitle(header)}
        ${list
          .map((pair) => {
            const [keys, explanation] = pair.split('|')
            return `<div class="binding"><span>${explanation}</span><span class="bound">${keys
              .split(' ')
              .map((key) => `<kbd>${key.replace('•', ' ')}</kbd>`)
              .join('')}</span></div>`
          })
          .join('')}
      </div>`,
        )
        .join('')}
    </div>
    <div class="tips">
      <div>${icon('target')}<p>Aim at the green <b>lead pip</b>. A full ring locks ordnance. Turn across an incoming missile’s path to evade without rolling.</p></div>
      <div>${icon('shield')}<p>Cross the <b>shield</b> to hit hardware. Two kills or one ace call a salvo. See <b>Tactics</b> for the bomb arc and Gunship stations.</p></div>
    </div>
    <footer class="actions">
      <div class="legends micro">${legend('Esc', 'Return')}</div>
      <span class="spacer"></span>${action('settings', 'Settings', 'settings')}${action('back', 'Back', 'back', '', true)}
    </footer>
  </section>`
}

export function pause(b: Battle, profile: Profile) {
  const step = (action: string, symbol: string, label: string, hot = false) =>
    `<button class="main-link ${hot ? 'primary' : ''}" data-action="${action}">${icon(symbol)}${label}${hot ? '<span class="slashes"></span>' : ''}</button>`
  return `<section class="pause screen page" aria-label="Game paused">
    <div class="pause-panel">
      <div class="overline micro">Mission ${number(b.level)} &nbsp; / &nbsp; ${missions[b.level].name}</div>
      <h1>Paused</h1>
      <nav>
        ${step('resume', 'start', 'Resume', true)}
        ${step('controls', 'keyboard', 'Flight controls')}
        ${step('settings', 'settings', 'Settings')}
        ${step('restart', 'reload', 'Restart mission')}
        ${step('leave', 'home', 'Main menu')}
      </nav>
    </div>
    <div class="pause-story">
      ${mark}
      <h2>${b.primary}</h2>
      <p>${b.detail}</p>
      <div class="micro">Atlas &nbsp; ${Math.ceil(b.atlas.integrity * 100)}% &nbsp; · &nbsp; Time &nbsp; ${clock(b.time)}${profile.dev ? ' &nbsp; / &nbsp; DEV' : ''}</div>
    </div>
    <footer class="footer micro">${legend('Esc', 'Resume')}<span class="rule"></span>${legend('↑ ↓', 'Navigate')} ${legend('Enter', 'Select')}</footer>
  </section>`
}
export function abandon(restart: boolean) {
  return `<section class="screen modal page" role="alertdialog" aria-label="Leave current battle">
    <div><h1>${restart ? 'Restart mission?' : 'Leave the battle?'}</h1>
      <p>Your talent points are saved. This mission will restart from the beginning.</p>
      <div class="dialog-actions">${action('back', 'Cancel')}${action(restart ? 'retry' : 'home', restart ? 'Restart' : 'Leave', restart ? 'reload' : 'home', '', true)}</div>
    </div>
  </section>`
}
export function loading(level: Level, ship: string) {
  return `<section class="screen standby page" aria-label="Launching">
    <div class="launching">${mark}<span class="overline micro">Launch sequence &nbsp; / &nbsp; ${ship}</span>
      <h1>${missions[level].name}</h1>
      <div class="load-track"><i></i></div>
    </div>
  </section>`
}
