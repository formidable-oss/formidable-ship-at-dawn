import trailerCode from '../../scripts/trailer-race.txt?raw'
import nightmareCode from '../../scripts/nightmare-race.txt?raw'
import { type Flight, type Pilot } from '../game/flight.ts'
import { dailySeed, newSeed, MODELS, MODES, BLOCKER_COST, GLITCH_COST, DIFFICULTIES, type Difficulty } from '../game/course.ts'
import { decodeRace, encodeRace, readRoute, routeCode } from '../game/challenge.ts'
import { bankFlight, debrief, el, isTouch, number, routeDate, show, text, read, write, personalFlight } from './common.ts'

function preference():Difficulty {
  const saved=read('difficulty')
  return MODES.find(key=>key===saved)??'normal'
}

const descriptions:Record<Difficulty,string>={
  easy: 'Original route. Wide pickup range.',
  normal: 'Sharper turns and higher token goals.',
  hard: 'One roadblock per leg. Dash or detour.',
  nightmare: 'Two roadblocks per leg. No missed deliveries.',
}

const how = (mode:Difficulty) => `
  <p><b>${DIFFICULTIES[mode].name} · Build ${DIFFICULTIES[mode].goal} of 6 levels.</b> Reach the token goal on each 16-second leg to light one level.</p>
  ${DIFFICULTIES[mode].blockers?`<p><b class="badge">Roadblocks.</b> Dash when the gate lights up or take the blue detour. A gate costs up to ${BLOCKER_COST} tokens.</p>`:''}
  <p><b class="badge">Fly.</b> ${isTouch()?'Drag up or down.':'Hold ↑ or ↓, W or S, or drag up and down.'} Follow the gold. Blue tokens score double.</p>
  <p><b class="badge">Dash.</b> ${isTouch()?'Tap Dash':'Press Space'} just before a red glitch to break it and briefly double points. A glitch costs your streak and up to ${GLITCH_COST} tokens.</p>
  <p><b class="badge">Build.</b> Agents follow your path and catch missed tokens. Fly high or low at each model drop to pick an upgrade.</p>`

export function fromLink(s:string) {
  const txt=s.trim()
  const rival = decodeRace(txt.includes('#race=') ? txt.split('#race=').pop() : txt)
  return rival
}

export class Menus {
  dialog = el<HTMLDialogElement>('modal')
  mode=''
  private cancel = () => {}
  private body = el('modal-body')
  seed=dailySeed()
  pilot:Pilot|null=null
  daily=true
  difficulty=preference()
  personal = 0
  private newBest=false

