import type { ShipClass } from '../game/data'
import { icon } from './icons'
const key=(code:string,label:string,symbol='',cls='')=>`<button aria-label="${label}" class="${cls}" data-hold="${code}">${symbol?icon(symbol):''}<span>${label}</span></button>`

export function touchPanel(kind:ShipClass){
  return `<section class="touch-deck" aria-label="Touch controls">
    <div class="touch-system">${key('KeyP','Pause','pause','icon-only')}${key('Tab','Map')}${key('KeyC','Wing')}${key('KeyV','View')}${key('KeyG','Dock')}</div>
    <div id="flight-pad"><i></i></div>
    <div class="touch-power">${key('KeyW','+')}${key('KeyS','−')}</div>
    <div class="touch-move">${key('ShiftLeft','Boost')}${key('Space','Brake')}${key('KeyE','Evade')}</div>
    <div class="touch-lock">${key('KeyH','System')}${key('KeyQ','Target')}</div>
    <div class="touch-fire">${key('KeyK','Missile','secondary','alt-gun')}${key('KeyJ','Fire','target','main-gun')}</div>
    <div class="touch-ability">${key('KeyF','Ability')}${kind==='gunship'?key('KeyR','Charge'):''}</div>
  </section>`
}
