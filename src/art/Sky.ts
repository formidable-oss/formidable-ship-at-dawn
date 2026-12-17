import { clamp, mix, randomSequence, smooth, SECTOR, PULSES } from '../game/course.ts'
import type { Flight } from '../game/flight.ts'
import type { Projection } from '../game/layout.ts'
import type { Batch, Hue } from './Atlas.ts'

const rng=randomSequence(407)
const dust=Array.from({ length: 170 },()=>({ x:rng(), y:rng(), speed:.3+rng(), phase:rng()*6.28, r:.5+rng()*2.2 }))
const tau=Math.PI*2
const fract=(x:number)=>x-Math.floor(x)

export class Sky {
  b: Batch
  summary?: {top:number; bottom:number}
  constructor(batch:Batch) { this.b=batch }

  menu(v:Projection, time:number, still:boolean) {
    const {w,h,portrait}=v
    const t=still?0:time
    const aspect=portrait ? 873/1801 : 1672/941
    const iw=portrait ? Math.max(w,Math.min(w*1.21,h*aspect)) : Math.max(w,Math.min(w*1.2,h*aspect))
    const ih=portrait ? Math.max(h,Math.min(h*1.12,iw/aspect)) : Math.max(h,Math.min(h*1.12,iw/aspect))
    const left=(w-iw)*(portrait?.5:.921)
    const top=(h-ih)*.47
    this.b.draw(portrait?'portrait':'launch',left+iw/2,top+ih/2,iw,ih)
    this.stars(v,t,.98,portrait?.39:.35)
    const FX=left+iw*(portrait?.213:.564), FY=top+ih*(portrait?.413:.249)
    this.b.glow('amber',FX,FY,v.s*108,.28+Math.sin(7*t)*.08)
    for (let i=0;i<24;i++) {
      const d=dust[i], a=fract(d.x+t*.42)
      const size=(1-a)*v.s*4
      this.b.draw(i%2?'amber':'lemon',FX+Math.sin(d.phase+3*a)*v.s*a*25,FY-a*48*v.s,size,size*1.6,1-a)
    }
    const bx=left+iw*(portrait?.31:.612), by=top+ih*(portrait?.59:.633)
    this.b.glow('amber',bx,by,iw*.16,.27+Math.sin(t*8)*.04,ih*.118)
    for(let i=0;i<55;i++){
      const d=dust[i]
      const a=fract(d.x+t*d.speed*.84)
      const x=bx-a*iw*(portrait?.3:.24)
      const y=by+ih*a*(portrait?.052:.109)+Math.sin(d.phase+a*2)*a*ih*.034
      const k=(1-a)*v.s*d.r
      this.b.draw(i%2?'white':'amber',x,y,k*8,k*1.3,1-a,-.24,true)
    }
    if(!still) this.meteor(v,t)
  }

  private meteor({w,h,s}:Projection,t:number) {
    const a=fract(t*.142+ .92)*7
    if(a>1) return
    const x=w*(.65-a*.33), y=h*(.01+a*.265)
    for(let i=0;i<33;i++){
      const k=1-i/33
      this.b.draw('white',x+w*.003*i,y-h*.0024*i,5*s*k,s*2,k*Math.sin(a*Math.PI),-.38,true)
    }
    this.b.glow('blue',x,y,34*s,Math.sin(a*Math.PI)*.52)
  }

  private stars({w,h,s}:Projection,t:number,strength:number,extent:number) {
    for(let i=0;i<dust.length;i++){
      const d=dust[i]
      const a=(.6+.4*Math.sin(t*d.speed*2+d.phase))
      const size=(i%11?1:6)*d.r*s*(.62+.38*a)
      this.b.draw(i%11?'white':(i%2?'star-blue':'star-white'),d.x*w,d.y*h*extent,size,size,strength*a*.83,0,true)
    }
  }

  private flyby(v:Projection, t:number, name:string, alpha:number, near:boolean, still:boolean) {
    if (alpha<=0) return
    const {w,h}=v
    const height=h*(near?.248:.33)
    const width=height*(1024/180)
    const left= -(((still?0:t*h*(near?.355:.134))+width*.3)%width)
    for(let x=left;x<w;x+=width) this.b.draw(name,Math.round(x)+width/2,h-height/2,width+1,height,alpha)
  }

