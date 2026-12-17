// Re-shoot the champion tape in Phaser and cut its own score to picture.
import { strict as assert } from 'node:assert'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { decodeRace } from '../src/game/challenge.ts'

const args = process.argv.slice(2)
if (args.some(a => !['--draft','--proof','--nightmare'].includes(a)) || (args.includes('--draft') && args.includes('--proof'))) {
  throw new Error('Usage: node scripts/trailer.mjs [--nightmare] [--proof | --draft]')
}
const portrait = args.includes('--nightmare')
const film = portrait ? 'nightmare' : 'ship-at-dawn'
const proof = args.includes('--proof')
const draft = args.includes('--draft')
const root = resolve(import.meta.dirname, '..')
const dir = resolve(root, '.qa',portrait?'nightmare':'trailer', proof ? 'proof' : draft ? 'draft' : 'master')
process.env.TMPDIR = resolve(dir,'tmp')
await Promise.all([dir, process.env.TMPDIR].map(path => mkdir(path, { recursive: true })))
const encoders = execFileSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' })
assert.ok(encoders.includes('libx264 ') && encoders.includes(' aac '), 'FFmpeg needs libx264 and AAC')
if (!proof) execFileSync('ffprobe', ['-version'])
const code = (await readFile(resolve(root, portrait ? 'scripts/nightmare-race.txt' : 'scripts/trailer-race.txt'), 'utf8')).trim()
const pilot = decodeRace(code)
assert.equal(pilot?.score, portrait ? 264950 : 214525, 'The captured race must still produce the advertised score')
assert.equal(pilot.tower, 6)

const fps = 30
const width = portrait ? (draft?540:1080) : (draft?960:1920)
const height = width * (portrait ? 16/9 : 9/16)
const file = name => resolve(dir, name)
const frame = n => resolve(dir, 'frame-' + String(n).padStart(4, '0') + '.png')

// In and duration are in seconds. A null in-point is a live title scene.
function timeline(entries) {
  let offset = 0
  return entries.map(([start, duration, name]) => {
    const cut = { start, duration, offset, name }
    offset += duration
    return cut
  })
}
const shots = timeline(portrait ? [
  [67, 2, 'lens'], [null, 2, 'title'],
  [2.4, 2, 'gate'], [12.6, 2, 'swarm'], [48.4, 2, 'agents'],
  [86, 2, 'streak'], [96, 2, 'ignite'], [99.9, 2, 'score'], [null, 2, 'challenge'],
] : [
  [67, 2, 'lens'], [null, 2, 'title'],
  [2, 4, 'solo'], [11, 4, 'swarm'], [15.8, 2, 'forge'],
  [19.5, 2, 'agents'], [35, 2, 'bonus'], [43.5, 3.5, 'flash'],
  [54.6, 2.5, 'slalom'], [69, 4, 'collapse'],
  [80.5, 2, 'sunrise'], [83, 2, 'streak'], [91, 2, 'break'],
  [96, 3, 'ignite'], [99.4, 2.5, 'score'], [null, 2.5, 'challenge'],
])
const phrases = timeline(portrait ? [[0, 4], [84, 6], [94, 8]] : [[0, 4], [16, 12], [48, 8], [76, 4], [90, 14]])
const duration = shots.at(-1).offset + shots.at(-1).duration
assert.equal(duration, phrases.at(-1).offset + phrases.at(-1).duration)

