import type { Studio } from './studio.ts'

export type Phase = 'title' | 'play' | 'pause' | 'won' | 'lost'
export const cues = [
  'select', 'launch', 'token', 'echo', 'hit', 'shield', 'dash', 'break',
  'drop', 'forge', 'miss', 'win', 'lose', 'ready',
] as const
export type Cue = typeof cues[number]
export const retrigger = (name: Cue) => name === 'echo' ? 0.077 : 0.032

// At 120 BPM a sixteenth takes 125 ms. Each eight-bar phrase lands on a forge.
export const STEP = 0.125
const chords = {
  d: [38, 53, 57, 60, 64], b: [34, 53, 57, 60, 62], f: [41, 53, 57, 60, 67],
  c: [36, 52, 55, 60, 62], g: [31, 53, 57, 58, 62], a: [33, 52, 55, 60, 64],
  A: [33, 52, 55, 61, 64], s: [33, 52, 55, 62, 64], h: [34, 53, 58, 62, 64],
  // The dawn coda borrows the major third from the parallel key.
  D: [38, 54, 57, 62, 64], B: [35, 54, 57, 62, 66], G: [31, 54, 57, 59, 62],
  E: [33, 52, 57, 59, 61],
}

const flight = [
  'dbfcdbfc', 'dbfcdgbc', 'gbdagbcA',
  'bfcdbfcs', 'dahaghsA', 'dbfcbcsA',
].join('')
const loops = { title: 'dbfcdbcs', lost: 'dagadbga', won: 'DEBGDGED' }

function harmony(phase: Phase, bar: number) {
  const song = phase === 'play' || phase === 'pause' ? flight : loops[phase]
  return chords[song[bar % song.length] as keyof typeof chords]
}

// [sixteenth, MIDI note, length in sixteenths]. The ascent reappears in the
// title, main phrase and completion signal, changing colour with the harmony.
type Phrase = [number, number, number][][]
const ascent: Phrase = [
  [[0, 62, 2], [3, 69, 2], [6, 72, 2], [8, 74, 5], [14, 76, 2]],
  [[0, 74, 6], [7, 69, 2], [10, 65, 5]],
  [[0, 67, 2], [3, 69, 2], [6, 72, 6], [14, 69, 2]],
  [[0, 67, 7], [9, 64, 2], [12, 62, 3]],
  [[0, 69, 3], [4, 72, 2], [6, 74, 5], [12, 76, 2], [14, 77, 2]],
  [[0, 76, 3], [4, 74, 5], [10, 69, 3]],
  [[0, 65, 2], [3, 69, 2], [6, 72, 4], [11, 69, 2], [14, 67, 2]],
  [[0, 64, 5], [6, 67, 2], [8, 62, 7]],
]
const horizon: Phrase = [
  [[0, 77, 5], [6, 74, 2], [8, 69, 6]],
  [[0, 72, 2], [3, 69, 2], [6, 67, 4], [12, 65, 3]],
  [[0, 64, 2], [3, 67, 2], [6, 72, 5], [12, 76, 3]],
  [[0, 74, 8], [11, 69, 2], [14, 72, 2]],
  [[0, 74, 3], [4, 77, 2], [6, 81, 5], [12, 79, 3]],
  [[0, 77, 5], [6, 76, 3], [10, 72, 4]],
  [[0, 74, 4], [6, 72, 2], [8, 67, 6]],
  [[0, 69, 8], [10, 64, 4]],
]

const arp = [1, 3, 2, 4, 3, 2, 4, 2]
const across = [-0.62, 0.35, 0.68, -0.26]
const kicks = [
  [0, 8], [0, 6, 8, 14], [0, 3, 6, 10, 14],
  [0, 4, 8, 12], [0, 3, 10], [0, 4, 8, 12, 14],
]

/** Recover the current harmony immediately on a mid-bar resume. */
export function bed(studio: Studio, phase: Phase, bar: number, when: number, offset = 0) {
  const chord = harmony(phase, bar)
  const length = phase === 'play' && (bar === 23 || bar === 39 || bar === 47) ? 1.14 : 1.81
  if (offset > length - 0.1) return
  const level = phase !== 'play' ? 0.048 : bar < 8 ? 0.051 : bar >= 32 && bar < 40 ? 0.044 : 0.062
  for (let i = 1; i < 5; i++) {
    studio.tone('pad', when, chord[i], length - offset, level, across[i - 1])
  }
}

