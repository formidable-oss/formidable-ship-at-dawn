import { Flight } from '../src/game/flight.ts'
import { randomSequence, PULSES, SECTOR, mix } from '../src/game/course.ts'

// Interval and input lag use 120 Hz ticks. Lead is the preview distance in
// eighth-second pulses. Noise is a fraction of the playable height.
const timing = {
  beginner:    { interval: 24, lag:  0, lead: -1.3, noise: .070 },
  reactive:    { interval: 27, lag: 28, lead: 1.55, noise: .073 },
  learner:     { interval: 24, lag: 22, lead: 1.75, noise: .060 },
  practiced:   { interval: 14, lag:  0, lead:  .10, noise: .0425 },
  steady:      { interval: 19, lag: 21, lead: 2.10, noise: .050 },
  reader:      { interval: 17, lag: 18, lead: 3.00, noise: .041 },
  touch:       { interval: 10, lag: 13, lead: 2.35, noise: .026 },
  keysDelayed: { interval: 16, lag: 20, lead: 2.08, noise: .020, deadzone: .051 },
  keyboard:    { interval:  7, lag:  0, lead:  .58, noise: 0, deadzone: .024 },
  collector:   { interval:  7, lag:  0, lead: 1.00, noise: .008 },
  expert:      { interval:  1, lag:  0, lead:  .85, noise: 0 },
}
export const styles = ['idle', 'mash', 'cruise', 'spam', ...Object.keys(timing), 'keysBlue']

// Reconstruct the path from visible pickups. On blue, skip only the gold
// pickups flanked by two blue ones, keeping the entry and exit on gold.
function sightline(course, blue) {
  const branch = new Set(course.sparks.filter(s => s.bypass).map(s => s.at))
  const rail = course.sparks.filter(s => {
    if (s.alt) return blue && s.bypass
    return !blue || !branch.has(s.at - 1) || !branch.has(s.at + 1)
  })
  const points = [{ at: 0, y: .5 }, ...rail, { at: course.route.length, y: .5 }]
  const result = []
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i]
    for (let p = a.at; p < b.at; p++) result.push(mix(a.y, b.y, (p - a.at) / (b.at - a.at)))
  }
  return result
}

/** Presets for automated balance testing and repeatable capture of real play. */
export function bot(flight, style = 'expert', seed = 913) {
  const rand = randomSequence(seed)
  const { route, drops } = flight.course
  const walls = flight.course.glitches.filter(g => g.blocker)
  const blue = style === 'collector' || style === 'keysBlue'
  const profile = style === 'keysBlue' ? timing.keyboard : timing[style] ?? timing.expert
  const keyboard = 'deadzone' in profile
  const lead = profile === timing.expert && flight.difficulty === 'easy' ? 1.5 : profile.lead
  const track = profile.lag || keyboard || blue ? sightline(flight.course, blue) : route
  const pending = []
  let next = 0, target = .5, axis = 0

  function dashAt(p) {
    if (style === 'spam') return true
    if (blue || style === 'beginner' || style === 'cruise') return false
    const time = p % SECTOR / PULSES
    const wall = walls.find(g => g.at >= p)
    const soon = wall ? (wall.at - p) / PULSES : Infinity
    return soon < .5 || (soon > flight.cooldown + .1 && time > 2.8 && time < 11.6)
  }

  return () => {
    if (style === 'idle' || style === 'mash') {
      if (style === 'mash' && flight.dashLeft <= 0) flight.dash()
      return { axis: 0, target: null }
    }
    const p = flight.pulse
    if (flight.tick >= next) {
      next = flight.tick + profile.interval + (style === 'beginner' ? Math.floor(rand() * 14) : 0)
      const idx = Math.max(0, p + lead)
      const f = Math.floor(idx)
      let aim = mix(track[f] ?? .5, track[f + 1] ?? .5, idx - f)
      const fork = drops.find(d => d.at - p < 15 && d.at >= p)
      if (fork) aim = ['swarm', 'cache', 'turbo'].includes(fork.top) ? .27 : .73
      if (profile.noise) aim += (rand() - .5) * 2 * profile.noise
      pending.push({ tick: flight.tick + profile.lag, aim, dash: dashAt(p) })
    }
    if (pending.length && pending[0].tick <= flight.tick) {
      const command = pending.shift()
      target = command.aim
      if (keyboard) {
        const delta = target - (flight.y + flight.velocity * .028)
        axis = Math.abs(delta) > profile.deadzone ? Math.sign(delta) : 0
      }
      if (command.dash && flight.dashLeft <= 0) flight.dash()
    }
    return { axis, target: keyboard ? null : target }
  }
}

export function simulate(seed, style = 'expert', difficulty = 'easy') {
  const flight = new Flight(seed, undefined, difficulty)
  const pilot = bot(flight, style, seed)
  while (!flight.finished) {
    flight.step(pilot())
    flight.events.length = 0
  }
  return flight
}
