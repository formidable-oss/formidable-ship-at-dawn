# Two races you can fly

| Trailer | Length | Master | Score | Course |
| --- | --- | --- | ---: | --- |
| [Ship at Dawn](../press/ship-at-dawn.mp4) | 42 seconds | 1920 × 1080 | 214,525 | `R-C29NK` |
| [Nightmare](../press/nightmare.mp4) | 18 seconds | 1080 × 1920 | 264,950 | `R-X-C2GQR` |

Both use H.264 High at 30 fps, with 48 kHz stereo AAC, a synthesized score and game effects. There is no speech. A gold courier gathers AI agents over the rooftops of Bucharest, flies past a black hole and lights the Infinity Column at dawn. The vertical film shows the harder course, with twelve gates across six deliveries.

## Race the films

Open the route picker below **Start flight**. Select **Easy** or **Nightmare** under **Race the trailers**. The [Easy replay](../scripts/trailer-race.txt) comes from an automated browser run. The [Nightmare replay](../scripts/nightmare-race.txt) comes from the keyboard policy in [pilots.mjs](../scripts/pilots.mjs). Both are six-level flights with no collisions. The game recalculates both results from the altitude and Dash inputs. Enter the short course ID in the table for a solo attempt.

## Recreate the edits

Use Node 22.18 or newer, the locked project dependencies, Playwright Chromium and FFmpeg with libx264, AAC and ffprobe. Allow 6 GB of temporary space for the full renders.

```sh
npm ci
npx playwright install chromium
node scripts/trailer.mjs
node scripts/trailer.mjs --nightmare
```

The script starts a loopback Vite server and runs Phaser at four simulation ticks per video frame. It replays the whole course, keeping selected shots at normal speed. The close-ups hide the instruments. The two title cards use the game's animated menu, wordmark and [capture-only styling](../scripts/trailer-card.css).

The [offline synthesizer](../scripts/audio-render.mjs) renders the score and recorded cues to 48 kHz, 24-bit stereo. The edits follow the 120 BPM beat, with the victory fanfare aligned to the tower ignition. The render checks each frame’s dimensions and verifies simulation timing, final scores, audio levels, video format and duration before the full decode.

Add `--proof` to sample each shot twice a second and render the mix. Use `--draft` for a half-resolution review copy. Both leave the press masters untouched. The capture directories are `.qa/trailer/` and `.qa/nightmare/`.
