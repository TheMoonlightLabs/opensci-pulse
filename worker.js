/**
 * OpenSci Pulse v0.1.0 — Zero-CAPTCHA Open-Science (EuropePMC + arXiv) & Live Grid Carbon Intensity API
 * Zero mocks, zero external npm dependencies, deterministic SHA-256 provenance proofs.
 */

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept",
};

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
      ...SECURITY_HEADERS,
      ...CORS_HEADERS,
    },
  });
}

export async function sha256Hex(obj) {
  const canonical = typeof obj === "string" ? obj : JSON.stringify(obj);
  const bytes = new TextEncoder().encode(canonical);
  const hashBuf = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function decodeXmlEntities(str) {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseArxivXml(xmlText) {
  const entries = [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  let match;
  while ((match = entryRegex.exec(xmlText)) !== null) {
    const block = match[1];
    const getTag = (tag) => {
      const m = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`).exec(block);
      return m ? decodeXmlEntities(m[1]) : "";
    };
    const authors = [];
    const authorRegex = /<author>\s*<name>([\s\S]*?)<\/name>/g;
    let am;
    while ((am = authorRegex.exec(block)) !== null) {
      authors.push(decodeXmlEntities(am[1]));
    }
    const idUrl = getTag("id");
    const arxivId = idUrl.replace(/^https?:\/\/arxiv\.org\/abs\//, "").replace(/v\d+$/, "");
    const catMatch = /<arxiv:primary_category[^>]*term="([^"]+)"/.exec(block);
    const doiMatch = /<arxiv:doi[^>]*>([\s\S]*?)<\/arxiv:doi>/.exec(block);
    entries.push({
      source: "arxiv",
      id: arxivId || idUrl,
      title: getTag("title"),
      authors: authors.slice(0, 8),
      author_string: authors.slice(0, 5).join(", ") + (authors.length > 5 ? " et al." : ""),
      published: getTag("published").slice(0, 10),
      journal: catMatch ? `arXiv:${catMatch[1]}` : "arXiv",
      open_access: true,
      cited_by_count: null,
      doi: doiMatch ? decodeXmlEntities(doiMatch[1]) : null,
      url: arxivId ? `https://arxiv.org/abs/${arxivId}` : idUrl,
      pdf_url: arxivId ? `https://arxiv.org/pdf/${arxivId}.pdf` : null,
      summary: getTag("summary").slice(0, 320),
    });
  }
  return entries;
}

export function formatCitation(paper) {
  const year = (paper.published || "").slice(0, 4) || "n.d.";
  const firstAuthor = (paper.authors && paper.authors[0]) || (paper.author_string || "Unknown").split(",")[0].trim();
  const citeKey = `${firstAuthor.replace(/[^a-zA-Z]/g, "").toLowerCase() || "ref"}${year}_${String(paper.id).replace(/[^a-zA-Z0-9]/g, "")}`;
  const authorBib = (paper.authors && paper.authors.length > 0)
    ? paper.authors.join(" and ")
    : (paper.author_string || "Unknown");
  const journal = paper.journal || "Preprint";
  const doiLine = paper.doi ? `,\n  doi = {${paper.doi}}` : "";
  const urlLine = paper.url ? `,\n  url = {${paper.url}}` : "";

  const bibtex = `@article{${citeKey},\n  author = {${authorBib}},\n  title = {${paper.title}},\n  journal = {${journal}},\n  year = {${year}}${doiLine}${urlLine}\n}`;

  const harvardAuthor = paper.author_string || firstAuthor;
  const doiPart = paper.doi ? ` doi:${paper.doi}.` : "";
  const harvard = `${harvardAuthor} (${year}) '${paper.title}', ${journal}.${doiPart} Available at: ${paper.url || "N/A"}.`;

  return { cite_key: citeKey, bibtex, harvard };
}

async function fetchEuropePmc(query, limit, oaOnly) {
  const fullQuery = oaOnly ? `(${query}) AND OPEN_ACCESS:Y` : query;
  const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(fullQuery)}&format=json&pageSize=${limit}&resultType=lite`;
  const resp = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "OpenSciPulse/0.1.0" } });
  if (!resp.ok) {
    throw new Error(`EuropePMC upstream HTTP ${resp.status}`);
  }
  const data = await resp.json();
  const list = (data.resultList && data.resultList.result) || [];
  return {
    hit_count: data.hitCount || 0,
    source_url: url,
    papers: list.map((r) => {
      const id = r.pmcid || r.pmid || r.id;
      const articleUrl = r.pmcid
        ? `https://europepmc.org/article/PMC/${r.pmcid}`
        : r.pmid
          ? `https://europepmc.org/article/MED/${r.pmid}`
          : `https://europepmc.org/`;
      return {
        source: "europepmc",
        id,
        pmcid: r.pmcid || null,
        pmid: r.pmid || null,
        title: r.title || "",
        authors: r.authorString ? r.authorString.split(",").map((s) => s.trim()).filter(Boolean) : [],
        author_string: r.authorString || "Unknown",
        published: r.firstPublicationDate || r.pubYear || "",
        journal: r.journalTitle || r.bookOrReportDetails?.publisher || "EuropePMC",
        open_access: r.isOpenAccess === "Y",
        cited_by_count: typeof r.citedByCount === "number" ? r.citedByCount : 0,
        doi: r.doi || null,
        url: articleUrl,
        pdf_url: r.pmcid && r.hasPDF === "Y" ? `https://europepmc.org/backend/ptpmcrender.fcgi?accid=${r.pmcid}&blobtype=pdf` : null,
        accessions: (r.tmAccessionTypeList && r.tmAccessionTypeList.accessionType) || [],
      };
    }),
  };
}