async function record() {
  const server = await createServer({
    root, configFile: false, logLevel: 'error', cacheDir: resolve(process.env.TMPDIR, 'vite'),
    server: { host: '127.0.0.1', port: 0, strictPort: true, hmr: false, watch: null },
  })
  let browser
  const errors = []
  try {
    await server.listen()
    browser = await chromium.launch()
    const page = await browser.newPage(portrait
      ? {viewport:{width:540,height:960},deviceScaleFactor:width/540,isMobile:true,hasTouch:true}
      : {viewport:{width,height},deviceScaleFactor:1})
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    await page.goto(server.resolvedUrls.local[0])
    await page.waitForFunction(() => window.dawnDebug && !document.querySelector('#start').disabled)
    await page.addStyleTag({ path: resolve(root, 'scripts/trailer-card.css') })
    await page.evaluate(async ({ fps, code, portrait }) => {
      const s = window.dawnDebug.scene
      s.game.loop.sleep()
      s.music.setMuted(true)
      await Promise.all(['400 24px Pixel', '400 20px Mono', '700 24px Mono', '400 20px Geist', '600 20px Geist']
        .map(font => document.fonts.load(font)))
      await document.fonts.ready
      const { decodeRace } = await import('/src/game/challenge.ts')
      const rival = decodeRace(code)
      const list = window.log = []
      const delta = 1000 / fps
      const stage = document.querySelector('#game')
      const mark = document.querySelector('#title h1')
      const tagline = document.querySelector('#tagline')
      const tag = portrait ? '<b>Nightmare</b><br>Six legs. Twelve gates.' : tagline.innerHTML
      const intro = 'Can you beat <b>' + rival.score.toLocaleString('en-US') + '</b>?'
      let current = 0, combo = 0, boost = false, previous
      window.expose = ({ name, start, duration }, i) => {
        const part = i / (duration * fps), ease = part * part * (3 - 2 * part)
        const close = name === 'lens' || name === 'agents' || name === 'slalom'
        if (previous !== name) {
          document.body.toggleAttribute('data-closeup', close)
          document.body.dataset.shot=name
          stage.style.transform = ''
          previous = name
        }
        if (start === null) {
          const closing = name === 'challenge'
          s.clock = 0.26 + i / fps
          tagline.innerHTML = closing ? intro : tag
          mark.style.setProperty('--glint', (120 - 140 * Math.min(1, part * 1.7)) + '%')
          mark.style.transform = (portrait ? 'translateX(-50%) ' : '') + 'scale(' + (1 + 0.038 * (1 - ease)) + ')'
          stage.style.transformOrigin = '74% 54%'
          stage.style.transform = 'scale(' + (1 + 0.045 * ease) + ')'
          s.game.step(i * delta, delta)
          return
        }
        if (!s.flight) {
          s.menus.daily = false
          s.menus.seed = rival.tape.seed
          s.menus.difficulty = rival.tape.difficulty
          s.start()
          s.flight = new s.flight.constructor(rival.tape.seed, rival.tape)
          // Collect exactly the cue calls the scene makes, including dash-ready
          // announcements and echoes. Audio is rendered offline against the edit.
          s.music.cue = (name, value = 0) => list.push({ name, value, time: s.flight.time })
        }
        const target = Math.round(start * fps) + i
        if (target < current) throw new Error('Overlapping source in-points')
        while (current < target) {
          s.game.step(++current * delta, delta)
          const f = s.flight
          if (combo !== f.streak || boost !== f.boosting) {
            combo = f.streak
            boost = f.boosting
            list.push({ time: f.time, combo, boosting: boost })
          }
        }
        if (s.flight.tick !== Math.min(current * 4, 11520)) throw new Error('Replay lost frame lock')
        if (close) {
          const zoom = name === 'lens' ? 1.29 - 0.22 * ease : name === 'agents' ? 1.37 : 1.13 + 0.19 * ease
          stage.style.transformOrigin = name === 'lens' ? '39% 48%' : '10% 47%'
          stage.style.transform = 'scale(' + zoom + ')'
        }
      }
    }, { fps, code, portrait })
    const session = await page.context().newCDPSession(page)
    const ordered = [...shots].sort((a, b) => (a.start ?? -1) - (b.start ?? -1))
    let frames = 0
    for (const cut of ordered) {
      console.log(cut.name, '→', cut.offset + 's')
      const length = cut.duration * fps
      for (let i = 0; i < length; i++) {
        if (proof && i % 15 && i !== length - 1) continue
        await page.evaluate(([cut, i]) => window.expose(cut, i), [cut, i])
        const shot = await session.send('Page.captureScreenshot', {
          format: 'png', optimizeForSpeed: true,
          clip: portrait ? {x:0,y:0,width:540,height:960,scale:width/540} : {x:0,y:0,width,height,scale:1},
        })
        const png=Buffer.from(shot.data, 'base64')
        assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[width,height],'Capture dimensions')
        await writeFile(frame(cut.offset * fps + i), png)
        frames++
      }
    }
    const result = await page.evaluate(() => {
      const { flight, mode } = window.dawnDebug.scene
      return { list: window.log, mode, score: flight.score, tower: flight.tower, echoes: flight.echoes }
    })
    assert.deepEqual(errors, [])
    assert.equal(result.mode, 'result')
    assert.equal(result.score, pilot.score)
    assert.equal(result.tower, pilot.tower)
    assert.equal(result.echoes, portrait ? 184 : 149)
    assert.ok(result.list.some(e => e.name === 'break'))
    if (!proof) assert.equal(frames, duration * fps)
    console.log(`Captured ${frames} frames · ${result.score} points · ${result.echoes} echoes`)
    return result.list
  } finally {
    await browser?.close()
    await server.close()
  }
}

function editAudio(events) {
  // Retune the in-game cues to the chosen chord at the exact video edit time.
  const list = []
  function add(t, entry) {
    const phrase = phrases.findLast(p => p.offset <= t)
    list.push({ ...entry, time: phrase.start + t - phrase.offset })
  }
  for (const cut of shots) {
    if (cut.start === null) {
      add(cut.offset, { name: cut.name === 'title' ? 'drop' : 'select' })
      continue
    }
    const state = events.findLast(e => e.combo !== undefined && e.time <= cut.start)
    add(cut.offset, { combo: state?.combo ?? 0, boosting: state?.boosting ?? false })
    for (const e of events) {
      if (e.time < cut.start || e.time >= cut.start + cut.duration) continue
      // The final forge immediately yields to the victory fanfare in the game.
      if (e.time === 96 && e.name === 'forge') continue
      add(cut.offset + e.time - cut.start, e)
    }
  }
  return list.sort((a, b) => a.time - b.time)
}

