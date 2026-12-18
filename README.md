# theplots.fun

The grounds. A memorial for every coin that died.

One hand-written page and a small Node server. The page itself has no framework.
Since the Ask section (below) the repo has one build step: `npm run build` bundles
the Ask island into `public/assets/`, and the server needs `npm install` for two
packages (`@openuidev/lang-core`, `zod`). Node 20.19+ or 22.12+ (Vite 8's minimum).

```
theplots/
├── public/
│   ├── index.html      the whole site
│   ├── assets/         the built Ask island (npm run build; not in git)
│   ├── og.png          link preview / X card
│   ├── icon.png        favicon
│   └── graves/         headstone PNG + SVG for posting
├── data/graves.json    the curated stones, word for word as the page carves them
├── ask/                the Ask: query tools, OpenUI spec, validator, live model
├── web/                the React island that renders the Ask with OpenUI
├── test/               node:test unit and server tests
├── server.js           static server plus POST /ask
├── rate-limit.js       the per-client limit for POST /ask
├── package.json
└── railway.json
```

---

## Ask the grounds (OpenUI)

"How did this coin die?" A visitor asks a question and gets a screen built for it, not a chat reply.

**What OpenUI does here**

- `ask/spec.mjs` defines seven components with `@openuidev/lang-core` and `zod/v4`:
  `Grounds` (the root), `Tombstone`, `Obituary`, `PlotsIndex`, `CollapseChart`, `LastPost` and
  `Notice`, plus one action, `ShowStone`, that only scrolls to a stone already on the page.
- The server builds its system prompt from that library (`library.prompt()`), and the
  browser renders the program with `<Renderer>` from `@openuidev/react-lang`.
- Different questions give different screens:
  - "How did LUNA die?" gives a tombstone and an obituary.
  - "Show me the graves from 2022" gives an index of three stones.
  - "What was FTT's last post?" gives `LastPost`: the last words carved on FTT's stone, word
    for word, with a link to its plot. It says plainly that no post from the project is on file.
  - "Chart the graves from 2022" gives `CollapseChart` (how long each stone stood, from its
    carved years) and the index. The chart's years and lifespans come from `lifespanChart`
    in `ask/graves.mjs`; the grounds hold no prices, so nothing else is charted.
  - "Bury $FOO" gives a notice that it is not buried yet.
- Code decides what a question may show (`ask/program.mjs`, `planAnswer`). In live mode the
  model only chooses blocks, their order, and one of the heading keys the question offers.
  It never writes text: every heading and notice is a host phrase.
  Components carry grave ids, and the page draws every name, date, epitaph and number from
  `data/graves.json`. The lifespan ("Lived about 3 years") is worked out in code.
- "Any news on LUNA?" or a last post with no stone named gives a notice that no such record is kept.

**Run it**

```
npm install
npm run build        # bundles the Ask island into public/assets/
npm start            # http://localhost:3000, replay mode, no key needed
```

Replay is the default: code builds each screen and the badge says so. For live mode, set
`GENERATION_MODE=live`, `THESYS_API_KEY` and `MODEL_NAME` (optionally `MODEL_BASE_URL`,
default `https://api.thesys.dev/v1`, https only). Live mode is paid inference; replay is free.

Checks: `npm run typecheck`, `npm test` (unit, server and smoke), `npm run test:e2e`
(Playwright, replay mode).

**Guardrails**

- Every model program is parsed with `createParser` and checked by `validateProgram`.
  Only known components, only the grave ids the question allows, only `ShowStone` on its own
  grave, every grave in an index or chart in order, last words for every grave a last-post
  question names, the required notice, and at most 12,000 characters, 40 nodes and depth 6.
  No state, queries or mutations, and no repeated statement names (the browser plays every
  line, so a replaced statement could otherwise flash on screen).
- The "View OpenUI Lang" source shows only host words: statement names must be `root`, a
  single letter, or `block`, `stone`, `obit`, `index`, `notice`, `chart`, `last` (plus a
  number), one statement per line, and comments are refused. Every string must be a grave id,
  title key or notice kind that the question offers.
- The model writes no free text. The `Grounds` title is an enum of host phrase keys, and the
  validator accepts only the keys this question offered. So no person, living project, figure
  or forecast can reach the page through generated text.
- Questions that name a person or a living project, or ask about prices, predictions or
  trading, get a fixed notice. The check folds Unicode (NFKC), strips zero-width characters
  and folds Cyrillic and Greek lookalike letters first.
- Anything refused, or a provider error, falls back to the code-built screen, labelled
  "Replay" with the reason.
- The question reaches the model only inside `<untrusted>` tags. Generated UI cannot move
  money, post, sign or write anything.
- `POST /ask` caps the body at 2 KB and the question at 500 characters and rate-limits each
  client to 20 questions a minute. Live mode allows at most 4 calls at once and 60 a minute
  in total; past that, answers come from replay. On Railway set `TRUST_PROXY=1` so the
  limit keys on the address the edge appends to `X-Forwarded-For`. Without it the header is
  ignored, so a client cannot choose its own bucket.

**Limits (honest)**

- The Ask knows only the ten curated stones: names, dates and epitaphs. `CollapseChart` charts
  lifespans from the carved years, not prices: there is no price history on file. `LastPost`
  quotes the stone's epitaph, not a real post: no post from any project is on file.
- The SATOSHI stone names a person, so the Ask leaves it out (nine stones are askable).
- Person and living-project checks are deny lists. They catch the names this site is likely
  to meet, not every name.
- Questions are matched with keywords, in English.
- The server sends the finished program, and the browser plays it in statement by statement.
  Tokens are not streamed from the model.
- Live mode has only been tested against a fake provider, never against the real Thesys API.
- Railway now needs `npm install` and `npm run build`. Nixpacks runs both when it sees the
  `build` script.

---

## Deploy on Railway

1. Push this folder to a new GitHub repo.
2. Railway → New Project → Deploy from GitHub repo → pick it.
3. Set `TRUST_PROXY=1` so the Ask's rate limit keys on the address Railway's edge appends
   to `X-Forwarded-For`. Railway sets `PORT`; the server reads it. Live mode is optional
   and paid (see above); replay needs no other variables.
4. Settings → Networking → Generate Domain to confirm it's live.
5. Custom Domain → add `theplots.fun` and `www.theplots.fun`.
6. In Hostinger DNS, add the CNAME Railway gives you. Propagation is usually
   minutes. SSL is issued automatically once DNS resolves.

Root directory stays `/`. Build command: `npm run build` (Nixpacks runs it from the `build`
script after `npm ci`). Start command: `npm start`.

---

## Adding a grave

One line in the `GRAVES` array near the bottom of `public/index.html`:

```js
["TICKER", "2021 — 2024", "One line of epitaph."],
```

Add the same stone, in the same position, to `data/graves.json` so the Ask knows it. That
file holds objects, not arrays, and each `id` is the ticker's slug (the page's plot anchor):

```json
{ "id": "ticker", "ticker": "TICKER", "dates": "2021 — 2024", "epitaph": "One line of epitaph." }
```

A test fails if the two differ. The unit tests count stones from the data, but the e2e
tests (`web/e2e/ask.spec.ts`) check fixed facts such as "10 plots occupied", "Plot 5 of 10",
"plot 7" and the 2022 graves. Update those if the new stone changes them. The headstone is
drawn from the row, so the site needs no image. For posting on X, cut a matching PNG by
editing the text in `public/graves/grave-template.svg`.

Epitaph rules: dry, factual, short. Never carve a living project. Never name a
person.

---

## After launch

In `public/index.html`, replace the placeholder in the contract section:

```html
<code id="ca">not yet buried — launching soon</code>
```

with the mint address. That's the only edit the launch requires.

---

## Notes

- Fonts load from Google Fonts. Cinzel is the carved face and does the heavy
  lifting — if it fails to load the page falls back to Georgia and still reads.
- Motion is one fade-up per stone on scroll, and it's disabled under
  `prefers-reduced-motion`.
- The "Request a headstone" button opens an X post intent. No backend, nothing
  stored, nothing to maintain.
