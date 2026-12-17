import { DURATION, PULSES, type Difficulty } from './course.ts'
import { HZ, TICKS, replayFlight, type Tape, type Pilot } from './flight.ts'

const LENGTH = DURATION * PULSES
// The original r1 recording is Easy. r2 is reserved for 3D flight.
// Pin stable IDs explicitly so reordering the menu won't change any course.
const symbols: Record<Difficulty, string> = { easy:'', normal:'N', hard:'H', nightmare:'X' }
function difficultyFrom(id:string) {
  return (Object.keys(symbols) as Difficulty[]).find(key=>symbols[key]===id)
}

// A race fragment is local to the browser. No score, names or account data.
export function encodeRace(tape: Tape) {
  const mode = symbols[tape.difficulty]
  const header = mode ? 5 : 4
  const bytes = new Uint8Array(header + LENGTH + tape.boosts.length * 2)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, tape.seed)
  if (mode) bytes[4] = mode.charCodeAt(0)
  bytes.set(tape.positions, header)
  tape.boosts.forEach((v, i) => view.setUint16(header + LENGTH + i * 2, v))
  return (mode ? 'r3.' : 'r1.') + btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

export function decodeRace(text: unknown): Pilot | null {
  if (typeof text !== 'string' || text.length > 1200 || !/^r[13]\.[a-zA-Z0-9_-]+$/.test(text)) return null
  let bytes: Uint8Array
  try {
    bytes = Uint8Array.from(atob(text.slice(3).replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
  } catch { return null }
  const header = text.startsWith('r3.') ? 5 : 4
  if (bytes.length < header + LENGTH || (bytes.length-header) % 2) return null
  const difficulty = difficultyFrom(header===5 ? String.fromCharCode(bytes[4]) : '')
  if (!difficulty) return null
  const view = new DataView(bytes.buffer)
  const boosts: number[] = []
  for (let off = header + LENGTH; off < bytes.length; off += 2) {
    const tick = view.getUint16(off)
    if (tick >= TICKS || (boosts.length && tick - boosts[boosts.length - 1] < HZ * 2)) return null
    boosts.push(tick)
  }
  const tape = { seed: view.getUint32(0), difficulty, positions: bytes.slice(header, header + LENGTH), boosts }
  let prev = 127.5
  for (const y of tape.positions) {
    if (y < 11 || y > 244 || Math.abs(y - prev) > 33) return null
    prev = y
  }
  if (encodeRace(tape) !== text) return null
  const game = replayFlight(tape)
  if (game.tape.boosts.length !== boosts.length) return null
  return { name: 'Rival', tape, score: game.score, tower: game.tower, splits: game.splits }
}

/** A player can alternate between two builds. Compare the verified races
 * from both save slots without rewriting the other build's records. */
export function savedRace(read:(key:string)=>string|null|undefined,seed:number,difficulty:Difficulty) {
  const match=(key:string)=>{
    const ghost=decodeRace(read(key))
    return ghost?.tape.seed===seed && ghost.tape.difficulty===difficulty ? ghost : null
  }
  const current=match('ghost.'+difficulty+'.'+seed)
  const classic=difficulty==='easy' ? match('ghost.'+seed) : null
  return classic && (!current || classic.score>current.score) ? classic : current
}

/** Printed scorecards identify a route, not a rival's personal tape. */
export function routeCode(seed:number, difficulty:Difficulty='easy') {
  const id=symbols[difficulty]
  return 'R-'+(id?id+'-':'')+(seed>>>0).toString(36).toUpperCase()
}
export function readRoute(text:string) {
  const match=/^R-(?:([NHX])-)?([A-Z0-9]{1,7})$/.exec(text.trim().toUpperCase())
  if(!match) return null
  const difficulty=difficultyFrom(match[1]??'')
  const seed=parseInt(match[2],36)
  return difficulty && seed<=0xffff_ffff && routeCode(seed,difficulty)===match[0] ? {seed,difficulty} : null
}
export function parseRoute(text:string) {
  return readRoute(text)?.seed??null
}
