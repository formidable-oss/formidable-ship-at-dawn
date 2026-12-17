// node scripts/audio-render.mjs flight.wav [events.json]
// JSON is an array of { time, name, value? } cues and optional { time, combo,
// boosting } mix changes. "time" is seconds from the start of the 96s flight.
import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { cues } from '../src/audio/score.ts'

const [out, path] = process.argv.slice(2)
if (!out?.toLowerCase().endsWith('.wav')) throw new Error('Usage: node scripts/audio-render.mjs flight.wav [events.json]')
const events = path ? JSON.parse(await readFile(path, 'utf8')) : []
if (!Array.isArray(events) || events.some(e => !Number.isFinite(e?.time) || e.time < 0 || e.time >= 104)) {
  throw new Error('Expected an array of events with time in seconds from 0 to less than 104')
}
for (const event of events) {
  if (event.name !== undefined && !cues.includes(event.name)) throw new Error('Unknown cue ' + event.name)
  if (event.value !== undefined && !Number.isFinite(event.value)) throw new Error('Expected a numeric cue value')
}
if (!events.some(e => e.name === 'launch')) events.push({ time: 0, name: 'launch' })
if (!events.some(e => e.name === 'win')) events.push({ time: 96, name: 'win' })
events.sort((a, b) => a.time - b.time)

const js = await build({
  stdin: {
    contents: 'export * from "../src/audio/score.ts"; export * from "../src/audio/studio.ts"',
    resolveDir: import.meta.dirname,
  },
  bundle: true, write: false, format: 'iife', globalName: 'music',
})
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.addScriptTag({ content: js.outputFiles[0].text })
  const stats = await page.evaluate(async list => {
    const { Studio, score, effect, retrigger, STEP } = window.music
    const hz = 48000, frames = 104 * hz
    const ctx = new OfflineAudioContext(2, frames, hz)
    const studio = new Studio(ctx)
    studio.fade(true)
    let control = 0, cue = 0, combo = 0, boosting = false
    const last = new Map()
    // Queue one phrase at a time. Thousands of future sources attached to
    // the same offline graph force the browser to process silent channels.
    let render
    for (let tick = 0; tick < 104 / STEP; tick++) {
      const t = tick * STEP
      if (t > 0 && t % 4 === 0) {
        const boundary = ctx.suspend(t)
        if (!render) render = ctx.startRendering()
        else await ctx.resume()
        await boundary
      }
      while (control < list.length && list[control].time <= t) {
        const e = list[control++]
        combo = e.combo ?? (e.name === 'token' ? e.value : undefined) ?? combo
        boosting = e.boosting ?? boosting
      }
      while (cue < list.length && list[cue].time < t + STEP) {
        const e = list[cue++]
        if (!e.name || e.time - (last.get(e.name) ?? -1) < retrigger(e.name)) continue
        last.set(e.name, e.time)
        effect(studio, e.name, e.time, e.time < 96 ? 'play' : 'won', e.time < 96 ? e.time : 0, e.value ?? 0)
      }
      score(studio, t < 96 ? 'play' : 'won', t < 96 ? tick : tick - 96 / STEP, t, combo, boosting)
    }
    await ctx.resume()
    const audio = await render
    const channels = [audio.getChannelData(0), audio.getChannelData(1)]
    const bytes = 6 * frames
    const wav = new DataView(new ArrayBuffer(44 + bytes))
    const tag = (offset, text) => [...text].forEach((letter, n) => wav.setUint8(offset + n, letter.charCodeAt(0)))
    tag(0, 'RIFF')
    wav.setUint32(4, bytes + 36, true)
    tag(8, 'WAVEfmt ')
    wav.setUint32(16, 16, true)
    wav.setUint16(20, 1, true)
    wav.setUint16(22, 2, true)
    wav.setUint32(24, hz, true)
    wav.setUint32(28, hz * 6, true)
    wav.setUint16(32, 6, true)
    wav.setUint16(34, 24, true)
    tag(36, 'data')
    wav.setUint32(40, bytes, true)
    let peak = 0, sum = 0, offset = 44
    for (let frame = 0; frame < frames; frame++) {
      const fade = Math.min(1, (frames - frame - 1) / hz)
      for (const data of channels) {
        const value = data[frame] * fade
        peak = Math.max(peak, Math.abs(value))
        sum += value * value
        const pcm = Math.round(Math.max(-1, Math.min(1, value)) * 0x7fffff)
        wav.setUint8(offset++, pcm)
        wav.setUint8(offset++, pcm >> 8)
        wav.setUint8(offset++, pcm >> 16)
      }
    }
    if (!Number.isFinite(peak) || peak === 0) throw new Error('Invalid audio render')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }))
    link.download = 'flight.wav'
    link.innerText = 'Save WAV'
    document.body.append(link)
    return { peakDb: 20 * Math.log10(peak), rmsDb: 10 * Math.log10(sum / (frames * 2)) }
  }, events)
  const download = page.waitForEvent('download')
  await page.locator('a').click()
  await (await download).saveAs(out)
  console.log(`${out} · 104s · 48 kHz stereo PCM24 · ${stats.peakDb.toFixed(2)} dBFS peak · ${stats.rmsDb.toFixed(2)} dBFS RMS`)
} finally {
  await browser.close()
}
