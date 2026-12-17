import { paint, pixels } from './pixel.ts'
import { randomSequence } from '../game/course.ts'

export function token(blue: boolean, frame: number) {
  const [ink, edge, shade, main, light] = blue
    ? ['#001332','#108ae3','#164593','#39e8ff','#ebffff']
    : ['#33122f','#ff7625','#ac3a1c','#ffda1b','#fffccb']
  const d = Math.round(Math.abs(Math.cos(frame * .3927)) * 6 + 2)
  return pixels(24,24,p=>{
    p.oval(ink,12,12,d+2,11)
    p.oval(shade,12,13,d+1,9)
    p.oval(edge,12,11,d+1,9)
    p.oval(main,12,10,d,9)
    p.oval(light,12,10,d-1,8)
    p.oval(edge,12,11,Math.max(1,d-1),7)
    p.oval(main,12,12,Math.max(1,d-2),6)
    if (d>=5) {
      p.poly(shade,12,5,14,9,12+(d-3),11,14,13,12,17,10,13,12-(d-3),11,10,9)
      p.spark(light,12,10,3)
      p.rect(light,8,4,2,2)
    }
    if (frame % 8 < 3) p.spark('#ffffff',17,5,3-frame%8)
  })
}

export function hazard(wall: boolean, f: number) {
  const rng = randomSequence(99 + f)
  return pixels(48,64,p=>{
    const a = '#200c30', b = '#a80d3e', c = '#ff2441', d = '#ff8b89'
    const n = wall ? 26 : 15
    p.poly(a, 21,32-n-4,29,32-n,41,26,41,38,28,32+n,23,32+n+4,7,39,7,25)
    p.poly(b,24,32-n,39,28,37,35,24,32+n,9,38,10,29)
    p.poly(c,24,32-n,40,28,32,28,24,32-n+10,15,28,9,28)
    p.poly(c,24,32+n+1,40,36,32,36,24,32+n-10,15,36,9,36)
    p.line(d,24,32-n,37,26)
    p.line(d,24,32+n,11,38)
    p.line(a,19,25,29,35,4)
    p.line(a,19,35,29,25,4)
    p.line('#fff5d8',20,26,29,36,2)
    p.line('#fff5d8',20,36,29,26,2)
    if (wall) {
      for (const k of [0,1]) {
        const y=k?46:4
        p.line(a,8,y+7,17,y+1,3)
        p.line(a,29,y+1,38,y+7,3)
        p.line(c,8,y+7,17,y+1)
        p.line(c,29,y+1,38,y+7)
      }
    }
    for (let j=0;j<10;j++) {
      const x = rng() < .5 ? 2+rng()*8 : 35+rng()*5
      const y = 33 + (rng()-.5) * 2*n
      p.rect(j%3 ? c : d,x,y,1+rng()*7, 1 + j%2)
    }
  })
}

export function glow(color: string) {
  return paint(96,96,c=>{
    const grad=c.createRadialGradient(48,48,0,48,48,48)
    grad.addColorStop(0, color)
    grad.addColorStop(.24, color+'9c')
    grad.addColorStop(.6, color+'38')
    grad.addColorStop(1,color+'00')
    c.fillStyle=grad
    c.fillRect(0,0,96,96)
  })
}

export function star(color: string) {
  return pixels(19,19,p=>{
    p.poly(color,9,0,11,7,18,9,11,11,9,18,7,11,0,9,7,7)
    p.spark('#fffaec',9,9,3)
  })
}

export function blueprint() {
  return pixels(78,66,p=>{
    const edge='#a1f3ff', inner='#5498d1'
    p.poly('#192662bd',2,0,75,0,52,32,76,65,2,65,25,32)
    for (const x of [3,74]) {
      const joint=x<39?26:51
      p.line(edge,x,0,joint,32,2)
      p.line(edge,x,64,joint,32,2)
      p.line(inner,x,0,39,7,2)
      p.line(inner,x,64,39,57,2)
    }
    p.line(edge,3,0,74,0,2)
    p.line(edge,3,64,74,64,2)
    p.line(inner,26,32,52,32,2)
    for(let i=8;i<56;i+=8)p.rect(inner,38,i,2,4)
  })
}

