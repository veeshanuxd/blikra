# Blikra

Blikra is a critique companion for people learning to see. You bring a photograph. Blikra talks about what is actually in the frame: what is already working, why, and the one change to try on the next shot. Experience changes the tone, not the score.

The screens and layout come from an earlier app. The critique itself is made on the server, checked against a versioned rubric, and kept on this device.

## Local app

```bash
npm install
npm run dev
```

The interface is at [http://127.0.0.1:43123](http://127.0.0.1:43123). That command does not serve `/api/critique`.

To run the interface and the critique function together, the way Cloudflare Pages will:

```bash
cp .dev.vars.example .dev.vars
# put your Gemini key in .dev.vars as GEMINI_API_KEY=...
npm run build
npm run pages:dev
```

`npm run pages:dev` is `wrangler pages dev dist`. Wrangler reads `GEMINI_API_KEY` from `.dev.vars`. Do not commit `.dev.vars`.

An optional key can also be saved in the app under Settings → Advanced. The main path does not ask for one. If neither key is set, the critique stops with an error. It does not invent a score.

## Deploy to Cloudflare Pages

1. Create a Pages project.
2. Build command: `npm run build`
3. Output directory: `dist`
4. In the project settings, add the secret `GEMINI_API_KEY`. Optional: `GEMINI_MODEL` (defaults to `gemini-3.6-flash`).
5. Pages will pick up `functions/api/critique.ts` as `POST /api/critique`.

Or from this machine, after `npx wrangler login`:

```bash
npm run deploy
```

## Calibration

The founder’s photographs live in `calibration/photos/`. `calibration/expected.json` lists each one with his intent for the set. `founder_score` and `notes` are empty until he fills them in.

The harness calls `runCritique` from `src/critique/engine.ts`, the same module the Pages Function uses. It does not score anything unless `GEMINI_API_KEY` is set.

The default model is `gemini-3.6-flash`. Override it with `GEMINI_MODEL` in the environment or in `.dev.vars` when you use Wrangler. The critique response and the calibration report both name the model that actually ran.

```bash
GEMINI_API_KEY=... npm run calibrate
GEMINI_API_KEY=... GEMINI_MODEL=gemini-3.6-flash npm run calibrate -- --runs 3 --level beginner
```

Repeat each photo to see whether the scores stay put, and override tone or intent for that run:

```bash
GEMINI_API_KEY=... npm run calibrate -- --runs 3 --level beginner
GEMINI_API_KEY=... npm run calibrate -- --intent "the light caught my eye" --photo 04-vizsla-in-grass.jpg
```

`--level` is `beginner`, `intermediate`, or `advanced`. The default is `advanced`. It changes how the note is written, not the score bands.

The command writes:

- `calibration/results/latest.json`
- `calibration/results/latest.md`
- a timestamped copy in `calibration/results/runs/`

The markdown summary has the scores, the spread across repeats, the opening, the top fix, and the reshoot steps. Those files are generated and are not committed.

Check that the photographs and their camera data load, without calling the model:

```bash
npm run calibrate -- --dry-run
```

Camera coordinates are not sent, even if a file still has them.

## Tests

```bash
npm test
npm run typecheck
```

`npm test` checks the rubric parser, the day streak, and the EXIF read of the calibration photographs. It does not call Gemini.
