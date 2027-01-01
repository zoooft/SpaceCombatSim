import { Game } from './runtime/game'
import { instruments } from './runtime/diagnostics'
import './ui/deck.css'
import './ui/panels.css'
import './ui/campaign.css'
import './ui/talents.css'
import './ui/logbook.css'
import './ui/options.css'
import './ui/briefing.css'
import './ui/recorder.css'
import './ui/recon.css'

const deck = document.querySelector<HTMLElement>('#deck')!
async function start() {
  const game = new Game(document.querySelector('#space')!, document.querySelector('#instruments')!, deck)
  Object.assign(window, { riftwing: instruments(game) })
  // A deterministic manual clock is opt-in for the browser verification suite.
  if (game.manual) Object.assign(window, { game })
  await game.init()
}
start().catch((error) => {
  console.error(error)
  deck.innerHTML = `<section class="screen power-up" role="alert">
    <strong>Flight systems offline</strong>
    <p>Riftwing needs WebGL 2. Enable hardware acceleration and reload this page.</p>
    <button class="main-link" type="button">Retry</button>
  </section>`
  deck.querySelector('button')!.onclick = () => location.reload()
})
