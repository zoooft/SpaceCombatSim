import { icon, logo, mark } from './icons'
export function title(resume: boolean, dev: boolean, muted: boolean, cleared = false) {
  return `<section class="home screen" aria-label="Main menu">
    <div class="top-tools">
      <button class="tool" data-action="mute" title="Toggle sound [M]" aria-label="${muted ? 'Unmute sound' : 'Mute sound'}">${icon(muted ? 'mute' : 'sound')}</button>
      <button class="tool" data-action="full" title="Toggle fullscreen [F11]" aria-label="Toggle fullscreen">${icon(document.fullscreenElement ? 'shrink' : 'full')}</button>
    </div>
    <div class="welcome">
      <div class="brand">
        <h1>${logo}</h1>
        <div class="subtitle"><i></i>Fleet Assault<i></i></div>
      </div>
      <nav aria-label="Main">
        <button data-action="start" class="main-link primary">${icon('start')}${cleared ? 'Replay' : resume ? 'Resume' : 'Start'} Campaign<span class="slashes"></span></button>
        <button data-action="missions" class="main-link">${icon('missions')}Mission Select</button>
        <button data-action="controls" class="main-link">${icon('keyboard')}Flight Controls</button>
        <button data-action="settings" class="main-link">${icon('settings')}Settings</button>
      </nav>
    </div>
    <div class="ship-id micro">${mark}<div><strong>SF–07 &nbsp; Meridian</strong><span>Strike Fighter</span></div></div>
    <footer class="footer micro">
      <span class="keys"><kbd>↑</kbd><kbd>↓</kbd> Navigate <kbd class="long">Enter</kbd> Select</span>
      <span class="rule"></span>
      <button data-action="dev" class="dev" role="switch" aria-checked="${dev}">Dev mode <i></i> <b>${dev ? 'ON' : 'OFF'}</b></button>
    </footer>
  </section>`
}
