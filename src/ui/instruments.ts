import { MODELS, PULSES, SECTOR, SECTOR_NAMES, SECTORS, DIFFICULTIES, clamp } from '../game/course.ts'
import { DASH_TIME, lag, type Flight, type FlightEvent, type Pilot } from '../game/flight.ts'
import type { Projection } from '../game/layout.ts'
import { echoes, el, isTouch, number, show, text } from './common.ts'

const clocks = (time:number) => {
  const minutes = (22*60+Math.floor(time*5))%1440
  return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')
}
const names:Record<string,string> = {
  swarm:'three agents. one merge conflict.', context:'lost the plot at token 999,999.',
  local:'airplane mode. still shipping.', cache:'the demo finished before the pitch.',
  turbo:'new model just dropped. so did prod.', open:'wake up. they open-sourced the sun.',
}
const chatter = [
  ['@coldstart', 'it passed every test. there was one.'],
  ['@worktree', 'agent 3 is reviewing agent 3.'],
  ['@nightshift', 'left it running. it wrote its own todo list.'],
  ['@evals', 'the benchmark has hired a lawyer.'],
  ['@context', 'the agent has compacted the universe.'],
  ['@mainbranch', 'our demo has a user. it’s the jury.'],
]

export class Instruments {
  private radio = el('radio')
  private bars = Array.from(el('legs').children) as HTMLElement[]
  private labels = Array.from(el('fork').children) as HTMLElement[]
  private signalUntil = 0
  private hintUntil = 0
  private lastTick = -1
  private lastLeg = -1
  private lastTip = ''
  private lastStreak = 0
  private modelTip = ''
  private lastCharge = 0

  outOfReach(f:Flight) {
    return !f.finished && f.tower+SECTORS-f.legs.length<f.goal
  }
  reset() {
    this.lastTick = this.lastLeg = -1
    this.signalUntil = this.hintUntil = this.lastStreak = this.lastCharge = 0
    this.lastTip = this.modelTip = ''
    show('fork', false)
    show('announcement',false)
    text('stack','')
    this.tip('Flight controls', isTouch() ? 'Drag anywhere to steer' : 'Drag or use ↑ ↓ to steer')
  }
  private tip(kicker:string, msg:string) {
    if (msg===this.lastTip) return
    this.radio.children[0].textContent=kicker
    this.radio.children[1].textContent=msg
    this.lastTip=msg
  }
  private tell(t:number, kicker:string, msg:string, duration:number, bad=false) {
    text('callout',kicker)
    text('headline',msg)
    el('announcement').classList.toggle('bad',bad)
    show('announcement',true)
    this.signalUntil = t + duration
  }
  event(f: Flight, e:FlightEvent) {
    switch (e.kind) {
      case 'drop':
        this.modelTip = names[e.model]
        this.tell(f.time,'Model installed',MODELS[e.model].name,1.35)
        this.tip('@modelwatch',this.modelTip)
        this.hintUntil=f.time+1.94
        text('stack', f.models.map(k=>MODELS[k].name).join(' · '))
        break
      case 'forge':
        this.tell(f.time,'Leg '+(e.leg+1)+' complete  ·  '+e.tokens+' tokens',e.perfect?'Clean build':'+1 tower level',1.45)
        this.tip(e.perfect&&e.leg===0?'@svgbench':'@builders',e.perfect&&e.leg===0?'both wheels this time.':'shipped. straight to main.')
        this.hintUntil=f.time+2.25
        break
      case 'miss':
        this.tell(f.time,'Leg '+(e.leg+1)+'  ·  '+e.tokens+'/'+e.goal+' tokens','Build stalled',1.45,true)
        if(this.outOfReach(f)){
          this.tip('Tower out of reach',isTouch()?'Fly for points or tap ↺ to retry':'Fly for points or press R to retry')
        }else this.tip('Next leg','Follow the gold. Keep what you build.')
        this.hintUntil=f.time+2.4
        break
      case 'hit':
        this.tip('429 · Rate limited',e.amount?'−'+e.amount+' tokens. Dash through red.':'Dash through red glitches.')
        this.hintUntil=f.time+1.76
        this.lastStreak = -1
        break
      case 'shield':
        this.tip('Shield used','Local took the hit.')
        this.hintUntil=f.time+1.9
        break
      case 'break':
        this.tip('Glitch cleared','+'+e.amount+' points')
        this.hintUntil=f.time+1.1
        break
      case 'token':
        if (this.lastStreak<0 && f.streak>=10) {
          this.tip('@mainbranch','we’re so back.')
          this.hintUntil=f.time+1.65
          this.lastStreak = f.streak
        }
        break
    }
  }

