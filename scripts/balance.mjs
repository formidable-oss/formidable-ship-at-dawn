import { MODES, dailySeed } from '../src/game/course.ts'
import { simulate, styles } from './pilots.mjs'

const days = Number(process.argv[2] ?? 150)
if (!Number.isInteger(days) || days < 1 || days > 10000) throw new RangeError('Choose 1 to 10000 days')
const dates = Array.from({ length: days }, (_, i) => dailySeed(new Date(Date.UTC(2027, 3, 3 + i))))
const mean = values => +(values.reduce((a, b) => a + b, 0) / values.length).toFixed(2)
console.log(`${days} daily routes from ${dates[0]}. These results use simulated controls.`)
for (const mode of MODES) {
  console.log(mode)
  console.table(styles.map(style => {
    const rounds = dates.map(seed => {
      const { won, tower, score, hits, assists, legs } = simulate(seed, style, mode)
      return { won, tower, score, hits, assists, legs }
    })
    const avg = key => mean(rounds.map(r => r[key]))
    const rates = rounds[0].legs.map((_, i) => Math.round(mean(rounds.map(r => r.legs[i].success * 100))))
    return {
      style, wins: rounds.filter(g => g.won).length, tower: avg('tower'),
      score: Math.round(avg('score')), hits: avg('hits'), assists: avg('assists'),
      'success by leg (%)': rates.join(' / '),
    }
  }))
}
