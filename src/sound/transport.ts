type Device = Pick<AudioContext, 'state' | 'suspend' | 'resume'>

/** A browser can leave resume() pending until a real gesture or an output
 * device arrives. Held inputs must not queue a promise for every frame. */
export class AudioTransport {
  private pending?: Promise<void>
  private stopped = false
  private activated = false

  sync(ctx: Device, pause: boolean, gesture: boolean) {
    if (ctx.state === 'closed') return
    if (this.pending) {
      // A gamepad or a visibility change may precede a trusted pointer tap.
      // A new gesture can unlock a pending automatic wakeup.
      if (pause === this.stopped && (pause || !gesture || this.activated)) return
    } else if (ctx.state === (pause ? 'suspended' : 'running')) return
    this.stopped = pause
    this.activated = gesture
    const request = (this.pending = pause ? ctx.suspend() : ctx.resume())
    const finished = () => {
      if (request === this.pending) this.pending = undefined
    }
    // Navigating away invalidates pending browser work. A denied activation
    // also releases the request so a later user input can try again.
    void request.then(finished, (error) => {
      finished()
      if (
        error?.name !== 'InvalidStateError' &&
        error?.name !== 'AbortError' &&
        error?.name !== 'NotAllowedError'
      )
        console.warn('Audio device transition failed', error)
    })
  }
}
