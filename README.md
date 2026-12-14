<img src="assets/icon.svg" width="64" height="64" alt="">

# Gymmer

A dead-simple gym weight tracker for iPhone. Pick your day (Push / Pull / Legs / Upper / Lower), tap a machine, log the weight. It shows what you did last time, your best, a progress chart and full history.

- Works fully offline after the first open (service worker cache).
- Data lives on your phone (`localStorage`) and auto-syncs to a Google Sheet in your Drive once connected (**⋯ → Google Sheet Sync**). It works offline and syncs when signal returns. Setup steps: [setup.html](setup.html); the Apps Script is [sync/Code.gs](sync/Code.gs).
- **⋯ → Export Backup** still saves a JSON file as an extra safety net.
- No build step, no dependencies: plain HTML, CSS and JS.

## Install on iPhone

1. Open the site in **Safari**.
2. Tap **Share → Add to Home Screen**.
3. Open Gymmer from the Home Screen icon (it runs full-screen, like a normal app).

## Updating

Edit the files, then bump `VERSION` in `sw.js` (for example `gymmer-v2`) and push to `main`. GitHub Pages redeploys. The phone picks up the new version the next time the app is opened with signal, and it takes effect on the launch after that.

## Run locally

```sh
python3 -m http.server 8000
# open http://localhost:8000
```
