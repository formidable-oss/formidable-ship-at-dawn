import { DASH_TIME, lag, positionAt, type Flight, type Pilot, type FlightEvent } from '../game/flight.ts'
import { clamp, glitchY, mix, PULSES, randomSequence, smooth } from '../game/course.ts'
import type { Projection } from '../game/layout.ts'
import type { Batch, Hue } from './Atlas.ts'
import { Sky } from './Sky.ts'

type Particle = {
  x:number; y:number; vx:number; vy:number; age:number; life:number; size:number; hue:Hue; sharp:boolean
}

const seed = randomSequence(81)
const formation = [[-.31,-.34,.3],[.42,.35,.26],[-.44,.36,.225],[.24,-.43,.2],[.54,-.22,.16]] as const
const exhaust = Array.from({length:88},()=>({speed:1+seed()*.4, tilt:seed()-.5, phase:seed(), size:.35+seed()*.75}))

/** Reuses the same Phaser display objects on every frame, including bursts. */
export class FlightDeck {
  b:Batch
  sky:Sky
  private particles: Particle[] = []
  private flash: Hue = 'white'
  private flashTime = 0
  private rand=randomSequence(51)
  constructor(batch:Batch) { this.b=batch; this.sky=new Sky(batch) }

  clear() {
    this.particles.length=0
    this.flashTime=0
  }

  private burst(x:number, y:number, n:number, hue:Hue, speed:number, s:number) {
    for(let i=0;i<n;i++) {
      const a=i/n*Math.PI*2+this.rand()*.5
      const u=speed*(this.rand()*.8+.3)*s
      this.particles.push({ x,y, vx:Math.cos(a)*u - s*47,vy:Math.sin(a)*u,
        age:0,life:.2+this.rand()*.39, size:(2+this.rand()*5)*s, sharp:i%6===0, hue:i%4?hue:'white' })
    }
  }

  event(v:Projection, f:Flight, e:FlightEvent, still:boolean) {
    const {w,h,s,player,screenY,speed}=v
    const px=player,py=screenY(f.y)
    const b=(x:number,y:number,n:number,hue:Hue,impulse:number)=>this.burst(x,y,still?2:n,hue,impulse,s)
    if (e.kind==='token'||e.kind==='echo') {
      b(px-lag(e.pilot)*speed/PULSES,screenY(e.spark.y),e.kind==='token'?10:4,e.spark.alt||e.pilot?'blue':'lemon',e.kind==='token'?185:85)
    } else if (e.kind==='hit'||e.kind==='break'||e.kind==='shield') {
      const c=e.kind==='hit'?'red':e.kind==='break'?'amber':'blue'
      b(px,screenY(e.glitch.y),50,c,355)
      this.flash=c
      this.flashTime=still?0:.21
    } else if (e.kind==='dash') {
      b(px,py,35,'blue',242)
    } else if(e.kind==='forge') {
      b(.74*w,h*.82-f.tower*h*.081,50,'lemon',333)
      b(px,py,36,'lemon',230)
    } else if(e.kind==='drop') {
      b(px,py,53,e.high?'blue':'lilac',291)
    }
  }

  private trail(v:Projection,x:number,y:number,scale:number,r:number,t:number,boost:boolean,bot:boolean,still:boolean) {
    const n=bot?18:boost?88:53
    const {b}=this
    const w=bot?scale*.35:scale*.4
    const cx=x-Math.cos(r)*w-Math.sin(r)*scale*.141,cy=y-Math.sin(r)*w+Math.cos(r)*scale*(bot?.083:.162)
    const color=bot||boost?'blue':'amber'
    b.glow(color,cx,cy,scale*1.35,.64,scale*.6)
    if (!bot) b.glow(boost?'blue':'red',cx-w*.45,cy,scale*1.9,.53,scale*.55)
    for (let i=0;i<n;i++) {
      const d=exhaust[i]
      const a=still ? d.phase : (t*d.speed*2.7 + d.phase)%1
      const u=scale*a*(bot?.95:boost?2.45:1.55)
      const sz=scale*(bot?.063:.057)*d.size*(1-a*.79)
      const ay=cy-u*r*.5 + Math.sin(a*7+d.phase*3+t*4)*scale*.024*a + d.tilt*(.062+a*.24)*scale
      b.draw(i%3?(boost||bot?'blue':i%4?'amber':'red'):'white',cx-u,ay,sz*(boost?11:3.4),sz,1-a*a,r*.45,true)
    }
    b.draw('white',cx-w*.3,cy,w*.96,scale*.025,.94,r*.5,true)
  }

