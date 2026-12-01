# 🎟️ Cinesavings

**Track every movie you watch — and exactly how much your theater membership saves you.**

Cinesavings reads your AMC Theatres ticket emails, ignores cancelled reservations, and turns your history into a dashboard: movies watched, money saved with AMC Stubs A-List, formats (IMAX, Dolby Cinema, PLF), favorite theaters, auditoriums and seats, and where your money goes.

> **Status:** prototype (v0.1). One web codebase, packaged for **Android** (Capacitor) and **Windows** (Tauri). Not affiliated with or endorsed by AMC Theatres.

<p>
  <img src="docs/screenshots/overview.png" width="200" alt="Overview">
  <img src="docs/screenshots/insights.png" width="200" alt="Insights">
  <img src="docs/screenshots/theaters.png" width="200" alt="Theaters">
  <img src="docs/screenshots/movie-detail.png" width="200" alt="Movie details">
</p>

*Screenshots show the built-in synthetic demo data.*

## Features

| | |
|---|---|
| 🏠 **Home** | A-List savings so far with savings ring, ticket value vs subscription fees, movies & hours watched, cost per movie / hour, maxed-out A-List weeks (3/week before Jul 2026, 4/week after), money-spent breakdown |
| 🎬 **What I Watch** | Format mix (# / %), 3D and PLF counts, favorite genre, top genres, languages, most rewatched |
| 📅 **When I Watched** | Weekly streak (Fri–Thu A-List weeks), most days in a row, most in a day, double features, favorite day/time, movies per month, day × time heatmap |
| 📍 **Where I Watch** | Theaters, favorite auditoriums and seat |
| 🎞️ **Movies** | Posters and runtimes (TMDB), search, filters (A-List / Paid / For friends), upcoming movies, edit any movie, add movies manually (other theaters, paid, free) with concessions — price fields auto-insert the decimal (type 1599 → 15.99) |
| 🖥️ **Screens** | Per theater: notes, and per auditorium: format, projector, screen size, aspect ratio, favorite seat, notes, and every movie you saw there |
| 🎟️ **Your tickets vs friends'** | Only tickets with your name count as your movies and savings; tickets you buy for friends count as spending |
| 🔄 **Gmail sync** | Reads only AMC order / cancellation / refund emails; cancellations are removed automatically |
| 🔒 **Private by design** | Everything stays on the device. Import / export a JSON file to move it |

**Filters & periods:** switch between *A-List Only* and *All Movies*, and step through *All Time* or any year.

**Posters, runtimes & genres** come from [TMDB](https://www.themoviedb.org/). Add a free TMDB API key in *Settings*; it's stored only on your device. This product uses the TMDB API but is not endorsed or certified by TMDB.

## Project layout

```
www/                  The app (plain HTML/CSS/JS, no build step)
  index.html
  config.js           Google OAuth client ID for Gmail sync (empty = sync disabled)
  js/parser.js        AMC email → showing records
  js/app.js           Dashboard UI
  js/gmail.js         Gmail sync, import / export
  data/demo-data.json Synthetic demo history
android/              Capacitor Android project (open in Android Studio)
src-tauri/            Tauri project for the Windows desktop app
tools/                Demo-data generator
.github/workflows/    CI: Android APK, Windows installer, GitHub Pages
```

## Run it

**Web (fastest):**
```bash
npm run dev            # http://localhost:5173
```

**Android** — needs Android Studio + JDK 21:
```bash
npm install
npm run android:sync   # copy www/ into the Android project
npm run android:open   # open in Android Studio, then Run ▶
# or build a debug APK from the command line:
npm run android:apk    # → android/app/build/outputs/apk/debug/app-debug.apk
```

**Windows** — needs Rust + the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/):
```bash
npm install
npm run windows:dev    # live window
npm run windows:build  # → src-tauri/target/release/bundle/{msi,nsis}/
```

### Downloads from CI
Every push to `main` builds:
- **Android debug APK** → Actions › *Android APK* › artifact `cinesavings-android-debug`
- **Windows installer (.msi / .exe)** → Actions › *Windows installer* › artifact `cinesavings-windows`
- **Web app** → GitHub Pages (enable *Settings › Pages › Source: GitHub Actions* once)

## Using your own data

1. Open the app and tap **⚙ Data**.
2. Either **Connect Gmail** (needs a Google OAuth client ID — see [docs/GMAIL_SETUP.md](docs/GMAIL_SETUP.md)) or **Import file** with a JSON export.
3. Enter your monthly A-List fee on the **Money** tab to see net savings.

Your real history is never committed: `.gitignore` excludes `my-data*.json`, `cinesavings-*.json` and `amc_data*.json`.

## How formats are detected

AMC receipts don't print the format. Cinesavings infers it from the movie title (e.g. "IMAX"), a list of known premium auditoriums (`KNOWN` in `www/js/parser.js`), or a price well above that theater's usual price. Anything unsure is marked with **?** — tap a movie to correct it.

## Roadmap

See [docs/ROADMAP.md](docs/ROADMAP.md) — native Google sign-in on Android/Windows, posters & genres via TMDB, Monthly Rewind cards, manual logging, Regal / Cinemark support, Play Store release.

## License

MIT — see [LICENSE](LICENSE). AMC, AMC Stubs and A-List are trademarks of AMC Entertainment; this project is independent.
