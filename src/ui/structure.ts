import type { Profile } from '../game/profile'
import { icon, mark } from './icons'

export function tool(action: string, label: string, symbol = action) {
  return `<button class="tool" title="${label}" aria-label="${label}" data-action="${action}">${icon(symbol)}</button>`
}
export const back = () => tool('back', 'Back [Esc]', 'back')
export const number = (n: number) => ('0' + n).slice(-2)
export const clock = (n: number) => number(Math.floor(n / 60)) + ':' + number(Math.floor(n % 60))
export function mast(title: string, profile: Profile, tools = '', extra = '') {
  return `<header class="mast">
    ${back()}<span class="mast-dash"></span>
    ${mark}<strong>${title}</strong>
    ${extra}
    ${profile.dev ? '<span class="dev-flag">Dev mode</span>' : ''}
    <span class="spacer"></span>
    ${tools}
  </header>`
}
export function action(name: string, label: string, symbol = '', kbd = '', primary = false) {
  return `<button data-action="${name}" class="action ${primary ? 'primary' : 'outline'}">
    ${symbol ? icon(symbol) : ''}<span>${label}</span>${kbd ? `<kbd>${kbd}</kbd>` : ''}${primary ? '<span class="slashes"></span>' : ''}
  </button>`
}
export function legend(keys: string, label: string) {
  return `<span class="legend">${keys
    .split(' ')
    .map((k) => `<kbd>${k}</kbd>`)
    .join('')}${label}</span>`
}
export function devToggle(profile: Profile) {
  return `<button data-action="dev" class="dev micro" role="switch" aria-checked="${profile.dev}">Dev mode <i></i> <b>${profile.dev ? 'ON' : 'OFF'}</b></button>`
}
export const profileHint = (profile: Profile) =>
  !profile.persistent
    ? 'Browser storage unavailable · This session only'
    : profile.dev
      ? 'Free select · Campaign save isolated'
      : 'Progress saves automatically'
export function barTitle(name: string) {
  return `<h3 class="micro bar-title">${name}<span class="rule"></span></h3>`
}
export function chunks(filled: number, n = 20) {
  let s = ''
  for (let i = 1; i <= n; i++) s += `<b${i <= filled ? ' class="active"' : ''}></b>`
  return `<span class="chunks" aria-hidden="true">${s}</span>`
}

export const ribbon = `<svg class="ribbon" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
  <path d="M4 2h7l4 9-5 2Zm24 0h-7l-4 9 5 2ZM13 2h6l-3 8Z"/>
  <path d="M7 15 16 10 25 15v10l-9 5-9-5Z" fill="none" stroke="currentColor" stroke-width="1.6"/>
  <path d="m16 13 2.6 4.5 5.3 1.2-4.1 3.2.5 5-4.3-2.7-4.3 2.7.5-5-4.1-3.2 5.3-1.2Z"/>
</svg>`