  private objects(v:Projection,f:Flight) {
    const {screenY,s,span,speed,player,w,h,token,portrait}=v
    const b=this.b, now=f.pulse, frame=Math.floor(14*f.time)
    const toX=(p:number)=>player+(p-now)*speed/PULSES
    let prev: { at:number; y:number } | undefined, fork: typeof prev
    const left=now-PULSES*1.1, right=now+PULSES*3.1
    const line=(from:NonNullable<typeof prev>,to:NonNullable<typeof prev>)=>{
      const ax=toX(from.at), ay=screenY(from.y), bx=toX(to.at), by=screenY(to.y)
      b.line('dark',ax,ay,bx,by,Math.max(4,s*6),.5)
      b.line('blue',ax,ay,bx,by,Math.max(2,s*3),.82,true)
    }
    for(let i=0;i<f.tokens.length;i++) {
      const a=f.tokens[i]
      if(a.at<left) continue
      if(a.at>right) break
      if(a.bypass) {
        // Only the two outside gold pickups join the five-point detour.
        const entry=fork && a.at-fork.at===2 ? fork : prev
        if(entry && a.at-entry.at<=2 && a.at>=now)line(entry,a)
        fork=a
      }
      if(a.alt) continue
      if(fork && a.at-fork.at===1 && !f.tokens[i+1]?.bypass && a.at>=now)line(fork,a)
      if(prev && a.at-prev.at<=2 && a.at>=now) {
        b.line('white',toX(prev.at),screenY(prev.y),toX(a.at),screenY(a.y),Math.max(1,s*1.35),.29,true)
      }
      prev=a
    }
    for(const g of f.hazards) {
      if(g.at<left || g.passed) continue
      if(g.at>right) break
      const x=toX(g.at),y=screenY(glitchY(g,now))
      const size=g.size*span
      if(g.blocker) {
        // Match the endcaps to the collision boundary, including the rider radius.
        const gh=(g.size+.013)*span*2.06, gw=Math.min(.52*gh,portrait?w*.112:h*.102)
        const beats=(g.at-now)/PULSES
        const hot=beats<=DASH_TIME-.1 && !f.dashLeft
        b.glow('red',x,y,gw*2.6,.68+.13*Math.cos(f.time*10),gh*1.78)
        b.draw('block'+frame%8,x,y,gw,gh)
        if(hot) {
          const len=gw*.32, offset=gw*(.59+beats*.55)
          for(const d of [-1,1]) for(const k of [-1,1]) {
            const px=x+d*offset,py=y+k*gh*.52
            b.line('white',px,py,px,py-k*len,Math.max(2,2.4*s),.96)
            b.line('white',px,py,px-d*len,py,Math.max(2,2.4*s),.96)
          }
        }
        continue
      }
      const gh=clamp(size*2.44,token*1.66,token*(g.wall?4.7:2.5))
      const gw=Math.min(gh*(g.wall?.6:.79),portrait?w*.128:h*.109)
      b.glow('red',x,y,gw*2.65,.62+.09*Math.sin(f.time*8),gh*1.9)
      b.draw((g.wall?'wall':'bug')+frame%8,x,y,gw,gh)
      b.draw('red',x,y+gh*.024,gw*1.47,Math.max(1,1.3*s),.61,0,true)
    }
    for (const a of f.tokens) {
      if (a.at<left) continue
      if (a.at>right) break
      const x=toX(a.at),y=screenY(a.y), charge=!!a.charge
      const color=a.alt?'blue':'amber'
      if(a.owner>=0) {
        if (charge && f.agents && now-a.at<lag(f.agents)) {
          b.glow('blue',x,y,token*1.52,.62)
          b.draw('star-blue',x,y,token*.59,token*.59,.98,f.time*4,true)
        }
        continue
      }
      const alpha=clamp(1-(now-a.at-lag(f.agents))*.45,.12,1)
      const sz=token*(a.alt?1.13:charge?1.05:.94)
      const k=(frame+a.at)%16
      b.glow(color,x,y,sz*2.63,(.46+.075*Math.sin(f.time*7+a.at))*alpha)
      b.draw((a.alt?'credit':'gold')+k,x,y,sz,sz,alpha)
      if (charge) {
        const theta=f.time*3.5+a.at
        b.draw(a.alt?'star-white':'star-blue',x+Math.cos(theta)*sz*.54,y+Math.sin(theta)*sz*.57,sz*.49,sz*.49,alpha)
      }
    }
    for(const d of f.course.drops) {
      const x=toX(d.at)
      if (x>w*1.22 || x<player-w*.18) continue
      for (let i=0;i<=1;i++) {
        const sy=screenY(i?.743:.257)
        const alpha=clamp((d.at-now+4)*.25,0,1)
        const a=i?'lilac':'blue'
        const pw=Math.min(span*.26,w*.22)
        b.glow(a,x,sy,pw*1.88,.5*alpha,span*.52)
        b.draw('portal'+i,x,sy,pw,span*.48,alpha)
        for(let k=0;k<12;k++) {
          const angle=k*.524+f.time*2.8
          b.draw('star-'+a,x+Math.cos(angle)*pw*.321-Math.sin(angle)*pw*.115,sy+Math.sin(angle)*span*.202,8*s,8*s,alpha,0,true)
        }
      }
    }
  }

