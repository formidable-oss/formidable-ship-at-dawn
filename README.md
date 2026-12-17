# Ship at Dawn

[Play Ship at Dawn](https://formidable-oss.github.io/formidable-arcade/ship-at-dawn/) · [Download the offline edition](https://github.com/formidable-oss/formidable-ship-at-dawn/releases/latest) · [Both games](https://formidable-oss.github.io/formidable-arcade/)

A midnight courier, a swarm of little agents and one last chance to ship before sunrise. An original **96-second 2D arcade flight** for [Formidable Builders](https://formidable.builders/), built in Phaser 4.3 and TypeScript.

![The AI courier flies toward a red roadblock and a blue detour over Bucharest](press/roadblock.png)

[Watch the trailer](press/ship-at-dawn.mp4) · [Try Nightmare](press/nightmare.mp4) · [Game design](docs/DESIGN.md) · [Art](docs/ART.md) · [Trailer notes](docs/TRAILER.md) · [Media kit](press/LAUNCH.md)

## Take off

Open `release/ship-at-dawn.html` in a desktop browser or serve `dist/` on a static host. The game works offline without an account, model provider, API key or analytics. To build it from source, see **Build** below.

On the title screen, use the button beside **Start flight** to choose your difficulty. Normal is the default. The game remembers your choice when browser storage is available.

| Difficulty | Levels to build | What to expect |
| --- | --- | --- |
| Easy | 4 of 6 | The original night, with forgiving pickups and generous agent rescues |
| Normal | 4 of 6 | Faster turns, tighter pickup windows and higher quotas |
| Hard | 5 of 6 | One red roadblock on the gold lane every leg |
| Nightmare | 6 of 6 | Two roadblocks per leg. Every delivery counts. |

Each leg lasts 16 seconds. Meet its token quota to add a level to the Infinity Column. Blue tokens fill one cargo slot and score twice as many points as gold. Ordinary glitches can take four tokens. A roadblock can take eight. When the white brackets appear, **dash through the gate** or follow the connected blue arc. You can finish a failed run for points or retry immediately when the tower is out of reach.

| Action | Keyboard | Pointer or touch |
| --- | --- | --- |
| Steer | ↑ and ↓ or W and S | Drag anywhere on the flight field |
| Dash | Space or Shift | Dash button, second finger or right mouse button |
| Install a model | Steer above or below center | Fly through the high or low portal |
| Pause | Esc or P | Pause button |
| Retry a lost run | R | Circular arrow beside the sound button |
| Mute | M | Speaker button |
| Fullscreen | F | Fullscreen button where supported |

The pause menu also has reduced motion and flashes. The game follows the system motion preference on first launch. Sound starts after a gesture.

## Race a friend

Choose the route below **Start flight**. Today’s course is the same worldwide for each difficulty until midnight UTC. Shuffle for a new course, race a saved best or pick a rival from **Race the trailers**. The Easy ghost scored **214,525**. The Nightmare ghost scored **264,950**. Both completed all six legs without a hit.

Choose **Race a friend** at the finish to copy a code or, on a public web host, a URL. **Share…** opens the device share sheet where supported. Paste a code or link into **Pick a route**. A short ID on a PNG scorecard, such as `R-X-C2GQR`, loads the course and difficulty alone. A full race includes the rival flight and its live score splits.

The game tracks personal bests per route and difficulty. A rival sets the difficulty for that race. Changing it releases the ghost and keeps the seed. Original 2D race codes (`r1.`) still play on Easy, while new difficulties use `r3.`. The separate 3D edition keeps its own replay format.

Saves stay in browser storage when available. Moving an offline file or changing browsers can separate saves. Race codes contain the course, altitude samples and dash times. A recipient can replay the flight. Scores are computed locally and there is no ranked server.

## Build

Use Node 22.18+ and npm. The release step also needs `zip` and Playwright Chromium with its host libraries.

```sh
npm ci
npx playwright install chromium
npm run release
```

- `npm run dev` runs the local game on port 5317. `npm run preview` serves a production build on 6317.
- `npm test` covers course generation, steering, score rules, replays, saves and audio. `npm run check` checks TypeScript.
- `npm run release` tests, builds, creates both playable packages and verifies the offline file and nested web build. It also checks precise Dash timing, restarts and ghost selection on keyboard and touch.
- `npm run kit` adds editable source and press ZIPs plus SHA-256 checksums. Run it after `npm run release` with `unzip` and `ffprobe` installed.
- `node scripts/balance.mjs 366` runs the [calibration](docs/DESIGN.md) for all four modes. With the dev server running, `node scripts/flight-pass.mjs` steers a browser and verifies the exported race.
- `node scripts/press.mjs` recreates the stills, character sheet and social image. Run it before building if artwork changes. The [capture notes](docs/TRAILER.md) cover both films.

Extract `release/ship-at-dawn-web.zip` into one directory and preserve its paths. Set `PUBLIC_GAME_URL` to the final HTTPS directory during the build for absolute social previews. The default uses relative assets for root or subdirectory hosting. Share the offline HTML directly when a host is unavailable.

The bundled Phaser, EventEmitter3 and Matter license texts are in [public/brand](public/brand/). The bundled Geist fonts include their [OFL notice](public/fonts/OFL.txt). The game contains original characters, generated backdrops and original synthesized music. The names and posts in the in-game feed are fictional.
