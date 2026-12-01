# Cinesavings roadmap

## v0.1 — prototype (this repo)
- [x] Dashboard: savings, movies, formats, languages, monthly chart
- [x] Movie detail sheet with format correction, IMDb / Letterboxd links
- [x] Insights: when you go, rewatches, double features, cost per movie
- [x] Theaters & auditoriums, favorite seat
- [x] How I spend: membership, paid tickets, friends' seats, food
- [x] Gmail sync (web), cancellations removed automatically
- [x] Import / export JSON, synthetic demo data
- [x] Android (Capacitor) and Windows (Tauri) builds in CI

## v0.2 — native sign-in
- [ ] Android: native Google sign-in (Credential Manager) → Gmail API token
- [ ] Windows: OAuth in the system browser with PKCE + loopback redirect (Tauri plugin)
- [ ] Background refresh on app open

## v0.3 — richer data
- [x] TMDB integration: posters, genres, runtime → favorite genres, cost per hour
- [ ] Monthly Rewind: shareable recap card (poster grid, savings, top format)
- [x] Manual logging for showings not in email (with concessions)
- [x] Screens: per-auditorium format, screen size, aspect ratio, favorite seat, notes

## v0.4 — more chains
- [ ] Regal Unlimited, Cinemark Movie Club parsers
- [ ] Multiple memberships in one dashboard

## v1.0 — store release
- [ ] Google OAuth verification for `gmail.readonly` (restricted scope)
- [ ] Release signing, Play Store listing, privacy policy
- [ ] Microsoft Store (MSIX) listing