  constructor() {
    this.syncLink()
    this.dialog.addEventListener('cancel',e=>{e.preventDefault();this.dismiss()})
    this.dialog.addEventListener('click',e=>{
      const r=this.dialog.getBoundingClientRect()
      if (e.target===this.dialog && (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)) this.dismiss()
    })
    el('close').onclick=()=>this.dismiss()
  }
  syncLink(){
    // The single-file arcade supplies its invitation directly in the frame.
    this.pilot=fromLink(location.hash || document.documentElement.dataset.invite || '')
    this.daily=!this.pilot
    this.difficulty=this.pilot?.tape.difficulty??preference()
    this.seed=this.pilot?.tape.seed??dailySeed()
  }
  title() {
    if (this.daily) this.seed=dailySeed()
    const saved=personalFlight(this.seed,this.difficulty)
    this.personal=saved.score
    const name=DIFFICULTIES[this.difficulty].name
    text('mode-name',name)
    el('difficulty').dataset.rank=this.difficulty
    el('difficulty').setAttribute('aria-label','Difficulty · '+name)
    el('difficulty').title='Change difficulty · '+name
    text('tagline',this.pilot?'Beat the ghost. Ship before sunrise.':'Train your agents. Beat the sunrise.')
    text('route-label',this.pilot?this.pilot.name+' · '+number(this.pilot.score):this.daily?'Daily route · '+routeDate():'Route · '+routeCode(this.seed,this.difficulty))
    text('launch-label',this.pilot?'Race ghost':'Start flight')
    show('record',saved.stored!==null||!!saved.ghost)
    el('record').querySelector('b')!.textContent=number(this.personal)
  }
  private open(state:string,label:string,html:string,cancel=()=>{}) {
    this.mode=state
    this.dialog.classList.toggle('modes',state==='difficulty')
    this.cancel=cancel
    text('modal-heading',label)
    this.body.innerHTML=html
    if (!this.dialog.open) this.dialog.showModal()
    this.dialog.scrollTop=0
    this.body.querySelector<HTMLElement>('.primary')?.focus({preventScroll:true})
  }
  close() {
    this.dialog.close()
    this.mode=''
    this.body.replaceChildren()
  }
  dismiss() {
    const act=this.cancel
    this.close()
    act()
  }
  private setRoute(seed:number,daily:boolean,pilot:Pilot|null=null,difficulty?:Difficulty){
    this.seed=seed
    this.pilot=pilot
    this.daily=daily
    this.difficulty=pilot?.tape.difficulty??difficulty??preference()
    try {history.replaceState(null,'',location.pathname+location.search+(pilot?'#race='+encodeRace(pilot.tape):''))} catch {}
    this.close()
    this.title()
  }
  chooseDifficulty(){
    this.open('difficulty','Difficulty',`
      <canvas id="mode-art" width="360" height="166" aria-hidden="true"></canvas>
      <div class="modes-list">
        ${MODES.map(key=>{
          const {name,goal}=DIFFICULTIES[key]
          return `<button data-mode="${key}" data-rank="${key}" aria-pressed="${key===this.difficulty}">
            <span class="rank" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
            <span class="mode-detail"><b>${name}</b><span>${descriptions[key]}</span></span>
            <span class="mode-goal"><b>${goal}/6</b>levels</span>
          </button>`
        }).join('')}
      </div>
      <p class="mode-note">${this.pilot?'Changing difficulty leaves this ghost behind.':'Each difficulty has its own personal best.'}</p>`)
    const buttons=Array.from(this.body.querySelectorAll<HTMLButtonElement>('[data-mode]'))
    buttons.forEach((button,i)=>{
      const mode=MODES[i]
      button.onclick=()=>{
        write('difficulty',mode)
        if(mode===this.difficulty)this.close()
        else this.setRoute(this.seed,this.daily,null,mode)
      }
      button.onkeydown=e=>{
        const twoColumns=buttons[0].offsetTop===buttons[1].offsetTop
        const step=twoColumns?2:1
        const dir=({ArrowUp:-step,ArrowDown:step,ArrowLeft:-1,ArrowRight:1} as Record<string,number>)[e.key]
        if(!dir)return
        e.preventDefault()
        buttons[(i+dir+buttons.length)%buttons.length].focus()
      }
      if(mode===this.difficulty)button.focus()
    })
  }
  guide(start:()=>void) {
    this.open('guide','How to play',how(this.difficulty)+'<button id="ready" class="primary">Start flight</button>')
    el('ready').onclick=start
  }
  pause(motion:boolean,resume:()=>void,restart:()=>void,exit:()=>void,onChange:(val:boolean)=>void) {
    this.open('pause','Paused · '+DIFFICULTIES[this.difficulty].name,`
      <button class="primary" id="resume">Resume flight</button>
      <button class="secondary" id="restart">Restart flight</button>
      <label class="choice"><input id="motion" type="checkbox" ${motion?'checked':''}> Reduce motion and flashes</label>
      <details><summary>How to play</summary>${how(this.difficulty)}</details>
      <button id="exit" class="link">Main menu</button>`,resume)
    el('resume').onclick=()=>this.dismiss()
    el('restart').onclick=restart
    el('exit').onclick=exit
    el<HTMLInputElement>('motion').onchange=()=>onChange(el<HTMLInputElement>('motion').checked)
  }
  choose() {
    const featured=decodeRace(trailerCode.trim())
    const nightmare=decodeRace(nightmareCode.trim())
    const personal=personalFlight(this.seed,this.difficulty).ghost
    this.open('choice','Pick a route',`
      <p>Everyone gets the same daily route until midnight UTC. Fly it as often as you like.</p>
      <button class="primary" id="daily">Daily route · ${routeDate()}</button>
      <button class="secondary" id="random">Shuffle route</button>
      <p class="ghost-label">Race the trailers</p>
      <div class="ghost-picks">
        ${featured?'<button class="secondary" id="trailer">Easy <b>'+number(featured.score)+'</b></button>':''}
        ${nightmare?'<button class="secondary" id="challenge">Nightmare <b>'+number(nightmare.score)+'</b></button>':''}
      </div>
      ${personal?'<button class="secondary" id="personal">Race my best · '+number(personal.score)+'</button>':''}
      <form><label for="race-code">Race a ghost or load a scorecard route</label>
        <input id="race-code" type="text" autocomplete="off" placeholder="Race link, code or R-…" maxlength="4096" required>
        <div role="alert" id="warning"></div>
        <button class="secondary">Load challenge</button>
      </form>`)
    if(featured)el('trailer').onclick=()=>this.setRoute(featured.tape.seed,false,{...featured,name:'Trailer'})
    if(nightmare)el('challenge').onclick=()=>this.setRoute(nightmare.tape.seed,false,{...nightmare,name:'Nightmare'})
    if(personal)el('personal').onclick=()=>this.setRoute(personal.tape.seed,false,{...personal,name:'Best ghost'})
    el('daily').onclick=()=>this.setRoute(dailySeed(),true)
    el('random').onclick=()=>this.setRoute(newSeed(),false)
    this.body.querySelector('form')!.onsubmit=e=>{
      e.preventDefault()
      const input=el<HTMLInputElement>('race-code').value
      const route=readRoute(input)
      if(route){this.setRoute(route.seed,false,null,route.difficulty);return}
      const p=fromLink(input)
      if(!p) {text('warning','That race is incomplete or invalid.');return}
      this.setRoute(p.tape.seed,false,p)
    }
  }
  share(f:Flight) {
    const code=encodeRace(f.tape)
    const hosted=location.protocol.startsWith('http') && !['localhost','127.0.0.1','[::1]'].includes(location.hostname)
    const content=hosted?location.origin+location.pathname+'#race='+code:code
    this.open('share','Race a friend',`
      <p>Your ${DIFFICULTIES[f.difficulty].name} ghost scored <b>${f.score.toLocaleString('en-US')} points</b>. ${hosted?'Send this link to a friend to race your flight.':'A friend can paste this code into Pick a route to race your flight.'}</p>
      <input type="text" id="share-code" readonly spellcheck="false" aria-label="Race ${hosted?'link':'code'}">
      <div class="send-row">
        <button class="primary" id="copy">Copy ${hosted?'link':'code'}</button>
        <button class="secondary" id="device-share" hidden>Share…</button>
      </div>
      <p id="copied" role="status"></p>`)
    const field=el<HTMLInputElement>('share-code')
    field.value=content
    field.onclick=()=>field.select()
    // Keep an offline code pasteable as one message. A local file path stays private.
    const data:ShareData=hosted?{title:'Ship at Dawn',url:content,
      text:'I scored '+f.score.toLocaleString('en-US')+' on '+DIFFICULTIES[f.difficulty].name+' in Ship at Dawn. Can you beat my ghost?'}:{text:content}
    const send=el('device-share')
    send.hidden=typeof navigator.share!=='function'||navigator.canShare?.(data)===false
    send.onclick=async()=>{
      text('copied','')
      try {await navigator.share(data)}
      catch(e){
        if(send.isConnected&&!(e instanceof DOMException&&e.name==='AbortError'))
          text('copied','Sharing unavailable. Use Copy instead.')
      }
    }
    el('copy').onclick=async()=>{
      let copied=false
      try {await navigator.clipboard.writeText(content);copied=true} catch {
        field.focus();field.select()
        try {copied=document.execCommand('copy')} catch {}
      }
      text('copied',copied?'Copied.':'Select the text above and copy it.')
    }
  }
  bank(f:Flight) {
    const record=bankFlight(f,this.personal)
    this.personal=record.score
    this.newBest=record.best
  }
  result(f:Flight) {
    const rival=this.pilot
    text('verdict',DIFFICULTIES[f.difficulty].name+' · '+f.tower+' of 6 levels built')
    text('end-title',f.won ? f.tower===6?'Full stack!':'Shipped!':f.tower===f.goal-1?'So close.':'Retry?')
    text('total',number(f.score))
    text('best-label',this.newBest?'Personal best':'Best '+number(this.personal))
    const race = rival ? (f.score>rival.score?'You beat the ghost by '+(f.score-rival.score).toLocaleString('en-US')+'.':rival.score===f.score?'An exact tie.':'The ghost led by '+(rival.score-f.score).toLocaleString('en-US')+'.')+' ' : ''
    text('post',race+debrief(f))
    text('result-stack', f.models.map(k=>MODELS[k].name).join(' · '))
    el('end-title').focus({preventScroll:true})
  }
}
