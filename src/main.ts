import Phaser from 'phaser'
import { bake, Batch } from './art/Atlas.ts'
import { FlightDeck } from './art/FlightDeck.ts'
import { Soundtrack } from './audio/Soundtrack.ts'
import { Flight, HZ, type Control } from './game/flight.ts'
import { projection, type Projection } from './game/layout.ts'
import { art, el, read, show, status, text, write } from './ui/common.ts'
import { Instruments } from './ui/instruments.ts'
import { Menus } from './ui/menus.ts'
import { saveCard, card } from './ui/postcard.ts'
import { dailySeed } from './game/course.ts'

type Mode = 'title'|'play'|'paused'|'finale'|'result'
function viewport() {
  const box=el('game').getBoundingClientRect()
  const ratio=Math.min(devicePixelRatio||1,2,Math.sqrt(2350000/(box.width*box.height)))
  return { width:Math.max(1,Math.round(box.width*ratio)),height:Math.max(1,Math.round(box.height*ratio)),ratio }
}

class NightFlight extends Phaser.Scene {
  menus = new Menus()
  hud = new Instruments()
  music = new Soundtrack()
  mode:Mode = 'title'
  deck!:FlightDeck
  batch!:Batch
  flight!:Flight
  view!:Projection
  still=(read('reduced')??String(matchMedia('(prefers-reduced-motion: reduce)').matches))==='true'
  muted=read('muted')==='true'
  control:Control={axis:0,target:null}
  clock=0
  private riders!:HTMLCanvasElement[]
  private held=new Set<string>()
  private finger:number|null=null
  private finale=0
  private remainder=0
  private charging=false
  private loaded=false
  private abort=new AbortController()
  constructor() {super('night-flight')}