export function score(studio: Studio, phase: Phase, tick: number, when: number, combo: number, boost: boolean) {
  if (phase === 'pause' || (phase === 'play' && tick >= 768)) return
  const bar = Math.floor(tick / 16), step = tick % 16, line = bar % 8
  const zone = phase === 'play' ? Math.floor(bar / 8) : -1
  const chord = harmony(phase, bar), root = chord[0]
  const chill = zone < 0, dark = zone === 4
  const breakaway = line === 7 && (zone === 2 || dark || zone === 5)
  const full = zone === 3 || zone === 5
  const { tone, sample } = studio

  if (step === 0) {
    bed(studio, phase, bar, when)
    if (chill || bar < 2) tone('bass', when, root, 1.54, 0.11)
    if (!chill && line === 0) sample('cymbal', when, 0.19, -0.19)
  }
  if (chill) {
    if (step === 3 || step === 12) {
      tone('keys', when, chord[step === 3 ? 2 : 4], 0.51, 0.062, step === 3 ? -0.48 : 0.48)
    }
    if (phase === 'title' && line % 4 < 2) {
      for (const [at, pitch, length] of ascent[line]) {
        if (at === step) tone('keys', when, pitch, length * STEP, 0.08)
      }
    } else if (phase === 'won' && (step === 0 || step === 6 || (step === 10 && line % 2))) {
      tone('keys', when, chord[step === 0 ? 3 : step === 6 ? 4 : 2] + 12, 0.48, 0.065)
    } else if (phase === 'lost' && step === 8 && line % 2 === 0) {
      tone('keys', when, chord[3], 0.9, 0.06)
    }
    return
  }
  if (line === 7 && step === 0) sample('lift', when, breakaway ? 0.27 : 0.153)
  if (breakaway && step >= 12) return

  if (kicks[zone].includes(step) && (bar > 1 || step === 0)) {
    const level = dark ? 0.28 : zone === 0 ? 0.308 : full ? 0.455 : 0.389
    sample('kick', when, level * (step % 4 === 0 ? 1 : 0.84))
  }
  if (bar > 1 && ((dark || zone < 2) ? step === 8 : step === 4 || step === 12)) {
    const level = dark ? 0.118 : zone === 0 ? 0.174 : full ? 0.257 : 0.218
    sample('snare', when + 0.006, level, 0.06, dark ? 0.68 : 1)
    if (full) sample('snare', when + 0.023, 0.098, -0.37, 1.21)
  }
  if ((line === 7 || line === 3) && step > 12 && !dark) {
    sample('snare', when, 0.034 * (step - 11), (step - 14) * 0.33, 1.1 + (step - 13) * 0.08)
  }
  if (bar > 0 && !dark && (step % 2 === 0 || ((combo >= 12 || boost) && step % 4 === 3))) {
    const off = step % 4 === 2
    const velocity = off ? (full ? 0.1 : 0.074) : (step % 4 ? 0.039 : 0.03)
    sample('hat', when + (step % 2) * 0.009, velocity, off ? 0.38 : -0.24, off ? 0.68 + (step % 7) * 0.024 : 1.14)
    if (full && step === 14) sample('cymbal', when, 0.065, 0.32, 1.64)
  }

  if (bar > 1) {
    if (dark) {
      if ([0, 3, 6, 10].includes(step)) {
        const falling = step === 10 && line % 2 === 1
        tone('bass', when, root, step === 10 ? 0.55 : 0.22, 0.162, 0, falling ? -7 : 0)
      }
    } else if (step % 2 === 0) {
      const high = step === 6 || step === 14
      tone('bass', when, root + (high ? 12 : 0), high ? 0.13 : 0.214, high ? 0.106 : zone === 0 ? 0.137 : 0.17)
    }
  }

  if (zone === 0 || zone === 1 || full) {
    const phrase = zone === 3 ? horizon : ascent
    for (const [at, pitch, length] of phrase[line]) {
      if (step !== at) continue
      const note = zone === 5 && line === 7 && step === 8 ? 73 : pitch
      tone(zone === 0 ? 'keys' : 'lead', when, note, length * STEP * 0.93, full ? 0.111 : 0.099, -0.09)
      if (full && length >= 4) tone('pad', when, note - 12, length * STEP * 0.9, 0.071, 0.26)
      if (zone === 5) tone('chip', when + 0.016, note - 12.06, length * STEP * 0.96, 0.054, 0.52)
    }
  } else if (dark) {
    // At the edge of the singularity the pulse slips out of 4/4.
    if (step === 0 || step === 6 || step === 10) {
      const key = chord[step === 0 ? 3 : step === 6 ? 4 : 2]
      tone('chip', when, key, step === 10 ? 0.39 : 0.18, 0.058, -0.2, step === 10 ? -12 : 0)
    }
    if (step === 3 || (line >= 4 && step === 13)) {
      tone('keys', when, chord[step === 3 ? 4 : 3] + 12, 0.72, 0.084, 0.31)
    }
  } else if (step === 0 || step === 6 || step === 10) {
    const key = chord[step === 0 ? 3 : step === 6 ? 4 : 2]
    tone('keys', when, key + 12, step === 10 ? 0.59 : 0.28, 0.089, -0.2)
    if (line >= 4) tone('lead', when + 0.038, key, 0.37, 0.061, 0.39)
  }

  const stride = dark ? 3 : full || zone === 2 ? 2 : 4
  if (bar > 0 && (step % stride === 0 || boost)) {
    const index = Math.floor(step / 2)
    const pitch = chord[arp[index]] + (step % 2 || dark ? 0 : 12)
    tone('pluck', when, pitch, 0.09, step % 4 ? 0.054 : 0.04, across[(bar + index) % 4])
  }
}