  flight(v:Projection, f:Flight, finale:number, still:boolean) {
    const {w,h,s,portrait}=v
    const b=this.b, t=f.time+finale
    const aurora=smooth((t-28)/6), sunrise=smooth((t-75)/9)
    const travel=still?0:f.time+Math.min(1,finale)
    for (const [image,a,start] of [['city',1,0],['aurora',aurora,27],['dawn',sunrise,75]] as const) {
      if (a===0 || image==='city'&&aurora===1 || image==='aurora'&&sunrise===1) continue
      const iw=Math.max(w*1.04,h*2.4)
      const pos=clamp(.19+(travel-start)*.017,.12,.87)
      b.draw(image,iw/2-(iw-w)*pos,h/2,iw,h,a)
    }
    this.stars(v,still?0:t,.85-.52*sunrise,.56)
    if(!still) this.meteor(v,t+2)
    const collapse=smooth((t-60)/6)*(1-smooth((t-74)/7))
    if(collapse>0) {
      b.draw('dark',w/2,h/2,w,h,.59*collapse)
      const size=Math.min(w*.86,h*1.05)*(.68+.33*collapse)
      const cx=w*(portrait?.62:(.82-(t-60)*.022)), cy=h*(portrait?.29:.37)
      b.glow('red',cx,cy,size*1.25, .48*collapse,size*.72)
      b.draw('eclipse',cx,cy,size,size*.6,collapse,-.21)
      for(let i=0;i<76;i++) {
        const d=dust[i], r=fract(d.x-(still?0:t*.18))
        const orbit=d.phase+Math.PI*(1-r)*2
        const dx=size*(.15+.42*r)*Math.cos(orbit)
        const dy=size*(.15+.27*r)*Math.sin(orbit)
        b.draw(i%2?'amber':'lilac',cx+dx,cy+dy,s*7,s*2,collapse*(1-r),orbit+1.57,true)
      }
    }
    // A mix of still and fast-moving silhouettes gives the player a speed cue.
    const blend=aurora*(1-sunrise)
    for(let i=0;i<=1;i++) {
      this.flyby(v,travel,'town'+i,(1-blend)*.9,!!i,still)
      this.flyby(v,travel,'ridge'+i,blend*.94,!!i,still)
    }
    b.draw('dark',w/2,h/2,w,h,.08 + .14*sunrise*(1-smooth(finale)))
    b.draw('shade',w/2,h/2,w,h,.91)
    if(!still) {
      const z=travel*.051
      for (let i=0;i<92;i++) {
        const d=dust[i]
        const x=fract(d.x-z*(1+i%8))*w, y=(d.y*.9+.05)*h
        const k=s*d.r
        b.draw(i%3?'white':'blue',x,y,k*(i%4?1:5),k*.75,.34)
      }
    }
    if(finale>0) {
      const k=still?1:smooth(finale/1.5)
      const x=w*mix(.5,portrait?.708:w/h<1.38 || v.short?.853:.815,still?1:smooth((finale-1.6)/1.7))
      let height=Math.min(h*(v.short?.089:.104), w*.105)
      let base=h*(portrait?.64:.85)
      // On phones, frame the column in the gap between the score and retry text.
      if(portrait&&this.summary) {
        const {top,bottom}=this.summary
        const tiers=f.won?f.tower+1.4:f.goal
        const gap=Math.max(0,bottom-top)
        const fit=Math.min(h*.087,w*.139,gap*.87/tiers)
        const ease=still?1:smooth((finale-3.18)/.36)
        height=mix(height,fit,ease)
        base=mix(base,(bottom+top+fit*tiers)/2,ease)
      }
      if(!f.won)for(let i=f.tower;i<f.goal;i++){
        this.b.draw('blueprint',x,base-height*(.5+i),height*78/66,height+1,.78*k)
      }
      this.tower(v,x,base,f.tower,height,t,k,false,f.won)
      if(!still && f.won) this.fireworks(v,t,finale)
    } else {
      const age = f.time % (SECTOR/PULSES)
      if (f.legs.length && age<3.6) {
        const opacity=smooth(age/.38)*(1-smooth((age-2.7)/.9))
        const x=w*(.74-(still?0:age*.06))
        this.tower(v,x,h*.824,f.tower,Math.min(h*.092,w*.095),t,opacity,!!f.legs.at(-1)?.success,true)
        if(f.legs.at(-1)?.perfect && f.leg===1) {
          const sz=Math.min(w*.158,126*s)
          b.draw('bird'+Math.floor(t*8)%8,w*(.71+.082*age),h*(.689+.018*Math.sin(t*6)),sz,sz*144/162,opacity)
        }
      }
    }
  }

  private tower(v:Projection,x:number,base:number,n:number,height:number,t:number,a:number,fall:boolean,lit:boolean) {
    const w=height*78/66, y=base-height*n
    this.b.glow('amber',x,base,w*3,a*.5,w*.8)
    this.b.draw('lemon',x,base,w*1.48,height*.07,a)
    for (let i=0;i<n;i++) {
      const h=base-height*(.5+i)
      const lift=fall && i===n-1 ? height*(1-smooth((t%16)/.65))*1.6:0
      this.b.draw('totem',x,h-lift,w,height+1,a)
      this.b.glow('amber',x,h-lift,w*1.92,a*.26)
      if (i%2===0) this.b.draw('star-white',x+w*.46,h-lift-height/2,w*.29,w*.29,a*(.55+.45*Math.sin(t*6+i)),0,true)
    }
    if(!lit || !n) return
    const yy=y-height*.67+Math.sin(t*3)*height*.043
    this.b.glow('red',x,yy,w*2.72,a*.85)
    this.b.glow('amber',x,yy,w*1.5,a)
    this.b.draw('fire'+Math.floor(t*14)%12,x,yy,w*.81,height*1.24,a)
    this.b.draw('star-lemon',x,yy+height*.3,w*.38,w*.38,a*.88,0,true)
  }

  private fireworks(v:Projection,t:number,age:number) {
    const hues: Hue[]=['amber','blue','red','lilac','lemon']
    for(let k=0;k<5;k++) {
      const launch=age-.5-.68*k
      if (launch<0) continue
      const a=fract(launch*.25)*3
      if (a>1) continue
      const x=v.w*[.34,.83,.21,.56,.91][k], y=v.h*[.38,.22,.59,.27,.54][k]
      this.b.glow(hues[k],x,y,v.h*.35,1-a)
      for(let n=0;n<36;n++) {
        const angle=tau*n/36, dist=(1-(1-a)**3)*v.h*.116*(.7+dust[n].x*.7)
        const dx=Math.cos(angle)*dist, dy=Math.sin(angle)*dist+v.h*.089*a*a
        this.b.draw(hues[k],x+dx,y+dy,v.s*9,v.s*2.7,(1-a)*.96,angle,true)
        this.b.draw('white',x+dx*1.03,y+dy,v.s*3,v.s*3,1-a,t,true)
      }
    }
  }
}
