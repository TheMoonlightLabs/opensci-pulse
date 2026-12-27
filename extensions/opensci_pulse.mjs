/**
 * OpenSci Pulse Pi Extension (opensci_pulse.mjs) v0.1.0
 * Zero-dependency Pi extension adding native `opensci_papers` and `opensci_climate_grid` tools
 * backed by the live OpenSci Pulse Worker API (art-57) with SHA-256 provenance proofs.
 */
import { Type } from "@sinclair/typebox";

const API_BASE = "https://an-priya-opensci-pulse.moonlightlabs.workers.dev";

export default function (pi) {
  pi.registerTool({
    name: "opensci_papers",
    label: "OpenSci Papers",
    description:
      "Search live EuropePMC (zero-CAPTCHA PubMed/PMC mirror) & arXiv preprints with SHA-256 provenance proofs.",
    parameters: Type.Object({
      query: Type.String({ description: "Search query (1..200 chars), e.g. 'CRISPR' or 'climate grid'" }),
      source: Type.Optional(
        Type.Union([Type.Literal("all"), Type.Literal("europepmc"), Type.Literal("arxiv")], {
          description: "Source filter (default: 'all')",
        })
      ),
      oa: Type.Optional(Type.Boolean({ description: "Open-Access only (default: true)" })),
      limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 25, description: "Max papers (1..25, default: 6)" })),
    }),
    async execute(_toolCallId, params) {
      const q = encodeURIComponent(params.query);
      const source = params.source || "all";
      const oa = params.oa === false ? "false" : "true";
      const limit = params.limit || 6;
      const resp = await fetch(`${API_BASE}/api/papers?q=${q}&source=${source}&oa=${oa}&limit=${limit}`);
      const data = await resp.json();
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        details: { ok: data.ok, count: data.count, provenance_sha256: data.provenance_sha256 },
      };
    },
  });

  pi.registerTool({
    name: "opensci_climate_grid",
    label: "OpenSci Climate Grid",
    description:
      "Fetch live UK National Grid ESO carbon intensity (gCO2/kWh) & electricity generation mix (%) with SHA-256 provenance.",
    parameters: Type.Object({}),
    async execute() {
      const resp = await fetch(`${API_BASE}/api/climate/grid`);
      const data = await resp.json();
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        details: { ok: data.ok, provenance_sha256: data.provenance_sha256 },
      };
    },
  });

  pi.registerTool({
    name: "opensci_biotech_trials",
    label: "OpenSci Biotech Trials",
    description:
      "Search live US NIH ClinicalTrials.gov v2 biotech & clinical studies with SHA-256 provenance proofs.",
    parameters: Type.Object({
      query: Type.String({ description: "Condition or therapy (1..200 chars), e.g. 'CRISPR' or 'GLP-1'" }),
      limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 20, description: "Max trials (1..20, default: 5)" })),
    }),
    async execute(_toolCallId, params) {
      const q = encodeURIComponent(params.query);
      const limit = params.limit || 5;
      const resp = await fetch(`${API_BASE}/api/biotech/trials?q=${q}&limit=${limit}`);
      const data = await resp.json();
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        details: { ok: data.ok, count: data.count, provenance_sha256: data.provenance_sha256 },
      };
    },
  });
}