export function effect(studio: Studio, name: Cue, when: number, phase: Phase, elapsed: number, streak: number) {
  const chord = harmony(phase, Math.floor((elapsed + STEP / 2) / 2))
  const { tone, sample } = studio
  function chime(notes: number[], interval: number, level: number) {
    notes.forEach((key, index) => tone('keys', when + index * interval, key, 0.27, level, (index % 2 ? 0.25 : -0.25)))
  }
  switch (name) {
    case 'select': chime([69, 76], 0.047, 0.09); break
    case 'ready': chime([chord[2] + 12, chord[4] + 12], 0.056, 0.063); break
    case 'launch':
      sample('dash', when, 0.42, 0, 0.68)
      sample('impact', when, 0.41)
      chime([62, 69, 72, 74], 0.069, 0.103)
      break
    case 'token':
    case 'echo': {
      const echo = name === 'echo'
      const index = Math.max(0, Math.trunc(streak) - 1) % 6
      const note = chord[1 + index % 4] + (index > 3 ? 24 : 12)
      const pan = (streak % 2 ? 1 : -1) * (echo ? 0.68 : 0.24)
      tone('glass', when, note, echo ? 0.062 : 0.105, echo ? 0.063 : 0.121, pan)
      if (!echo && index === 5) tone('keys', when + 0.054, note + 7, 0.104, 0.044, -pan)
      break
    }
    case 'hit':
      sample('fault', when, 0.55)
      tone('chip', when, 54, 0.135, 0.134, 0, -23)
      tone('chip', when + 0.15, 45, 0.115, 0.079, 0.19, -13)
      break
    case 'shield':
      tone('glass', when, 57, 0.15, 0.156, -0.19, 17)
      chime([74, 81, 86], 0.055, 0.089)
      break
    case 'dash':
      sample('dash', when, 0.314, 0, 0.95 + (chord[0] - 31) / 75)
      tone('glass', when + 0.028, chord[0], 0.258, 0.117, -0.31, 24)
      break
    case 'break':
      sample('fault', when, 0.16, 0.24, 1.94)
      tone('glass', when, chord[1] + 12, 0.16, 0.13, -0.3, 12)
      tone('glass', when + 0.055, chord[3] + 12, 0.12, 0.072, 0.36, 7)
      break
    case 'drop':
      chime([69, 76, 74, 81], 0.066, 0.108)
      tone('chip', when, 38, 0.21, 0.095, -0.21, 12)
      break
    case 'forge':
      sample('impact', when, 0.57)
      sample('cymbal', when, 0.23, -0.25, 1.28)
      chime(chord.slice(1).map(key => key + 12), 0.089, 0.14)
      break
    case 'miss':
      tone('chip', when, 57, 0.093, 0.096)
      tone('chip', when + 0.122, 50, 0.165, 0.088, 0, -3)
      break
    case 'win':
      sample('impact', when, 0.57)
      sample('cymbal', when, 0.3)
      chime([62, 69, 73, 74, 78, 81, 86], 0.105, 0.14)
      break
    case 'lose':
      sample('impact', when, 0.31, 0, 0.78)
      chime([69, 65, 64, 62], 0.19, 0.102)
      break
  }
}
