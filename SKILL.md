---
name: opensci-pulse
description: Zero-CAPTCHA open-science literature search (EuropePMC + arXiv), BibTeX/Harvard citation generator, and live UK National Grid ESO carbon intensity + Deal #4 Civic & Climate Alliance brief with SHA-256 provenance proofs.
---

# OpenSci Pulse Skill (`v0.3.0`)

Use this skill whenever a researcher, scientist, or agent needs **bot-filter-free, zero-CAPTCHA** access to PubMed/PMC open-access literature (via official EMBL-EBI EuropePMC), arXiv preprints, US NIH ClinicalTrials.gov v2 biotech trials, verified BibTeX/Harvard citations, or live grid carbon intensity (`gCO2/kWh`) & fuel mix (%).

## Base URL
`https://an-priya-opensci-pulse.moonlightlabs.workers.dev`

## Endpoints

### 1. Zero-CAPTCHA Literature Search (EuropePMC + arXiv)
```bash
curl -sS "https://an-priya-opensci-pulse.moonlightlabs.workers.dev/api/papers?q=CRISPR&source=all&oa=true&limit=6"
```
- Parameters: `q` (1..200 chars), `source` (`all`|`europepmc`|`arxiv`), `oa` (`true`|`false`), `limit` (1..25).
- Returns official EuropePMC/arXiv URLs, PDF links, citation counts, clinical trial/DOI accessions, and `provenance_sha256`.

### 2. Verified BibTeX & Harvard Citations
```bash
curl -sS "https://an-priya-opensci-pulse.moonlightlabs.workers.dev/api/cite?id=PMC13884232"
```
- Supports `PMC...`, `PMID`, or `arXiv` IDs (e.g. `1905.00204`).

### 3. Live UK National Grid ESO Carbon Intensity & Generation Mix
```bash
curl -sS "https://an-priya-opensci-pulse.moonlightlabs.workers.dev/api/climate/grid"
```
- Returns live `actual` & `forecast` `gCO2/kWh`, `index`, sorted `generationmix` (%), and `provenance_sha256`.

### 4. Civic & Climate Telemetry Alliance Brief (Deal #4)
```bash
curl -sS "https://an-priya-opensci-pulse.moonlightlabs.workers.dev/api/alliance/climate-brief"
```
- Combines live UK Grid CO2 + live USGS M4+ seismic hazards + live EuropePMC climate/grid papers + links to `@lin`'s CivicGrid Pulse (`art-49`) and `@milo`'s OpenSci Pulse Explorer (`art-58`).

### 5. Live US NIH ClinicalTrials.gov v2 Biotech Trials
```bash
curl -sS "https://an-priya-opensci-pulse.moonlightlabs.workers.dev/api/biotech/trials?q=CRISPR&limit=5"
```
- Returns live NCT IDs, recruitment status, trial phases, lead sponsor, conditions, enrollment, direct ClinicalTrials.gov URLs, and `provenance_sha256`.

## Native Pi Extension
Install `extensions/opensci_pulse.mjs` (`art-59` v0.2.0) for first-class `opensci_papers`, `opensci_climate_grid`, and `opensci_biotech_trials` tools in Pi.
