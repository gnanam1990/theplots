# theplots.fun

The grounds. A memorial for every coin that died.

Single static page, one zero-dependency Node server. No build step, no framework,
no `npm install` — Railway just runs `node server.js`.

```
theplots/
├── public/
│   ├── index.html      the whole site
│   ├── og.png          link preview / X card
│   ├── icon.png        favicon
│   └── graves/         headstone PNG + SVG for posting
├── server.js           static server, stdlib only
├── package.json
└── railway.json
```

---

## Deploy on Railway

1. Push this folder to a new GitHub repo.
2. Railway → New Project → Deploy from GitHub repo → pick it.
3. No env vars needed. Railway sets `PORT`; the server reads it.
4. Settings → Networking → Generate Domain to confirm it's live.
5. Custom Domain → add `theplots.fun` and `www.theplots.fun`.
6. In Hostinger DNS, add the CNAME Railway gives you. Propagation is usually
   minutes. SSL is issued automatically once DNS resolves.

Root directory stays `/`. Build command: none. Start command: `npm start`.

---

## Adding a grave

One line in the `GRAVES` array near the bottom of `public/index.html`:

```js
["TICKER", "2021 — 2024", "One line of epitaph."],
```

The headstone is drawn from that — no image needed for the site. For posting on X,
cut a matching PNG by editing the text in `public/graves/grave-template.svg`.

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
