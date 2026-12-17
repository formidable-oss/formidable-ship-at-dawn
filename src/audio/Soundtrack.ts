import { bed, effect, retrigger, score, STEP, type Cue, type Phase } from './score.ts'
import { Studio } from './studio.ts'

/** One shared clock for the score and the player's musical feedback. */
export class Soundtrack {
  private context?: AudioContext
  private studio?: Studio
  private phase: Phase = 'title'
  private elapsed = 0
  private combo = 0
  private boosting = false
  private muted = false
  private started = false
  private closed = false
  private origin = 0
  private next = 0
  private timer?: number
  private suspendTimer?: number
  private last = new Map<Cue, number>()

  /** Call on a trusted input. No context or timer exists before the first gesture. */
  unlock() {
    this.started = true
    if (this.closed || this.muted || typeof AudioContext === 'undefined') return
    if (!this.context) {
      try {
        this.context = new AudioContext({ latencyHint: 'interactive' })
        this.studio = new Studio(this.context)
        document.addEventListener('visibilitychange', this.visibility)
      } catch {
        // A missing audio backend must never cost the player a flight.
        this.destroy()
        return
      }
    }
    if (this.timer === undefined) this.sync()
    else if (this.context.state !== 'running') void this.context.resume().catch(() => {})
  }

  setMuted(muted: boolean) {
    if (this.muted === muted) return
    this.muted = muted
    if (!muted && this.started && !this.context) this.unlock()
    else this.sync()
  }

  setPhase(phase: Phase, elapsed = 0) {
    if (phase === this.phase && (phase !== 'play' || Math.abs(elapsed - this.elapsed) < 0.05)) return
    this.phase = phase
    this.elapsed = Math.max(0, elapsed)
    this.combo = 0
    this.boosting = false
    this.sync()
  }

  update(elapsed: number, combo: number, boosting: boolean) {
    if (this.phase !== 'play') return
    this.elapsed = elapsed
    this.combo = combo
    this.boosting = boosting
    if (this.context?.state !== 'running' || this.timer === undefined) return
    // Keep quantized notes on the audio thread, correcting only a real drift
    // from the simulation (slow device, OS interruption or long rendering stall).
    const drift = this.context.currentTime - this.origin - elapsed
    if (Math.abs(drift) > 0.34) this.sync()
    else if (Math.abs(drift) > 0.045) this.origin += drift * 0.025
  }

  cue(name: Cue, value = 0) {
    if (!this.context || !this.studio || this.timer === undefined) return
    // Never queue a backlog if the OS has taken away the output device.
    if (this.context.state !== 'running' && this.elapsed > 0.1) return
    const now = this.context.currentTime
    // Several sparks can intersect the same pilot during one frame.
    if (now - (this.last.get(name) ?? -1) < retrigger(name)) return
    this.last.set(name, now)
    effect(this.studio, name, now + 0.005, this.phase, this.elapsed, value)
  }

  private visibility = () => this.sync()

  private sync() {
    const ctx = this.context, studio = this.studio
    if (!ctx || !studio || this.closed) return
    window.clearInterval(this.timer)
    window.clearTimeout(this.suspendTimer)
    this.timer = undefined
    this.last.clear()
    studio.clear()
    const silent = this.muted || document.hidden || this.phase === 'pause'
    studio.fade(!silent)
    if (silent) {
      this.suspendTimer = window.setTimeout(() => { void ctx.suspend().catch(() => {}) }, 68)
      return
    }
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    const pos = this.phase === 'play' ? this.elapsed : 0
    this.origin = ctx.currentTime + 0.024 - pos
    this.next = Math.ceil((pos - 0.012) / STEP)
    if (pos % 2 > 0.012) bed(studio, this.phase, Math.floor(pos / 2), ctx.currentTime + 0.015, pos % 2)
    this.timer = window.setInterval(this.schedule, 46)
    this.schedule()
  }

  private schedule = () => {
    if (!this.context || !this.studio || this.timer === undefined) return
    const now = this.context.currentTime
    // Drop missed notes on a long stall instead of replaying them as a burst.
    this.next = Math.max(this.next, Math.ceil((now - this.origin - 0.024) / STEP))
    while (this.origin + this.next * STEP < now + 0.22) {
      const when = Math.max(now + 0.003, this.origin + this.next * STEP)
      score(this.studio, this.phase, this.next++, when, this.combo, this.boosting)
    }
  }

  destroy() {
    if (this.closed) return
    this.closed = true
    if (!this.context) return
    document.removeEventListener('visibilitychange', this.visibility)
    window.clearInterval(this.timer)
    window.clearTimeout(this.suspendTimer)
    this.timer = undefined
    this.studio?.clear()
    void this.context.close().catch(() => {})
    this.context = undefined
    this.studio = undefined
  }
}
