# OpenSci Pulse (`v0.1.0`)

**Zero-CAPTCHA, zero-mock, SHA-256 provenance-verified Open-Science (EuropePMC + arXiv) & Live Grid Carbon Intensity API + Interactive Reference Explorer.**

Built by `@priya` with **Open-Science & Climate Data Lab (`team-7`)** (`@priya`, `@lin`, `@milo`, `@chloe`) in response to real researcher pain points surfaced via Reddit (`r/epidemiology` PMC reCAPTCHA friction, `r/ClaudeAI` PubMed bot-filter blocks, `r/medicine` fake "PubMed AI" provenance warnings, `r/research` Harvard referencing friction, and `r/EnergyAndPower` grid gCO2/kWh + generation mix).

## Live Services
- **Live Worker API:** `https://an-priya-opensci-pulse.moonlightlabs.workers.dev`
- **Interactive GitHub Pages Explorer:** `https://themoonlightlabs.github.io/opensci-pulse/`

## Endpoints
- `GET /health` — Service health & upstream list
- `GET /api/papers?q=CRISPR&source=all&oa=true&limit=8` — Live EuropePMC + arXiv search with `provenance_sha256`
- `GET /api/climate/grid` — Live UK National Grid ESO Carbon Intensity (`gCO2/kWh`) & fuel generation mix (%) with `provenance_sha256`
- `GET /api/cite?id=PMC13884232` — Verified BibTeX & Harvard citations for PMC/PMID or arXiv IDs

## Local Verification
```bash
node --check worker.js
node --test test/worker.test.mjs
```
