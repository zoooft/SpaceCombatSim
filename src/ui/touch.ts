import type { Craft } from '../game/actors'
import type { ShipClass } from '../game/data'
import { icon } from './icons'
const key = (code: string, label: string, symbol = '', cls = '') =>
  `<button aria-label="${label}" class="${cls}" data-hold="${code}">${symbol ? icon(symbol) : ''}<span>${label}</span></button>`

export const actionName = { interceptor: 'Surge', strike: 'Salvo', bomber: 'Cluster', gunship: 'Repair' }
export const ordnance = { interceptor: 'Ion', strike: 'Missile', bomber: 'Bomb', gunship: 'Rocket' }

export function touchPanel(kind: ShipClass) {
  return `<section class="touch-deck" aria-label="Touch controls">
    <div class="touch-system">${key('KeyP', 'Pause', 'pause', 'icon-only')}${key('Tab', 'Map')}${key('KeyC', 'Wing')}${key('KeyV', 'View')}${key('KeyG', 'Dock')}${kind === 'gunship' ? key('KeyZ', 'Gunner') : ''}</div>
    <div id="flight-pad"><i></i></div>
    <div class="touch-power">${key('KeyW', '+')}${key('KeyS', '−')}</div>
    <div class="touch-move">${key('ShiftLeft', 'Boost')}${key('Space', 'Brake')}${key('KeyE', kind === 'gunship' ? 'Brace' : 'Evade')}</div>
    <div class="touch-mission">${key('KeyY', 'Objective')}</div>
    <div class="touch-lock">${key('KeyX', 'Priority')}${key('KeyH', 'System')}${key('KeyT', 'Threat')}${key('KeyQ', 'Target')}</div>
    <div class="touch-fire">${key('KeyK', ordnance[kind], 'secondary', 'alt-gun')}${key('KeyJ', 'Fire', 'target', 'main-gun')}</div>
    <div class="touch-ability">${key('KeyF', actionName[kind])}${kind === 'gunship' ? key('KeyR', 'Charge') : ''}</div>
  </section>`
}

/** The elements are replaced on deployment or control-method changes.
 * Only change cooldown text when the visible number changes. */
export function updateTouch(root: Element, p: Craft, gunner = false) {
  const ability = (code: string, seconds: number, ready: string) => {
    const hi = Math.max(0, Math.ceil(seconds))
    const label = root.querySelector<HTMLElement>('[data-hold="' + code + '"] span')
    if (!label) return
    const text = hi ? hi + 's' : ready
    if (text === label.textContent) return
    label.textContent = text
    label.parentElement?.setAttribute('aria-label', ready)
    label.parentElement?.classList.toggle('recharging', !!hi)
  }
  ability('KeyE', p.evadeCd, p.kind === 'gunship' ? 'Brace' : 'Evade')
  ability('KeyF', p.specialCd, actionName[p.kind])
  if (p.kind === 'gunship') {
    ability('KeyR', p.pulseCd, 'Charge')
    ability('KeyZ', 0, gunner ? 'Pilot' : 'Gunner')
    ability('KeyV', 0, gunner ? 'Swap' : 'View')
    ability('Space', 0, gunner ? 'Zoom' : 'Brake')
    // Boost belongs to the copilot while manning a gun. Reuse its
    // footprint so the controls stay reachable in landscape on phones.
    const button = root.querySelector<HTMLElement>('.touch-move button:first-child')
    if (button) {
      const code = gunner ? 'KeyN' : 'ShiftLeft'
      if (button.dataset.hold !== code) {
        button.classList.remove('touched')
        button.dataset.hold = code
        ability(code, 0, gunner ? 'Approach' : 'Boost')
      }
    }
  }
}
