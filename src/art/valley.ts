import { randomSequence, clamp } from '../game/course.ts'
import { pixels, paint } from './pixel.ts'

export function rooftops(seed: number, near: boolean) {
  const rand = randomSequence(seed)
  const wall = near ? ['#100e27','#16132e','#141532','#14132a'] : ['#25234b','#282854','#232557','#2d2b5b']
  const dark = near ? '#090c21' : '#171f4a'
  const highlight = near ? '#363561' : '#585280'
  const lights = ['#fa982b','#fbc972','#e86b27','#c74c38','#fff8ac']
  return pixels(1024,180,p=>{
    p.rect(dark,0,120,1024,60)
    for (let x=0;x<1024;) {
      const w = 17 + Math.floor(rand()*45)
      const y = Math.floor(106 - Math.pow(rand(),2.6)*55)
      const c = wall[Math.floor(rand()*wall.length)]
      const left = Math.round(w*.22)
      // Tiled mansard roofs, fireplaces, lit attics and dormers.
      p.rect(c,x,y,w,180-y)
      p.rect(dark,x,y,left,180-y)
      p.poly(dark,x,y+1,x+6,y-12,x+w-5,y-12,x+w,y+1)
      p.poly(c,x+left,y-1,x+left+4,y-11,x+w-6,y-11,x+w-2,y-1)
      p.rect(highlight,x+5,y-12,w-10)
      p.line(highlight,x+w-6,y-12,x+w,y)
      p.rect(dark,x,y,w,3)
      p.rect(highlight,x+left,y+3,w-left)
      for (let i=x+left+3;i<x+w-4;i+=7) {
        if (rand()<.4){
          p.rect(highlight,i,y-8,5,5)
          p.rect(dark,i+1,y-7,4,5)
          if (rand()<.28) p.rect('#fb9234',i+2,y-6,2,3)
          p.poly(dark,i-1,y-8,i+2,y-11,i+6,y-8)
        }
        for(let j=y+8; j<165; j+=12) {
          p.rect(dark,i,j,3,6)
          if(rand()<(near?.19:.39)) {
            p.rect(lights[Math.floor(rand()*lights.length)], i,j,3,5)
            p.rect('#ac502e',i,j+3,3,1)
          }
          p.rect(dark,i-1,j+6,5)
        }
      }
      if(rand()<.74) {
        const pos=x+6+Math.floor(rand()*(w-14))
        p.rect(dark,pos,y-19,4,9)
        p.rect(highlight,pos+3,y-19,1,7)
        p.rect(dark,pos-1,y-20,6,2)
      }
      if(rand()<.19) {
        const n=x+8
        p.rect(dark,n,y-40,1,39)
        p.line(dark,n-5,y-20,n+4,y-20)
        p.line(dark,n-5,y-24,n+4,y-24)
        p.line(dark,n-2,y-29,n+2,y-29)
        p.rect('#f65b49',n,y-41)
      }
      x+=w
    }
    const shade=p.c.createLinearGradient(0,40,0,169)
    shade.addColorStop(0,'#080a2000')
    shade.addColorStop(1,'#080a20')
    p.c.fillStyle=shade
    p.c.fillRect(0,0,1024,180)
  })
}

export function peaks(seed: number, near:boolean) {
  const rand=randomSequence(seed)
  return pixels(1024,180,p=>{
    for (let layer=0;layer<3;layer++) {
      const c=(near?['#121839','#131633','#0a1026']:['#122e56','#182a57','#141d40'])[layer]
      const splines = [rand()*10, rand()*12, rand()*7]
      for(let x=0;x<1024;x++) {
        const u=x*Math.PI/512
        const base= 67+layer*31 + Math.sin(u*3+splines[0])*26 + Math.sin(u*7+splines[1])*10 + Math.sin(u*13+splines[2])*4
        p.rect(c,x,base,1,180-base)
        if(rand()<.39) {
          const h=7+rand()*(8+9*layer)
          p.rect(c,x,base-h,1,h+3)
          for(let k=0;k<4;k++) {
            const w=h*.05*(k+1)
            p.poly(c,x-w,base-h*(.52-.21*k),x,base-h*(1-.18*k),x+w,base-h*(.52-.21*k))
          }
        }
      }
    }
  })
}

/** Stippled accretion disc with a lensed second image above the umbra. */
export function eclipse() {
  const rng=randomSequence(90823)
  return paint(520,312,c=>{
    const radial=(r:number, stops:[number,string][])=>{
      const g=c.createRadialGradient(0,0,0,0,0,r)
      stops.forEach(([at,col])=>g.addColorStop(at,col))
      c.fillStyle=g
      c.fillRect(-r,-r,r*2,r*2)
    }
    c.translate(260,157)
    radial(152,[[0,'#04021d'],[.47,'#17052a'],[.49,'#ffb877'],[.53,'#ff5248cc'],[.64,'#df075549'],[1,'#af006900']])
    c.scale(1,.17)
    radial(259,[[0,'#ef4e2a'],[.52,'#ffac4acf'],[.77,'#ff253e59'],[1,'#ff6e2500']])
    c.scale(1,1/.17)
    const ash=['#ff134f','#d90167','#ff6f24','#ffb54e','#ffdb71','#fff9de']
    function ring(top:boolean) {
      for(let i=0;i<33000;i++){
        const angle=rng()*Math.PI+(top?Math.PI:0)
        const r=Math.pow(rng(),2.3)
        const R=82+169*r
        const x= Math.cos(angle)*R
        let y= Math.sin(angle)*R*(.13+rng()*.06)
        if(top) y-= Math.pow(clamp(1-(x/131)**2,0,1),2)*(67+20*r)
        else y+= Math.pow(clamp(1-(x/119)**2,0,1),2)*(5+r*9)
        const b=clamp(Math.round(5-5*r-2*rng()+1.3*Math.sin(R*1.41)),0,5)
        c.fillStyle=ash[b]
        c.globalAlpha=clamp((1-r)*(.5+rng()),0,1)
        c.fillRect(Math.floor(x),Math.floor(y),1+Math.floor(rng()*4),1)
      }
      c.globalAlpha=1
    }
    ring(true)
    c.beginPath(); c.arc(0,0,74,0,Math.PI*2); c.fillStyle='#040419'; c.fill()
    c.strokeStyle='#ffcb73'; c.lineWidth=2; c.stroke()
    ring(false)
    for(let i=0;i<1200;i++){
      const a=rng()*Math.PI*2, r=75+rng()**4*74
      c.globalAlpha=.7*(1-(r-75)/74)
      c.fillStyle=ash[Math.floor(rng()*ash.length)]
      c.fillRect(Math.round(Math.cos(a)*r), Math.round(Math.sin(a)*r),1,1)
    }
  })
}

export function portal(high: boolean) {
  return paint(124,230,c=>{
    const hue=high?'#6cfff5':'#e6acff'
    for(const i of [3,2,1,0]) {
      c.lineWidth=i===0?2:1+i*3
      c.strokeStyle=i===0?'#ffffee':hue
      c.globalAlpha=i===0?.97:i===1?.93:.14
      c.setLineDash(i===0?[23,5]:[])
      c.beginPath(); c.ellipse(62,115,41,98,.135,0,Math.PI*2); c.stroke()
    }
    const g=c.createRadialGradient(62,115,9,62,115,100)
    g.addColorStop(0,hue+'33'); g.addColorStop(1,hue+'00')
    c.fillStyle=g; c.fill()
  })
}