  private squad(v:Projection,f:Flight,rival:Pilot | null,age:number,still:boolean) {
    const {b}=this
    const {w,h,avatar,player,speed,screenY}=v
    const t=f.time+age
    const flyOut=smooth((age-.5)/1.7)
    const frame=Math.floor(t*13)%8
    const y=screenY(f.y), x=player
    if(rival && !age) {
      const ry=screenY(positionAt(rival.tape,f.pulse))
      b.glow('lilac',x,ry,avatar*1.38,.59,avatar*.69)
      b.draw('rival'+frame,x,ry,avatar*.83,avatar*.53,.52)
      b.draw('star-lilac',x,ry-avatar*.31,avatar*.16,avatar*.16,.82)
    }
    // A dotted cyan tracer shows the strip of history the agents are following.
    if(!age && f.agents) {
      for(let j=1;j<=lag(f.agents)*5;j++) {
        const xx=x-j*speed/(PULSES*5)
        const py=screenY(positionAt(f.tape,Math.min(Math.floor(f.pulse),f.pulse-j/5)))
        b.draw('blue',xx,py,avatar*.026,avatar*.026,.57,0,true)
      }
    }
    const bx=mix(x,w+avatar,flyOut), by=mix(y,h*.26,flyOut)-Math.sin(flyOut*Math.PI)*h*.19
    const r=still?0:clamp(f.velocity*.31,-.34,.34)*(1-smooth(age*3))-.26*Math.sin(flyOut*Math.PI)
    if(f.boosting && !age) {
      for(let j=3;j>=1;j--) b.draw('bike'+frame,x-avatar*.29*j,y-avatar*.21*j*r,avatar,avatar*48/76,.32-j*.075,r)
      b.glow('blue',x,y,avatar*2.57,.8,avatar*1.1)
    }
    this.trail(v,bx,by,avatar,r,t,f.boosting,false,still)
    for(let i=f.agents;i>0;i--) {
      const a=i*1.26+t*3.29
      const depart=smooth((age-.52-i*.071)/1.69)
      const ax=mix(x-lag(i)*speed/PULSES,w+avatar,depart)
      const ay=mix(screenY(f.agentY(i)),h*(.26+.18*Math.cos(a)),depart)-Math.sin(depart*Math.PI)*h*.19
      const size=avatar*clamp(.377-i*.015,.28,.4)
      this.trail(v,ax,ay,size,0,t,false,true,still)
      b.draw('bot'+((frame+i)%8),ax,ay,size,size*23/30)
    }
    const flicker=f.time-f.lastHit<.88 && !still && !age && Math.sin(f.time*26)<0
    b.draw('bike'+frame,bx,by,avatar,avatar*48/76,flicker?.54:1,r)
    if((f.guard || f.boosting) && !age) {
      const w=avatar*(f.boosting?1.44:1.18)
      b.draw('shield',bx,by,w,w*.81,f.boosting?1:.74,0,true)
    }
  }