export function column() {
  const rng = randomSequence(47)
  return pixels(78,66,p=>{
    const dark='#842739', warm='#df510f', bright='#ffde40', edge='#fffcaf'
    p.poly(dark,2,0,75,0,52,32,76,65,2,65,25,32)
    p.poly(warm,3,1,39,5,39,64,3,62,26,32)
    p.poly('#ffbd0c',4,1,39,4,39,32,26,32)
    p.poly('#ff8409',39,5,73,1,51,32,39,32)
    p.poly('#ff9305',26,33,39,32,39,64,5,62)
    for (let y=3;y<=61;y++) {
      const width=10+Math.abs(y-32)*.72
      for (let x=39-Math.floor(width);x<39+width;x++) {
        if ((x+y)%2===0 && rng()<.11+Math.abs(x-39)*.009) {
          p.rect((x<39)!==(y>32)?bright:'#f26215',x,y)
        }
      }
    }
    p.line(bright,3,1,39,4,2)
    p.line(bright,39,4,74,1,2)
    p.line(edge,1,0,75,0)
    p.line(bright,25,32,52,32,2)
    p.line(edge,26,32,50,32)
    p.line(bright,2,64,74,64,2)
    for (const x of [3,74]) {
      p.line(edge,x,1,x<39?26:51,32,2)
      p.line(bright,x,62,x<39?26:51,33,2)
      p.line(edge,x,62,x<39?26:51,33,1)
    }
    p.rect(bright,38,4,3,61)
    p.rect(edge,39,4,1,61)
    p.line(warm,4,61,37,63)
  })
}

export function flame(frame:number) {
  const rand = randomSequence(27)
  return pixels(52,68,p=>{
    const r = frame*Math.PI/6
    for (let i=0;i<32;i++) {
      const k=rand()*6.28, speed = 5+Math.floor(rand()*3)
      const t=(r*speed/6.28/5 + rand())%1
      p.rect(i%2?'#ff8013':'#ffce17',26+Math.sin(k+r+t*2)*(9+12*t),60-t*59,1+i%2,1+i%3)
    }
    for (let y=0;y<52;y++) {
      const t=y/52, wave=Math.sin(t*9+r)*t*10
      const w=(8+Math.sin(4*t+1)*6+Math.sin(t*15+r*2)*2)*Math.min(1,(1-t)*4)
      const x=26+wave
      p.rect('#ec2625',x-w-2,60-y,w*2+4)
      if (t<.9) p.rect('#ff7709',x-w,60-y,w*2)
      if (t<.74) p.rect('#ffdf00',x-w*.72,60-y,w*1.44)
      if (t<.58) p.rect('#ffffb1',x-w*.44,60-y,w*.89)
    }
    p.oval('#ff6d03',26,59,12,5)
    p.oval('#ffdd18',26,58,10,5)
    p.oval('#fffec9',26,57,7,5)
  })
}

export { pelican } from './pelican.ts'

/** Twin light rails and a hazard beacon mark the heavy gates on the gold line. */
export function roadblock(frame: number) {
  return pixels(56,112,p=>{
    const ink='#170d2a', steel='#44233c', shade='#920d33', mid='#e8213d'
    const lamp='#ff5041', light='#ffbaa1', white='#fff2d6'
    const pulse=frame<4
    p.rect(ink,15,4,26,104)
    p.rect(shade,17,6,22,100)
    p.rect(ink,21,5,14,102)
    p.rect(mid,24,7,8,98)
    p.rect(lamp,26,7,4,98)
    for (const flip of [false,true]) {
      const row=(y:number,h:number)=>flip?112-y-h:y
      const rect=(color:string,x:number,y:number,w:number,h:number)=>p.rect(color,x,row(y,h),w,h)
      rect(ink,8,1,40,9)
      rect(ink,5,4,46,11)
      rect(steel,8,5,40,7)
      rect(lamp,11,3,34,2)
      rect(mid,10,6,36,4)
      rect(pulse?white:light,15,5,26,3)
      rect(shade,13,12,30,3)
      for(const x of [13,38]){
        rect(ink,x,16,5,25)
        rect(lamp,x+1,17,3,22)
        rect(light,x+1,17,1,22)
      }
      for(let i=0;i<2;i++){
        const y=20+10*i
        const c=(i===Number(pulse))?white:lamp
        p.line(c,21,row(y,1),27,row(y+4,1),3)
        p.line(c,34,row(y,1),28,row(y+4,1),3)
      }
    }
    const plate=(c:string,size:number,cut:number)=>{
      const a=28-size,b=28+size,t=56-size,d=56+size
      p.poly(c,a,t+cut,a+cut,t,b-cut,t,b,t+cut,b,d-cut,b-cut,d,a+cut,d,a,d-cut)
    }
    plate(ink,25,11)
    plate(shade,22,10)
    plate(mid,21,10)
    plate(ink,17,8)
    plate(shade,15,7)
    p.rect(light,18,35,20,2)
    p.rect(lamp,17,76,22,1)
    for (const sign of [-1,1]) {
      p.line(ink,28-10*sign,48,28+10*sign,68,6)
    }
    for (const sign of [-1,1]) {
      p.line(white,28-10*sign,46,28+10*sign,66,5)
    }
    if (frame<3) p.spark(white,45,43,4-frame)
    if (frame>=4 && frame<7) p.spark(light,10,67,8-frame)
  })
}
