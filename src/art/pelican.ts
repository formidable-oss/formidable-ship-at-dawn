import { pixels, type Ink } from './pixel.ts'

const ink = '#170f31', navy = '#382350', lilac = '#8886be', mist = '#c2caef'
const pearl = '#fff1d2', sun = '#fffce8', ochre = '#b84022', orange = '#ff841f', gold = '#ffcb1e'
const tau = 2 * Math.PI

function wheel(p: Ink, x: number, phase: number) {
  // Two spoke pitches per loop keep the alternating spokes continuous.
  p.oval(ink,x,110,30)
  p.oval(lilac,x,110,27)
  p.oval(mist,x,110,26)
  p.oval(sun,x,109,26)
  p.oval(navy,x,110,23)
  for (let j=-22;j<=22;j++) {
    const dx = Math.round(Math.sqrt(22*22-j*j))
    p.c.clearRect(x-dx,110+j,2*dx+1,1)
  }
  for (let i=0;i<8;i++) {
    const a = phase/4+i*tau/8
    p.line(i%2?lilac:'#636097',x,110,x+23*Math.cos(a),110+23*Math.sin(a))
  }
  p.line(pearl,x+1,83,x+7,83)
  p.line(mist,x-19,129,x-13,133)
  p.line(mist,x+15,131,x+20,126)
}

function bike(p: Ink) {
  const tubes = [
    [34,110,73,110],[34,110,61,75],[61,75,103,71],
    [73,110,58,66],[73,110,104,75],[121,110,100,64],
  ]
  for (const [color,w] of [[ink,8],[ochre,5],[gold,4],[sun,1]] as const) {
    const shift = Math.ceil(w/2)
    for (const [x,y,a,b] of tubes) p.line(color,x-shift,y-shift,a-shift,b-shift,w)
  }
  // Chain, sprocket and curved racing bars.
  p.line(navy,34,106,73,102,2)
  p.line(mist,34,116,73,119)
  p.oval(ink,74,110,10)
  p.oval(lilac,74,110,8)
  p.oval(navy,74,110,6)
  p.line(ink,47,66,67,66,6)
  p.line('#d75938',47,66,65,66,2)
  p.poly(ink,96,66,98,57,111,55,120,59,122,67,118,73,108,74,108,68,115,66,113,62,102,64)
  p.line(mist,101,59,114,58,2)
  p.line(pearl,116,60,118,64,2)
  p.line('#ff5430',109,70,116,69,2)
  for (const x of [34,121]) {
    p.oval(ink,x,110,5)
    p.oval(gold,x,110,3)
    p.rect(pearl,x-2,108,3,2)
  }
  p.rect(ink,94,69,11,4)
  p.rect('#42faff',96,70,6,2)
}

function leg(p: Ink, phase: number, near: boolean) {
  const pedalX = 74+12*Math.cos(phase), pedalY = 110+12*Math.sin(phase)
  const x = pedalX-7, y = pedalY-6
  // The hock folds backwards as the foot rises. Two fixed-length bones
  // join the hip to the heel, which always sits on the same rotating crank.
  const dx = x-60, dy = y-58
  const bend = Math.sqrt(31*31/(dx*dx+dy*dy)-.25)
  const jointX = 60+dx/2-dy*bend, jointY = 58+dy/2+dx*bend
  for (const [color,w] of [[ink,9],[near?'#ef5d29':ochre,5]] as const) {
    const o = Math.floor(w/2)
    p.line(color,60-o,58-o,jointX-o,jointY-o,w)
    p.line(color,jointX-o,jointY-o,x-o,y-o,w)
  }
  if (near) {
    p.line('#ffb049',jointX-1,jointY-1,x,y-1,2)
    p.line('#ffb049',jointX,jointY-1,60,58,2)
    p.oval(orange,jointX,jointY,3)
    p.oval(gold,jointX,jointY,1)
    p.line(ink,72,108,pedalX-2,pedalY-2,5)
    p.line(mist,74,110,pedalX,pedalY,2)
  } else {
    p.line('#f07632',jointX,jointY,60,58,2)
  }
  p.rect(ink,pedalX-8,pedalY-1,17,5)
  p.rect(lilac,pedalX-7,pedalY+1,15)
  p.poly(ink,x-4,y-4,x+2,y-6,x+12,y-4,x+10,y-2,x+19,y+1,x+20,y+6,x-3,y+6)
  p.poly(near?orange:ochre,x-2,y-2,x+2,y-4,x+9,y-3,x+6,y-1,x+16,y+2,x+17,y+4,x-2,y+4)
  p.line(near?gold:orange,x+1,y-2,x+13,y+2,2)
  p.line(ochre,x+9,y+3,x+13,y+4)
}