const ffmpeg = (...args) => execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', ...args], { stdio: 'inherit' })

async function soundtrack(events) {
  const cueSheet = file('events.json'), score = file('score.wav')
  await writeFile(cueSheet, JSON.stringify(editAudio(events), null, 2) + '\n')
  execFileSync(process.execPath, [resolve(root, 'scripts/audio-render.mjs'), score, cueSheet], { stdio: 'inherit' })
  // Micro-fades at phrase boundaries preserve the kick transients and avoid clicks.
  const filters = phrases.map(({ start, duration }, i) => {
    const fadeIn = i > 0 ? ',afade=t=in:st=0:d=0.003' : ''
    const fadeOut = i < phrases.length - 1 ? ',afade=t=out:st=' + (duration - 0.01) + ':d=0.01' : ''
    return `[0:a]atrim=start=${start}:duration=${duration},asetpts=PTS-STARTPTS${fadeIn}${fadeOut}[a${i}]`
  })
  const inputs = phrases.map((_, i) => `[a${i}]`).join('')
  filters.push(`${inputs}concat=n=${phrases.length}:v=0:a=1,volume=0.7dB[mix]`)
  ffmpeg('-i', score, '-filter_complex', filters.join(';'), '-map', '[mix]', '-c:a', 'pcm_s24le', file('mix.wav'))
}

function encode(output) {
  console.log(`Encoding ${duration}s · ${width}×${height} · ${fps} fps`)
  ffmpeg('-framerate', String(fps), '-start_number', '0', '-i', file('frame-%04d.png'),
    '-i', file('mix.wav'), '-map', '0:v:0', '-map', '1:a:0',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,' +
      'setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=limited',
    '-c:v', 'libx264', '-preset', 'slow', '-tune', 'animation', '-threads', '6', '-crf', '15',
    '-maxrate', '13M', '-bufsize', '26M', '-g', '60', '-keyint_min', '15', '-bf', '3',
    '-profile:v', 'high', '-level:v', '4.1',
    '-c:a', 'aac', '-b:a', '224k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart',
    '-metadata', 'title=Ship at Dawn', '-metadata', 'artist=Formidable Builders', output)
}

async function verify(output) {
  const { streams, format } = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-of', 'json', '-show_streams', '-show_format', output,
  ]))
  const [v, a] = streams
  assert.deepEqual([v.codec_name, v.width, v.height, v.pix_fmt, v.avg_frame_rate, Number(v.nb_frames)],
    ['h264', width, height, 'yuv420p', fps + '/1', duration * fps])
  assert.deepEqual([v.color_space, v.color_transfer, v.color_primaries], ['bt709', 'bt709', 'bt709'])
  assert.deepEqual([a.codec_name, a.channels, a.sample_rate], ['aac', 2, '48000'])
  for (const stream of [v, a]) assert.ok(Math.abs(Number(stream.duration) - duration) < 1 / fps)
  const movie = await readFile(output)
  assert.ok(movie.indexOf('moov') > 0 && movie.indexOf('moov') < movie.indexOf('mdat'))
  // Decode the entire deliverable, including the lossy audio, before replacing the public clip.
  const { status, stderr } = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-xerror', '-i', output,
    '-af', 'ebur128=peak=true:framelog=verbose', '-f', 'null', '-'], { encoding: 'utf8' })
  assert.equal(status, 0, stderr)
  const loudness = Number(stderr.match(/I:\s+(-?[\d.]+) LUFS/)?.[1])
  const peak = Number(stderr.match(/Peak:\s+(-?[\d.]+) dBFS/)?.[1])
  assert.ok(loudness > -17 && loudness < -13 && peak < -1, stderr)
  console.log(`${(format.size / 1e6).toFixed(2)} MB · ${loudness} LUFS · ${peak} dBTP`)
  ffmpeg('-i', output, '-vf', portrait?'fps=1/2,scale=216:384,tile=3x3:padding=3:color=0x080a20':'fps=1/2,scale=384:216,tile=4x6:padding=3:color=0x080a20',
    '-frames:v', '1', '-update', '1', '-q:v', '2', file('contact.jpg'))
}

const events = await record()
await soundtrack(events)
if (proof) {
  console.log('Inspect the sampled shots and mix in', dir)
} else {
  const clip = file(film+'.mp4')
  encode(clip)
  await verify(clip)
  const destination = resolve(root, 'press',film+'.mp4')
  if (!draft) {
    await mkdir(resolve(root, 'press'), { recursive: true })
    await rename(clip, destination)
  }
  console.log('Trailer ready', draft ? clip : destination)
}