  preload() {
    this.load.on('progress',(p:number)=>text('launch-label','Loading '+Math.floor(p*100)+'%'))
    this.load.on('loaderror',()=>status('A landscape failed to load. Reopen the game to retry.'))
    for(const id of ['launch','portrait','city','aurora','dawn']) this.load.image(id,art(id))
  }
  create() {
    this.riders=bake(this)
    this.batch=new Batch(this)
    this.deck=new FlightDeck(this.batch)
    this.size()
    const observe=new ResizeObserver(()=>this.size())
    observe.observe(el('game'))
    observe.observe(el('post'))
    this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{
      this.abort.abort()
      observe.disconnect()
      this.music.destroy()
    })
    this.listen()
    this.setMuted(this.muted)
    this.menus.title()
    el<HTMLButtonElement>('start').disabled=false
    el<HTMLButtonElement>('difficulty').disabled=false
    this.loaded=true
    if (import.meta.env.DEV) Object.assign(window,{ dawnDebug:{ scene:this,card } })
    if (location.hash.startsWith('#race=') && !this.menus.pilot) status('Invalid ghost. The daily route is ready.')
  }
  private size() {
    const {width,height,ratio}=viewport()
    if(this.scale.width!==width||this.scale.height!==height) this.scale.resize(width,height)
    this.view=projection(width,height,ratio)
    this.fitResult()
  }
  private fitResult(){
    this.deck.sky.summary=undefined
    if(this.mode!=='result'||!this.view.portrait)return
    const ratio=this.view.h/el('game').clientHeight
    const top=el('total').parentElement!.getBoundingClientRect().bottom*ratio
    const bottom=el('post').getBoundingClientRect().top*ratio
    if(bottom>top)this.deck.sky.summary={top,bottom}
    const style=el('ending').style
    style.setProperty('--score-end',top/ratio+'px')
    style.setProperty('--summary-start',bottom/ratio+'px')
  }
  private switchTo(mode:Mode) {
    this.mode=mode
    document.body.dataset.state=mode
    show('title',mode==='title')
    show('pause',mode==='play')
    show('retry',mode==='play'&&this.hud.outOfReach(this.flight))
    show('hud',mode==='play'||mode==='paused')
    show('ending',mode==='result')
    this.held.clear()
    this.finger=null
    this.control={axis:0,target:null}
    this.remainder=0
  }
  private setMuted(mute:boolean) {
    this.muted=mute
    this.music.setMuted(mute)
    el('audio').setAttribute('aria-pressed',String(mute))
    el('audio').setAttribute('aria-label',mute?'Unmute':'Mute')
    write('muted',String(mute))
  }
  private toggleMute() {
    this.setMuted(!this.muted)
    this.music.unlock()
  }
  private fullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(()=>{})
    else if (document.fullscreenEnabled) void document.documentElement.requestFullscreen().catch(()=>status('Fullscreen is unavailable here.'))
  }
  private listen() {
    const {signal}=this.abort
    window.addEventListener('keydown',e=>this.onKey(e),{signal})
    window.addEventListener('keyup',e=>this.held.delete(e.code),{signal})
    window.addEventListener('blur',()=>this.pause(),{signal})
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden) this.pause()
      else if(this.mode==='title') this.menus.title()
    },{signal})
    window.addEventListener('hashchange',()=>{
      if(this.mode!=='title') return
      this.menus.close()
      this.menus.syncLink()
      this.menus.title()
    },{signal})
    const updateFull=()=>{
      const full=!!document.fullscreenElement
      el('full').setAttribute('aria-pressed',String(full))
      el('full').setAttribute('aria-label',full?'Exit fullscreen':'Enter fullscreen')
      show('full',!!document.fullscreenEnabled)
    }
    document.addEventListener('fullscreenchange',updateFull,{signal})
    updateFull()
    const stage=el('game')
    const steer=(e:PointerEvent)=>{
      if(e.pointerId!==this.finger||this.mode!=='play') return
      const box=stage.getBoundingClientRect()
      this.control.target=this.view.toUnit((e.clientY-box.top)/box.height*this.view.h)
    }
    stage.addEventListener('pointerdown',e=>{
      if(this.mode!=='play'||this.menus.dialog.open) return
      e.preventDefault()
      if(e.button===2 || this.finger!==null) {this.flight.dash();return}
      this.finger=e.pointerId
      stage.setPointerCapture(e.pointerId)
      steer(e)
    },{signal})
    stage.addEventListener('pointermove',steer,{signal})
    for(const name of ['pointerup','pointercancel','lostpointercapture'] as const) {
      stage.addEventListener(name,e=>{if((e as PointerEvent).pointerId===this.finger) this.finger=null},{signal})
    }
    document.addEventListener('pointerdown',e=>{
      if(!(e.target as Element).closest('#audio')) this.music.unlock()
    },{signal,capture:true})
    el('audio').onclick=()=>this.toggleMute()
    el('full').onclick=()=>this.fullscreen()
    el('start').onclick=()=>this.start()
    el('difficulty').onclick=()=>{this.music.cue('select');this.menus.chooseDifficulty()}
    el('retry').onclick=()=>this.start(true)
    el('guide').onclick=()=>{this.music.cue('select');this.menus.guide(()=>this.start())}
    el('route').onclick=()=>{this.music.cue('select');this.menus.choose()}
    el('pause').onclick=()=>this.pause()
    el('dash').onpointerdown=e=>{
      if(this.mode!=='play') return
      e.preventDefault()
      this.flight.dash()
    }
    el('dash').onclick=e=>{if(!e.detail&&this.mode==='play') this.flight.dash()}
    el('again').onclick=()=>this.start(true)
    el('home').onclick=()=>this.home()
    el('postcard').onclick=()=>void saveCard(this.flight)
    el('share').onclick=()=>this.menus.share(this.flight)
  }
  private onKey(e:KeyboardEvent) {
    if(e.ctrlKey||e.altKey||e.metaKey||!this.loaded) return
    if(this.menus.dialog.open) {
      if(e.code==='KeyP'&&this.menus.mode==='pause'&&!e.repeat) this.menus.dismiss()
      return
    }
    if(!e.repeat&&e.code==='KeyM') {this.toggleMute();return}
    if(!e.repeat&&e.code==='KeyF') {this.fullscreen();return}
    if (this.mode==='play') {
      if(e.code==='KeyR'&&!e.repeat&&this.hud.outOfReach(this.flight)){this.start(true);return}
      if (['KeyW','KeyS','ArrowUp','ArrowDown'].includes(e.code)) {
        e.preventDefault()
        this.control.target=null
        this.held.add(e.code)
      }
      if(e.code==='Space'||e.code==='ShiftLeft'||e.code==='ShiftRight') {
        e.preventDefault()
        if(!e.repeat) this.flight.dash()
      }
      if(!e.repeat&&(e.code==='KeyP'||e.code==='Escape')) {e.preventDefault();this.pause()}
    } else if(this.mode==='result' && !e.repeat && e.code==='Escape') this.home()
    else if(['title','result'].includes(this.mode)&&!e.repeat&&['Enter','Space'].includes(e.code)) {
      if ((e.target as Element).closest('button,a')) return
      e.preventDefault()
      this.start(this.mode==='result')
    }
  }
  start(retry=false) {
    this.menus.close()
    if(!retry&&this.menus.daily&&dailySeed()!==this.menus.seed) this.menus.title()
    this.flight=new Flight(this.menus.seed,undefined,this.menus.difficulty)
    this.switchTo('play')
    this.deck.sky.summary=undefined
    this.deck.clear()
    this.hud.reset()
    this.finale=0
    this.charging=false
    this.music.unlock()
    this.music.setPhase('play')
    this.music.cue('launch')
    ;(document.activeElement as HTMLElement)?.blur()
    this.hud.update(this.flight,this.view,this.menus.pilot)
  }
  private home() {
    this.menus.close()
    this.switchTo('title')
    this.music.setPhase('title')
    this.menus.title()
  }
  pause() {
    if (this.mode!=='play') return
    this.switchTo('paused')
    this.music.setPhase('pause',this.flight.time)
    this.menus.pause(this.still,()=>{
      this.switchTo('play')
      this.music.unlock()
      this.music.setPhase('play',this.flight.time)
    },()=>this.start(true),()=>this.home(),v=>{
      this.still=v
      write('reduced',String(v))
    })
  }
  private step() {
    const g=this.flight
    g.step(this.control)
    for (const e of g.events) {
      this.deck.event(this.view,g,e,this.still)
      this.music.cue(e.kind,g.streak)
      this.hud.event(g,e)
      if (e.kind==='hit'&&!this.still) this.cameras.main.shake(143,.004,true)
    }
    g.events.length=0
    if (g.finished) {
      this.menus.bank(g)
      this.switchTo('finale')
      this.music.setPhase(g.won?'won':'lost')
      this.music.cue(g.won?'win':'lose')
    }
  }
  update(_time:number,delta:number) {
    const dt=Math.min(.125,delta/1000)
    this.clock+=dt
    if(this.mode==='title') {
      if(this.menus.mode==='difficulty'){
        const preview=el<HTMLCanvasElement>('mode-art')
        const ctx=preview.getContext('2d')!
        const t=this.still?0:this.clock
        ctx.clearRect(0,0,preview.width,preview.height)
        ctx.drawImage(this.riders[Math.floor(t*13)%8],91,9+Math.round(Math.sin(t*3)*6),228,144)
      }
      this.deck.sky.menu(this.view,this.clock,this.still)
      this.batch.end()
      return
    }
    const f=this.flight
    if(this.mode==='play') {
      this.control.axis=Number(this.held.has('ArrowDown')||this.held.has('KeyS'))-Number(this.held.has('ArrowUp')||this.held.has('KeyW'))
      this.remainder+=dt*HZ
      while(this.remainder>=1&&!f.finished) {this.remainder--;this.step()}
      this.music.update(f.time,f.streak,f.boosting)
      if (this.charging&&f.dashLeft===0) this.music.cue('ready')
      this.charging=f.dashLeft>0
      this.hud.update(f,this.view,this.menus.pilot)
    } else if(this.mode==='paused') {
      return
    }
    if(f.finished) {
      this.finale+=dt
      if(this.mode==='finale' && this.finale>(this.still?.4:3.18)) {
        this.switchTo('result')
        this.menus.result(f)
        this.fitResult()
      }
    }
    this.deck.draw(this.view,f,this.menus.pilot,this.finale,dt,this.still)
  }
}

const size=viewport()
new Phaser.Game({
  // The same pixel sprites and additive passes work on Canvas, including on
  // software-rendered browsers where WebGL emulation can swamp input.
  type:Phaser.CANVAS, parent:'game', width:size.width, height:size.height, backgroundColor:'#080a20',
  title:'Ship at Dawn', scene:[new NightFlight()], banner:false, autoFocus:false,
  audio:{noAudio:true}, render:{ antialias:true, roundPixels:false }, disableContextMenu:true,
  scale:{mode:Phaser.Scale.NONE}, input:{keyboard:false,mouse:false,touch:false},
  fps:{smoothStep:false}, loader:{imageLoadType:'HTMLImageElement'},
})
