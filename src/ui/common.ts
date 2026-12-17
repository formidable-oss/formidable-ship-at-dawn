import { savedRace, encodeRace } from '../game/challenge.ts'
import { type Difficulty } from '../game/course.ts'
import type { Flight } from '../game/flight.ts'

export function el<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id) as T
}
export function text(id: string, value: string) {
  const node = el(id)
  if (node.textContent !== value) node.textContent = value
}
export function show(id: string, visible: boolean) {
  const node = el(id)
  if (node.hidden === visible) node.hidden = !visible
}
export const number = (n: number) => n.toLocaleString('en-US', { minimumIntegerDigits: 6 })
export const echoes = (n:number) => n+(n===1?' echo':' echoes')
/** Point to a specific recoverable checkpoint when the tower falls short. */
export function debrief(f:Flight) {
  if(f.won)return f.agents+' agents logged '+echoes(f.echoes)+'. '+f.bestStreak+' tokens in your best streak.'
  const misses=f.legs.map((leg,i)=>({n:i+1,missing:leg.goal-leg.tokens,hits:leg.hits}))
    .filter(leg=>leg.missing>0).sort((a,b)=>a.missing-b.missing)
  const closest=misses[0]
  if(!closest||closest.missing>6)return 'Build '+(['four','five','six'][f.goal-4])+' levels. Follow the gold and dash just before red.'
  const hint=closest.hits?'Dash through red to protect your cargo.':
    closest.n>=5&&!f.has('open')?'Open weights adds six on each of the last two legs.':'Go for the gold lane first.'
  return 'Leg '+closest.n+' was '+closest.missing+(closest.missing===1?' token':' tokens')+' short. '+hint
}
export const isTouch = () => matchMedia('(pointer: coarse)').matches
export function read(k: string) {
  try { return localStorage.getItem('dawn1.'+k) } catch { return null }
}
export function write(k: string, v: string) {
  try { localStorage.setItem('dawn1.'+k, v) } catch { /* Optional on private and file:// origins. */ }
}
/** An earlier 2D save and a 3D save may share the same origin. Only the
 * original one-axis tape proves a legacy score belongs to Easy. */
export function personalFlight(seed:number,mode:Difficulty) {
  const key=mode+'.'+seed
  const ghost=savedRace(read,seed,mode)
  const raw=read('best.'+key)
  const stored=raw!==null&&/^\d{1,9}$/.test(raw)?Number(raw):null
  return {ghost,stored,score:Math.max(stored??0,ghost?.score??0)}
}

/** Re-read at landing so a second tab's better result survives this flight. */
export function bankFlight(f:Flight, personal:number) {
  const {seed,difficulty}=f.tape
  const key=difficulty+'.'+seed
  const {ghost,stored,score:current}=personalFlight(seed,difficulty)
  const previous=Math.max(personal,current)
  const best=f.score>previous || (f.score===previous && (!ghost || ghost.score<f.score))
  if(best) write('ghost.'+key,encodeRace(f.tape))
  const score=Math.max(previous,f.score)
  if(stored!==score) write('best.'+key,String(score))
  write('lastDifficulty.'+seed,difficulty)
  return {best,score}
}
let timer: number
export function status(message: string) {
  text('status',message)
  window.clearTimeout(timer)
  timer = window.setTimeout(()=>text('status',''),3200)
}
export const art = (name:string) => (globalThis as typeof globalThis & { DAWN_ART?: Record<string, string> }).DAWN_ART?.[name] ?? './art/'+name+'.webp'
export const routeDate = () => new Date().toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short'})