  /** The crew reforms beside the tower, within the space left by the score. */
  private homecoming(v:Projection,f:Flight,age:number,still:boolean) {
    const {w,h,portrait}=v
    const gap=this.sky.summary
    if(portrait&&!gap)return
    const ease=still?1:smooth((age-(portrait?3.18:2.6))/.96)
    if(!ease)return
    const height=gap?gap.bottom-gap.top:h
    if(height<.085*h)return
    const narrow=w/h<1.38 || v.short
    const scale=gap?Math.min(w*.44,height*.79):Math.min(w*(narrow?.177:.211),h*.373)
    const t=still?0:age, frame=Math.floor(13*t)%8
    const anchor=gap?(gap.top+gap.bottom)*.5:h*(f.won?.565:.643)
    const x=(portrait?.308:narrow?.679:.626)*w-scale*(1-ease)*.25
    const y=anchor+scale*(.032*Math.sin(2.6*t)+(1-ease)*.29)
    const r=still?0:(f.won?-.07:.05)+.029*Math.sin(2.6*t+1)
    this.b.glow('amber',x,y+scale*.12,scale*1.35,.38*ease,scale*.86)
    this.b.draw('bike'+frame,x,y,scale,scale*48/76,ease,r)
    for(let i=0;i<f.agents;i++) {
      const [dx,dy,k]=formation[i],theta=t*2.7+i*2
      const ax=x+(dx+.023*Math.sin(theta))*scale
      const ay=y+(dy+.037*Math.cos(theta))*scale
      this.b.glow('blue',ax,ay,scale*k*1.37,.46*ease)
      this.b.draw('bot'+((frame+i+2)%8),ax,ay,scale*k,scale*k*23/30,ease,.066*Math.sin(theta))
    }
  }

  draw(v:Projection, f:Flight, rival:Pilot|null, finale:number, dt:number, still:boolean) {
    this.sky.flight(v,f,finale,still)
    if(!finale) this.objects(v,f)
    if(!finale||(!still&&finale<2.6)) this.squad(v,f,rival,finale,still)
    else this.homecoming(v,f,finale,still)
    const b=this.b
    for(let i=this.particles.length-1;i>=0;i--) {
      const p=this.particles[i]
      p.age+=dt
      if (p.age>=p.life) {
        this.particles[i]=this.particles[this.particles.length-1]
        this.particles.pop()
        continue
      }
      p.x+=dt*p.vx
      p.y+=dt*p.vy
      p.vy+=dt*212*v.s
      const a=1-p.age/p.life
      const sz=p.size*(.4+.6*a)
      b.draw(p.sharp?'star-'+p.hue:p.hue,p.x,p.y,sz*(p.sharp?3:1.45),sz*(p.sharp?3:1),Math.min(1,a*2),0,true)
    }
    if(this.flashTime>0) {
      this.flashTime-=dt
      b.draw(this.flash,v.w/2,v.h/2,v.w,v.h,this.flashTime*.74,0,true)
    }
    b.end()
  }
}
