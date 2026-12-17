// The same instruments run on a live or offline Web Audio graph. The kit is
// synthesized once per context, so pickups never allocate or decode audio data.
const lengths = {
  kick: 0.41, snare: 0.27, hat: 0.086, cymbal: 1.36,
  lift: 1.96, dash: 0.56, impact: 1.36, fault: 0.32,
}
type Sample = keyof typeof lengths
const patches = {
  // Partial amplitudes, attack, decay to sustain, sustain, release, room send.
  pad:   [[1, .32, .16, .08, .045, .023], .18, .42, .84, .71, true],
  bass:  [[1, .38, .29, .10, .086, .022, .035], .009, .094, .69, .063, false],
  keys:  [[1, .32, .055, .11, .03, .009, .034], .005, .21, .29, .49, true],
  lead:  [[1, .23, .36, .12, .15, .043, .052, .02, .014], .018, .15, .72, .24, true],
  chip:  [[1, 0, .32, 0, .18, 0, .109, 0, .067], .004, .081, .54, .062, false],
  glass: [[1, .14, .029, .23, .038, .034, .01, .068], .003, .064, .39, .17, true],
  pluck: [[1, .5, .15, .032, .072, .023], .005, .09, .27, .16, true],
} as const
type Patch = keyof typeof patches

const { PI, sin, exp } = Math
const tau = PI * 2

function noise() {
  let seed = 6767
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }
}

function kit(ctx: BaseAudioContext, kind: Sample) {
  const hz = kind === 'impact' || kind === 'dash' ? 12000 : 24000, seconds = lengths[kind]
  const buffer = ctx.createBuffer(1, Math.ceil(seconds * hz), hz)
  const data = buffer.getChannelData(0), random = noise()
  let low = 0, dark = 0, last = 0, held = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / hz, p = t / seconds, n = random()
    low += 0.33 * (n - low)
    dark += 0.041 * (n - dark)
    const bright = n - last
    last = n
    let out = 0
    switch (kind) {
      case 'kick':
        out = sin(tau * (48 * t + 3.2 * (1 - exp(-48 * t)))) * exp(-11 * t) + 0.37 * n * exp(-400 * t)
        break
      case 'snare':
        out = 0.63 * sin(tau * (179 * t + 0.61 * (1 - exp(-89 * t)))) * exp(-26 * t)
          + (n - dark) * (0.72 * exp(-18 * t) + (t >= 0.016 ? 0.36 * exp(-26 * (t - 0.016)) : 0))
        break
      case 'hat':
        out = (bright * 0.6 + 0.16 * sin(4127 * tau * t) + 0.071 * sin(6913 * tau * t)) * exp(-52 * t)
        break
      case 'cymbal':
        out = (0.23 * bright + 0.32 * (n - dark)) * exp(-3.1 * t)
        break
      case 'lift':
        out = p ** 3 * ((low - dark) * 0.83 + 0.18 * bright * p
          + 0.15 * sin(tau * (73.42 * t + 27 * t * t * t)))
        break
      case 'dash':
        out = sin(PI * (p ** 0.42)) ** 3 * (low * 0.48 + 0.55 * dark
          + 0.24 * sin(tau * (94 * t + 710 * t * t)))
        break
      case 'impact':
        out = 0.57 * sin(tau * (36.71 * t + 3.51 * (1 - exp(-29 * t)))) * exp(-4.5 * t)
          + 0.48 * low * exp(-17 * t) + 0.84 * dark * exp(-4.1 * t)
          + (0.18 * sin(587.33 * tau * t) + 0.13 * sin(882.9 * tau * t)) * exp(-7 * t)
        break
      case 'fault':
        if (i % 9 === 0) held = n
        out = (0.73 * held + 0.6 * sin(tau * (101 * t - 117 * t * t))) * exp(-9 * t)
          * (p > 0.21 && p < 0.33 ? 0.081 : 1)
        break
    }
    data[i] = out * Math.min(1, i / 23, (data.length - i - 1) / 260)
  }
  return buffer
}

// Short incommensurate delays with darkening, slowly moving feedback. Keep
// the harmonics in motion without a large impulse file or a convolution spike.
function room(ctx: BaseAudioContext, input: GainNode, output: GainNode) {
  const sway = ctx.createOscillator()
  sway.frequency.value = 0.36
  const depth = ctx.createGain()
  depth.gain.value = 0.00042
  sway.connect(depth)
  sway.start()
  const wash = ctx.createGain()
  wash.gain.value = 0.155
  for (const [seconds, pan] of [[0.0331, -0.82], [0.0497, 0.66], [0.0649, -0.47], [0.0833, 0.89]]) {
    const delay = ctx.createDelay(0.1), feedback = ctx.createGain(), stereo = ctx.createStereoPanner()
    const shade = ctx.createBiquadFilter()
    delay.delayTime.value = seconds
    shade.type = 'lowpass'
    shade.frequency.value = 3820
    shade.Q.value = 0.35
    feedback.gain.value = 0.63
    stereo.pan.value = pan
    input.connect(delay).connect(shade).connect(feedback).connect(delay)
    if (pan < 0) depth.connect(delay.delayTime)
    shade.connect(stereo).connect(wash)
  }
  wash.connect(output)
}