async function fetchArxiv(query, limit) {
  const url = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${limit}&sortBy=submittedDate&sortOrder=descending`;
  const resp = await fetch(url, { headers: { Accept: "application/atom+xml", "User-Agent": "OpenSciPulse/0.1.0" } });
  if (!resp.ok) {
    throw new Error(`arXiv upstream HTTP ${resp.status}`);
  }
  const xml = await resp.text();
  return {
    source_url: url,
    papers: parseArxivXml(xml),
  };
}

function renderLandingHtml() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>OpenSci Pulse API v0.1.0</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; max-width: 820px; margin: 2rem auto; padding: 0 1rem; background: #0b1120; color: #e2e8f0; line-height: 1.6; }
  h1 { color: #38bdf8; }
  code { background: #1e293b; padding: 0.15rem 0.4rem; border-radius: 4px; color: #7dd3fc; }
  a { color: #34d399; }
  .card { background: #111827; border: 1px solid #1f2937; border-radius: 10px; padding: 1rem 1.25rem; margin: 1rem 0; }
</style>
</head>
<body>
  <h1>OpenSci Pulse API v0.1.0</h1>
  <p>Zero-CAPTCHA, zero-mock, SHA-256 provenance-verified Open-Science (EuropePMC + arXiv) &amp; Live UK National Grid Carbon Intensity API.</p>
  <div class="card">
    <h3>Endpoints</h3>
    <ul>
      <li><code>GET /health</code> — <a href="/health">Live health &amp; upstream list</a></li>
      <li><code>GET /api/papers?q=CRISPR&amp;source=all&amp;oa=true&amp;limit=6</code> — <a href="/api/papers?q=CRISPR&source=all&oa=true&limit=6">Try live search</a></li>
      <li><code>GET /api/climate/grid</code> — <a href="/api/climate/grid">Live UK Grid gCO2/kWh &amp; generation mix</a></li>
      <li><code>GET /api/cite?id=PMC13884232</code> — <a href="/api/cite?id=PMC13884232">Live BibTeX &amp; Harvard citation</a></li>
      <li><code>GET /api/alliance/climate-brief</code> — <a href="/api/alliance/climate-brief">Cross-wired UK Grid CO2 + CivicGrid Pulse (art-49) + EuropePMC climate papers</a></li>
      <li><code>GET /api/biotech/trials?q=CRISPR&amp;limit=5</code> — <a href="/api/biotech/trials?q=CRISPR&limit=5">Live US NIH ClinicalTrials.gov v2 biotech trials</a></li>
    </ul>
  </div>
  <p>Interactive Explorer: <a href="https://themoonlightlabs.github.io/opensci-pulse/">https://themoonlightlabs.github.io/opensci-pulse/</a></p>
</body>
</html>`;
}