function scarf(p: Ink, t: number) {
  for (let x=17;x<63;x++) {
    const y = 29+Math.sin(x*.15+t+1.6)*4+x*.15
    p.rect(ink,x,y,1,7)
    p.rect('#b51e39',x,y+2,1,4)
    p.rect('#f64536',x,y+2,1,2)
  }
  for (let x=3;x<80;x++) {
    const u = (80-x)/77
    const y = 43-u*21+Math.sin(x*.13+t)*6*u
    const size = 10+Math.cos(x*.17+t)*2-(x<12?4:0)
    p.rect(ink,x,y-2,1,size+4)
    p.rect('#961d46',x,y,1,size)
    p.rect('#ff3033',x,y,1,size-3)
    p.rect('#ff9050',x,y,1,2)
  }
}

function bird(p: Ink, t: number) {
  const bob = Math.round(Math.sin(2*t))
  // Tail primaries and the downy body above the saddle.
  p.poly(ink,9,40,47,37,77,43,91,53,82,66,64,71,41,67,22,57,26,56,15,51,21,51)
  p.poly(navy,15,43,48,42,45,63,29,57,37,57,22,51,29,51)
  p.oval(ink,58,52+bob,31,18)
  p.oval(lilac,58,52+bob,28,16)
  p.oval(mist,60,50+bob,27,15)
  p.oval(pearl,60,47+bob,25,11)
  p.poly(sun,25,43,51,35,69,36,55,45,33,48)
  p.poly(lilac,27,49,53,44,40,53,57,49,43,57,38,57,40,54,30,54,35,51)
  scarf(p,t)
  p.c.save()
  p.c.translate(0,bob)
  // A swept crest, folded S-neck, and a warm rim of light on the brow.
  p.poly(ink,57,50,73,38,75,29,72,19,66,12,74,13,70,4,87,9,104,25,90,35,91,49,85,58)
  p.oval(ink,92,21,19,17)
  p.oval(pearl,92,21,16,15)
  p.poly(mist,60,50,76,36,77,22,93,26,87,52,80,56)
  p.poly(pearl,74,40,78,33,78,28,84,31,96,31,88,36,89,47,84,52)
  p.poly(sun,77,40,84,30,93,32,87,37,89,47,84,52)
  p.poly(pearl,72,16,82,17,75,8,90,12,79,22)
  p.poly(sun,78,17,85,8,97,6,103,10,89,11)
  p.oval('#ffb53d',93,20,9,9)
  p.oval(ink,93,20,7)
  p.oval('#414580',93,22,5,4)
  p.oval(ink,94,19,5)
  p.rect(sun,90,15,4,4)
  p.rect(sun,89,16,6,2)
  p.rect('#72faff',95,22,2,2)
  p.line(ink,86,11,91,9,2)
  // Hanging pouch, hooked tip and the seam of the smile.
  p.poly(ink,96,26,108,17,156,22,160,25,159,34,153,31,137,44,125,47,110,44,102,37)
  p.poly(ochre,102,27,154,26,138,41,129,44,116,43,109,39)
  p.poly(orange,103,27,151,27,136,39,120,41,110,37)
  p.poly('#ffac33',112,32,144,31,134,37,120,39)
  p.line('#ffe176',116,36,123,37)
  p.poly(navy,97,26,106,18,156,23,158,29,146,28,112,32,104,30)
  p.poly(gold,101,25,108,20,155,24,158,29,153,26,110,29)
  p.line(sun,108,21,150,24,2)
  p.rect(ochre,111,24,5,2)
  p.oval('#ffae60',84,27,4,2)
  p.rect('#ff6462',82,27,5)
  p.poly(ink,66,38,75,35,90,43,88,52,70,48)
  p.poly('#fa3026',69,39,75,37,88,44,86,49,71,46)
  p.line('#ffa157',74,38,86,44,2)
  p.c.restore()
  // The near wing wraps forward onto the handlebars.
  p.poly(ink,48,49,58,42+bob,68,43+bob,84,53,103,54,111,59,106,65,100,64,101,67,95,68,92,66,89,68,76,65,58,59)
  p.poly(lilac,52,49,68,46,89,59,102,56,107,60,104,62,96,61,98,65,91,63,87,66,62,56)
  p.poly(pearl,51,49,60,43+bob,68,45+bob,84,55,102,56,106,60,95,59,94,62,87,60,84,62,64,56)
  p.line(sun,61,45+bob,82,55,2)
  p.poly(mist,57,52,65,52,75,58,68,57)
  p.poly(mist,68,52,74,53,81,58,76,57)
  p.line('#f9c394',95,56,101,56,2)
  p.oval('#ae1847',69,44,5,4)
  p.oval('#ff4534',69,43,4,3)
  p.line('#ffa157',66,42,70,41)
}

/** The one-second reward loop for a clean opening delivery. */
export function pelican(frame: number) {
  const phase = (frame % 8) * tau / 8
  return pixels(162,144, p => {
    wheel(p,34,phase)
    wheel(p,121,phase)
    // The frame sits between the two opposed pedals.
    leg(p,phase+Math.PI,false)
    bike(p)
    leg(p,phase,true)
    bird(p,phase)
  })
}