const pitch = (note: number) => 440 * 2 ** ((note - 69) / 12)

export class Studio {
  private ctx: BaseAudioContext
  private dry: GainNode
  private space: GainNode
  private strings: GainNode
  private master: GainNode
  private kit = new Map<Sample, AudioBuffer>()
  private waves = new Map<Patch, PeriodicWave>()
  private voices = new Map<AudioScheduledSourceNode, { level: GainNode, at: number }>()

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx
    const dry = this.dry = ctx.createGain()
    const space = this.space = ctx.createGain()
    this.strings = ctx.createGain()
    this.strings.connect(space)
    const master = this.master = ctx.createGain()
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -10
    limiter.knee.value = 6
    limiter.ratio.value = 8
    limiter.attack.value = 0.003
    limiter.release.value = 0.16
    master.gain.value = 0
    space.connect(dry).connect(limiter).connect(master).connect(ctx.destination)

    const echo = ctx.createDelay(), feedback = ctx.createGain()
    const filter = ctx.createBiquadFilter()
    echo.delayTime.value = 0.375
    filter.type = 'lowpass'
    filter.frequency.value = 3150
    feedback.gain.value = 0.21
    space.connect(echo).connect(filter).connect(feedback).connect(echo)
    feedback.connect(dry)
    room(ctx, space, dry)
  }

  private route(source: AudioScheduledSourceNode, at: number, pan: number, space: boolean, pad = false) {
    const level = this.ctx.createGain()
    const bus = pad ? this.strings : space ? this.space : this.dry
    source.connect(level)
    const stereo = pan ? this.ctx.createStereoPanner() : null
    if (stereo) {
      stereo.pan.value = pan
      level.connect(stereo).connect(bus)
    } else level.connect(bus)
    this.voices.set(source, { level, at })
    source.onended = () => {
      source.disconnect()
      level.disconnect()
      stereo?.disconnect()
      this.voices.delete(source)
    }
    return level.gain
  }

  tone = (patch: Patch, at: number, key: number, duration: number, volume: number, pan = 0, slide = 0) => {
    const [partials, attack, decay, sustain, release, space] = patches[patch]
    const ctx = this.ctx, osc = ctx.createOscillator()
    let wave = this.waves.get(patch)
    if (!wave) {
      wave = ctx.createPeriodicWave(new Float32Array(partials.length + 1), new Float32Array([0, ...partials]))
      this.waves.set(patch, wave)
    }
    osc.setPeriodicWave(wave)
    osc.frequency.value = pitch(key)
    if (slide) {
      osc.frequency.setValueAtTime(pitch(key), at)
      osc.frequency.exponentialRampToValueAtTime(pitch(key + slide), at + duration)
    } else if (patch === 'pad' || patch === 'lead') {
      osc.detune.setValueAtTime(patch === 'lead' ? -11 : pan * 7, at)
      osc.detune.linearRampToValueAtTime(pan * -6, at + (patch === 'lead' ? 0.046 : duration))
      if (patch === 'lead') {
        for (let n = 1; n * 0.089 < duration; n++) {
          osc.detune.linearRampToValueAtTime(n % 2 ? 6 : -6, at + n * 0.089)
        }
      }
    }
    const amp = this.route(osc, at, pan, space, patch === 'pad')
    const end = at + duration
    amp.setValueAtTime(0, at)
    amp.linearRampToValueAtTime(volume, at + Math.min(attack, duration * 0.75))
    amp.exponentialRampToValueAtTime(volume * sustain, Math.min(end, at + attack + decay))
    amp.setValueAtTime(volume * sustain, end)
    amp.exponentialRampToValueAtTime(0.00005, end + release)
    osc.start(at)
    osc.stop(end + release + 0.005)
  }

  sample = (name: Sample, at: number, volume: number, pan = 0, speed = 1) => {
    const source = this.ctx.createBufferSource()
    let buffer = this.kit.get(name)
    if (!buffer) {
      buffer = kit(this.ctx, name)
      this.kit.set(name, buffer)
    }
    if (name === 'kick') {
      const pump = this.strings.gain
      pump.setValueAtTime(1, at)
      pump.linearRampToValueAtTime(0.48, at + 0.014)
      pump.linearRampToValueAtTime(1, at + 0.217)
    }
    source.buffer = buffer
    source.playbackRate.value = speed
    this.route(source, at, pan, name === 'impact' || name === 'cymbal').value = volume
    source.start(at)
  }

  fade(audible: boolean) {
    this.master.gain.setTargetAtTime(audible ? 0.83 : 0, this.ctx.currentTime, 0.008)
  }

  clear() {
    const now = this.ctx.currentTime
    this.strings.gain.cancelScheduledValues(now)
    this.strings.gain.setValueAtTime(1, now)
    for (const [source, { level, at }] of this.voices) {
      if (at >= now) {
        source.stop(now)
        continue
      }
      const gain = level.gain
      if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now)
      else {
        const value = gain.value
        gain.cancelScheduledValues(now)
        gain.setValueAtTime(value, now)
      }
      gain.setTargetAtTime(0, now, 0.008)
      source.stop(now + 0.04)
    }
    this.voices.clear()
  }
}