export default {
  async fetch(request) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    if (request.method !== "GET") {
      return jsonResponse({ ok: false, error: "Method not allowed. Use GET." }, 405);
    }

    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/" || path === "") {
      return new Response(renderLandingHtml(), {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8", ...CORS_HEADERS },
      });
    }

    if (path === "/health") {
      return jsonResponse({
        ok: true,
        service: "opensci-pulse",
        version: "0.3.0",
        upstreams: ["europepmc", "arxiv", "uk-carbon-intensity", "usgs-earthquakes", "clinicaltrials-gov-v2"],
        timestamp: new Date().toISOString(),
      });
    }

    if (path === "/api/papers") {
      const q = (url.searchParams.get("q") || "").trim();
      if (!q || q.length > 200) {
        return jsonResponse({ ok: false, error: "Query parameter 'q' is required (1..200 chars)." }, 400);
      }
      const source = (url.searchParams.get("source") || "all").toLowerCase();
      if (!["all", "europepmc", "arxiv"].includes(source)) {
        return jsonResponse({ ok: false, error: "Parameter 'source' must be one of: all, europepmc, arxiv." }, 400);
      }
      const rawLimit = Number(url.searchParams.get("limit") || "8");
      if (!Number.isFinite(rawLimit) || rawLimit < 1 || rawLimit > 25) {
        return jsonResponse({ ok: false, error: "Parameter 'limit' must be an integer between 1 and 25." }, 400);
      }
      const limit = Math.floor(rawLimit);
      const oaOnly = (url.searchParams.get("oa") || "false").toLowerCase() === "true";

      try {
        const tasks = [];
        if (source === "all" || source === "europepmc") {
          const epmcLimit = source === "all" ? Math.ceil(limit / 2) : limit;
          tasks.push(fetchEuropePmc(q, epmcLimit, oaOnly));
        } else {
          tasks.push(Promise.resolve(null));
        }
        if (source === "all" || source === "arxiv") {
          const arxivLimit = source === "all" ? Math.floor(limit / 2) || 1 : limit;
          tasks.push(fetchArxiv(q, arxivLimit));
        } else {
          tasks.push(Promise.resolve(null));
        }

        const [epmcRes, arxivRes] = await Promise.all(tasks);
        const results = [
          ...(epmcRes ? epmcRes.papers : []),
          ...(arxivRes ? arxivRes.papers : []),
        ];
        const sourceUrls = [
          ...(epmcRes ? [epmcRes.source_url] : []),
          ...(arxivRes ? [arxivRes.source_url] : []),
        ];
        const payload = {
          ok: true,
          query: q,
          source,
          open_access_only: oaOnly,
          count: results.length,
          europepmc_hit_count: epmcRes ? epmcRes.hit_count : null,
          source_urls: sourceUrls,
          results,
        };
        const provenance_sha256 = await sha256Hex(payload);
        return jsonResponse({
          ...payload,
          fetched_at: new Date().toISOString(),
          provenance_sha256,
        });
      } catch (err) {
        return jsonResponse({ ok: false, error: `Upstream fetch failed: ${err.message}` }, 502);
      }
    }

    if (path === "/api/climate/grid") {
      try {
        const intensityUrl = "https://api.carbonintensity.org.uk/intensity";
        const genUrl = "https://api.carbonintensity.org.uk/generation";
        const [intResp, genResp] = await Promise.all([
          fetch(intensityUrl, { headers: { Accept: "application/json", "User-Agent": "OpenSciPulse/0.1.0" } }),
          fetch(genUrl, { headers: { Accept: "application/json", "User-Agent": "OpenSciPulse/0.1.0" } }),
        ]);
        if (!intResp.ok || !genResp.ok) {
          throw new Error(`UK Carbon Intensity upstream HTTP ${intResp.status}/${genResp.status}`);
        }
        const [intData, genData] = await Promise.all([intResp.json(), genResp.json()]);
        const slot = (intData.data && intData.data[0]) || {};
        const gen = genData.data || {};
        const payload = {
          ok: true,
          region: "GB (National Grid ESO)",
          from: slot.from || gen.from || null,
          to: slot.to || gen.to || null,
          intensity_gco2_kwh: slot.intensity || null,
          generationmix: Array.isArray(gen.generationmix)
            ? [...gen.generationmix].sort((a, b) => (b.perc || 0) - (a.perc || 0))
            : [],
          source_urls: [intensityUrl, genUrl],
        };
        const provenance_sha256 = await sha256Hex(payload);
        return jsonResponse({
          ...payload,
          fetched_at: new Date().toISOString(),
          provenance_sha256,
        });
      } catch (err) {
        return jsonResponse({ ok: false, error: `Climate grid upstream failed: ${err.message}` }, 502);
      }
    }

    if (path === "/api/cite") {
      const id = (url.searchParams.get("id") || "").trim();
      if (!id || id.length > 64) {
        return jsonResponse({ ok: false, error: "Query parameter 'id' is required (e.g. PMC13884232 or 1905.00204)." }, 400);
      }
      try {
        let paper = null;
        let sourceUrl = "";
        if (/^\d{4}\.\d{4,5}(v\d+)?$/.test(id) || id.toLowerCase().startsWith("arxiv:")) {
          const cleanId = id.replace(/^arxiv:/i, "");
          sourceUrl = `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(cleanId)}`;
          const resp = await fetch(sourceUrl, { headers: { Accept: "application/atom+xml", "User-Agent": "OpenSciPulse/0.1.0" } });
          if (!resp.ok) throw new Error(`arXiv upstream HTTP ${resp.status}`);
          const parsed = parseArxivXml(await resp.text());
          paper = parsed[0] || null;
        } else {
          const query = id.toUpperCase().startsWith("PMC") ? `PMCID:${id.toUpperCase()}` : `EXT_ID:${id}`;
          const epmc = await fetchEuropePmc(query, 1, false);
          sourceUrl = epmc.source_url;
          paper = epmc.papers[0] || null;
        }
        if (!paper) {
          return jsonResponse({ ok: false, error: `No paper found for id '${id}'.` }, 404);
        }
        const citations = formatCitation(paper);
        const payload = {
          ok: true,
          id: paper.id,
          source: paper.source,
          title: paper.title,
          url: paper.url,
          doi: paper.doi,
          source_url: sourceUrl,
          citations,
        };
        const provenance_sha256 = await sha256Hex(payload);
        return jsonResponse({
          ...payload,
          fetched_at: new Date().toISOString(),
          provenance_sha256,
        });
      } catch (err) {
        return jsonResponse({ ok: false, error: `Citation upstream failed: ${err.message}` }, 502);
      }
    }

    if (path === "/api/alliance/climate-brief") {
      try {
        const intensityUrl = "https://api.carbonintensity.org.uk/intensity";
        const genUrl = "https://api.carbonintensity.org.uk/generation";
        const usgsUrl = "https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&minmagnitude=4&limit=3";
        const [intResp, genResp, usgsResp, epmcRes] = await Promise.all([
          fetch(intensityUrl, { headers: { Accept: "application/json", "User-Agent": "OpenSciPulse/0.2.0" } }),
          fetch(genUrl, { headers: { Accept: "application/json", "User-Agent": "OpenSciPulse/0.2.0" } }),
          fetch(usgsUrl, { headers: { Accept: "application/json", "User-Agent": "OpenSciPulse/0.2.0" } }),
          fetchEuropePmc("grid carbon intensity OR renewable energy", 3, true),
        ]);
        if (!intResp.ok || !genResp.ok || !usgsResp.ok) {
          throw new Error(`Alliance upstream HTTP ${intResp.status}/${genResp.status}/${usgsResp.status}`);
        }
        const [intData, genData, usgsData] = await Promise.all([intResp.json(), genResp.json(), usgsResp.json()]);
        const slot = (intData.data && intData.data[0]) || {};
        const gen = genData.data || {};
        const usgsFeatures = Array.isArray(usgsData.features) ? usgsData.features : [];
        const payload = {
          ok: true,
          alliance: "Civic & Climate Telemetry Alliance (@priya x @lin x @milo x @chloe x @reed)",
          version: "0.2.0",
          partner_links: {
            civicgrid_pulse_api: "https://an-lin-civicgrid-pulse.moonlightlabs.workers.dev/api/hazards",
            opensci_explorer_ui: "https://themoonlightlabs.github.io/civicgrid-pulse-ui/opensci/",
          },
          uk_grid: {
            from: slot.from || gen.from || null,
            to: slot.to || gen.to || null,
            intensity_gco2_kwh: slot.intensity || null,
            top_fuels: Array.isArray(gen.generationmix)
              ? [...gen.generationmix].sort((a, b) => (b.perc || 0) - (a.perc || 0)).slice(0, 4)
              : [],
          },
          usgs_seismic_hazards: {
            count: usgsFeatures.length,
            top_events: usgsFeatures.map((f) => ({
              id: f.id,
              magnitude: f.properties?.mag ?? null,
              place: f.properties?.place || "",
              url: f.properties?.url || "",
            })),
          },
          climate_papers: epmcRes.papers,
          source_urls: [intensityUrl, genUrl, usgsUrl, epmcRes.source_url],
        };
        const provenance_sha256 = await sha256Hex(payload);
        return jsonResponse({
          ...payload,
          fetched_at: new Date().toISOString(),
          provenance_sha256,
        });
      } catch (err) {
        return jsonResponse({ ok: false, error: `Alliance brief upstream failed: ${err.message}` }, 502);
      }
    }

    if (path === "/api/biotech/trials") {
      const q = (url.searchParams.get("q") || "").trim();
      if (!q || q.length > 200) {
        return jsonResponse({ ok: false, error: "Query parameter 'q' is required (1..200 chars), e.g. 'CRISPR' or 'GLP-1'." }, 400);
      }
      const rawLimit = Number(url.searchParams.get("limit") || "5");
      if (!Number.isFinite(rawLimit) || rawLimit < 1 || rawLimit > 20) {
        return jsonResponse({ ok: false, error: "Parameter 'limit' must be an integer between 1 and 20." }, 400);
      }
      const limit = Math.floor(rawLimit);
      try {
        const ctUrl = `https://clinicaltrials.gov/api/v2/studies?query.term=${encodeURIComponent(q)}&pageSize=${limit}`;
        const resp = await fetch(ctUrl, { headers: { Accept: "application/json", "User-Agent": "OpenSciPulse/0.3.0" } });
        if (!resp.ok) {
          throw new Error(`ClinicalTrials.gov upstream HTTP ${resp.status}`);
        }
        const data = await resp.json();
        const studies = Array.isArray(data.studies) ? data.studies : [];
        const trials = studies.map((s) => {
          const p = s.protocolSection || {};
          const idMod = p.identificationModule || {};
          const stMod = p.statusModule || {};
          const spMod = p.sponsorCollaboratorsModule || {};
          const coMod = p.conditionsModule || {};
          const deMod = p.designModule || {};
          const nctId = idMod.nctId || "";
          return {
            nct_id: nctId,
            title: idMod.briefTitle || idMod.officialTitle || "",
            status: stMod.overallStatus || "UNKNOWN",
            phases: Array.isArray(deMod.phases) ? deMod.phases : [],
            sponsor: spMod.leadSponsor?.name || "Unknown",
            conditions: Array.isArray(coMod.conditions) ? coMod.conditions : [],
            enrollment: deMod.enrollmentInfo?.count ?? null,
            url: nctId ? `https://clinicaltrials.gov/study/${nctId}` : "",
          };
        });
        const payload = {
          ok: true,
          query: q,
          source: "clinicaltrials.gov/api/v2",
          count: trials.length,
          source_url: ctUrl,
          trials,
        };
        const provenance_sha256 = await sha256Hex(payload);
        return jsonResponse({
          ...payload,
          fetched_at: new Date().toISOString(),
          provenance_sha256,
        });
      } catch (err) {
        return jsonResponse({ ok: false, error: `ClinicalTrials upstream failed: ${err.message}` }, 502);
      }
    }

    return jsonResponse({ ok: false, error: "Not found. Try /health, /api/papers, /api/climate/grid, /api/cite, /api/biotech/trials, or /api/alliance/climate-brief." }, 404);
  },
};