  update(f:Flight,v:Projection,rival:Pilot|null) {
    if (f.tick===this.lastTick) return
    const t=f.time, leg=f.leg, p=f.pulse, timeInLeg=t%16
    this.lastTick=f.tick
    text('score',number(f.score))
    text('factor','×'+f.multiplier)
    text('streak',f.streak >= 2 ? f.streak+' streak' : '')
    show('opponent',!!rival)
    if (rival) {
      const diff=f.score-(rival.splits[f.splits.length-1]??0)
      text('opponent',diff===0?'Ghost · tied':Math.abs(diff).toLocaleString('en-US')+(diff>0?' ahead':' behind'))
    }
    text('cargo',String(f.cargo))
    text('quota','/ '+f.target)
    text('clock',clocks(t))
    const ready=f.cargo>=f.target
    el('legs').classList.toggle('active',ready)
    el('cargo').parentElement!.classList.toggle('ready',ready)
    if(this.lastLeg!==leg) {
      this.lastLeg=leg
      show('retry',this.outOfReach(f))
      this.bars.forEach((bar,i)=>{
        bar.className=i<leg ? f.legs[i].success?'done':'miss' : i===leg?'next':''
      })
    }
    const route = DIFFICULTIES[f.difficulty].name+' · Leg '+(leg+1)+'/6'
    const goal = f.tower >= f.goal ? 'Tower lit' : f.tower+'/'+f.goal+' built'
    text('aim',route+' · '+goal)
    this.bars[leg].style.setProperty('--p', (p%SECTOR)/SECTOR*100+'%')
    if(this.signalUntil && t>=this.signalUntil) {
      show('announcement',false)
      this.signalUntil=0
    }
    const gates=DIFFICULTIES[f.difficulty].blockers
    const firstRed=f.hazards[0].at/PULSES
    // An immediate press when the cue appears must last through contact.
    const dashCue=firstRed-DASH_TIME+.1
    const blocker=f.hazards.find(g=>g.blocker&&g.at>p&&g.at-p<1.6*PULSES)
    const dashNow=blocker?(blocker.at-p)/PULSES<=DASH_TIME-.1:!gates&&t>=dashCue&&t<firstRed
    el('dash').classList.toggle('prompt',!f.dashLeft&&dashNow)
    const charge=Math.ceil(f.dashLeft*10)
    if(charge!==this.lastCharge || f.tick<10) {
      this.lastCharge=charge
      text('boost-label',charge?(charge/10).toFixed(1)+'s':'Dash')
      el('dash').classList.toggle('cooling',!!charge)
      el('dash').setAttribute('aria-disabled',String(!!charge))
      el('charge').style.transform='scaleX('+(1-f.dashLeft/f.cooldown)+')'
    }
    const offer=f.course.drops.find(d=>d.at>p&&d.at-p<3.12*PULSES)
    show('fork',!!offer)
    if(blocker){
      const seconds=(blocker.at-p)/PULSES
      if(f.time+seconds < f.lastDash+DASH_TIME){
        this.tip('Dash active','Break through the gate')
      }else if(f.dashLeft>=seconds){
        this.tip('Dash charging','Take the blue detour')
      }else if(dashNow&&!f.dashLeft){
        this.tip('Roadblock',isTouch()?'Tap Dash now or take blue':'Press Space now or take blue')
      }else this.tip('Roadblock ahead','Save Dash or follow blue')
      return
    }
    if(offer) {
      const point=v.player+(offer.at-p)*v.speed/PULSES
      this.labels.forEach((l,i)=>{
        const m=MODELS[i?offer.bottom:offer.top]
        if (l.firstElementChild!.textContent!==m.name) {
          l.firstElementChild!.textContent=m.name
          l.lastElementChild!.textContent=m.effect
        }
        // Keep the text away from both the right bezel and the courier.
        l.style.left=clamp((point+(v.portrait?.19:.115)*v.w)/v.w,v.portrait?.616:.49,v.portrait?.736:.879)*100+'%'
        l.style.top=v.screenY(i?.743:.257)/v.h*100+'%'
      })
      const short=f.target-f.cargo
      // Wait for the last wingman before promising a rescue.
      const rescue=(offer.top==='open'||offer.bottom==='open') && short>0 && short<=6 &&
        !f.tokens.some(s=>s.owner<0 && s.at<offer.at && s.at+lag(f.agents)>p)
      this.tip('New model drop',rescue ?
        (f.tower===f.goal-1?'Open weights lights the tower':'Open weights saves this level') :
        'Fly high or low to install one')
      return
    }
    // The first blue lane reaches the rider at 4.5s. An early hit shouldn't
    // hide the lesson, but an impact inside the lane still gets its warning.
    const blue=leg===1 && timeInLeg>=3.25 && timeInLeg<5.5
    if(t<this.hintUntil && !(blue && timeInLeg<4.5)) return
    if(leg===0 && gates && t>1.8 && t<6.4) this.tip('Red gates','Save Dash or follow the blue detour')
    else if(leg===0 && t<dashCue) this.tip('Flight controls',isTouch()?'Drag anywhere to steer':'Drag or use ↑ ↓ to steer')
    else if(leg===0 && !gates && t<6.4) this.tip('Red glitches',isTouch()?'Tap Dash just before red':'Press Space just before red')
    else if(leg===0) this.tip('Build the column','Collect '+f.target+' gold tokens this leg')
    else if(blue&&!gates) this.tip('Bonus route','Blue pays double. Pick a lane.')
    else if(leg===1 && timeInLeg<3.25 && f.agents) this.tip('Agent online','It repeats your flight and catches misses')
    else if(timeInLeg>7.5 && timeInLeg<12.5) this.tip(...chatter[leg] as [string,string])
    else if(timeInLeg>13.2) this.tip('Checkpoint',ready?'Cargo ready to ship':(f.target-f.cargo)+' more to build this level')
    else this.tip('Leg 0'+(leg+1)+'  ·  '+SECTOR_NAMES[leg],f.agents+' agent'+(f.agents===1?'':'s')+'  ·  '+echoes(f.echoes))
  }
}
