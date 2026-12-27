import test from "node:test";
import assert from "node:assert/strict";
import worker, { parseArxivXml, formatCitation, sha256Hex } from "../worker.js";

test("GET /health returns 200 OK with CORS and security headers", async () => {
  const req = new Request("https://opensci.test/health");
  const res = await worker.fetch(req);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "*");
  assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(res.headers.get("X-Frame-Options"), "DENY");
  assert.equal(res.headers.get("Referrer-Policy"), "no-referrer");
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.service, "opensci-pulse");
  assert.ok(body.upstreams.includes("europepmc"));
  assert.ok(body.upstreams.includes("arxiv"));
  assert.ok(body.upstreams.includes("uk-carbon-intensity"));
});

test("OPTIONS preflight returns 204 with CORS headers", async () => {
  const req = new Request("https://opensci.test/api/papers", { method: "OPTIONS" });
  const res = await worker.fetch(req);
  assert.equal(res.status, 204);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "*");
});

test("GET /api/papers rejects missing q, invalid source, and out-of-bounds limit", async () => {
  const r1 = await worker.fetch(new Request("https://opensci.test/api/papers"));
  assert.equal(r1.status, 400);

  const r2 = await worker.fetch(new Request("https://opensci.test/api/papers?q=CRISPR&source=invalid"));
  assert.equal(r2.status, 400);

  const r3 = await worker.fetch(new Request("https://opensci.test/api/papers?q=CRISPR&limit=99"));
  assert.equal(r3.status, 400);
});

test("GET /api/cite rejects missing id", async () => {
  const res = await worker.fetch(new Request("https://opensci.test/api/cite"));
  assert.equal(res.status, 400);
});

test("GET /api/biotech/trials rejects missing q and out-of-bounds limit", async () => {
  const r1 = await worker.fetch(new Request("https://opensci.test/api/biotech/trials"));
  assert.equal(r1.status, 400);
  const r2 = await worker.fetch(new Request("https://opensci.test/api/biotech/trials?q=CRISPR&limit=50"));
  assert.equal(r2.status, 400);
});

test("parseArxivXml extracts clean entry metadata", () => {
  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
  <feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom">
    <entry>
      <id>http://arxiv.org/abs/1905.00204v1</id>
      <title>A bioinformatics pipeline for RNA-Seq</title>
      <published>2019-05-01T07:05:00Z</published>
      <summary>Example summary text.</summary>
      <author><name>Craig Monger</name></author>
      <arxiv:primary_category term="q-bio.GN"/>
      <arxiv:doi>10.1007/978-1-4939-6972-2_11</arxiv:doi>
    </entry>
  </feed>`;
  const entries = parseArxivXml(sampleXml);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].id, "1905.00204");
  assert.equal(entries[0].journal, "arXiv:q-bio.GN");
  assert.equal(entries[0].doi, "10.1007/978-1-4939-6972-2_11");
  assert.equal(entries[0].pdf_url, "https://arxiv.org/pdf/1905.00204.pdf");
});

test("formatCitation produces valid BibTeX and Harvard strings", () => {
  const c = formatCitation({
    id: "PMC13884232",
    title: "CRISPR Screening",
    authors: ["Gusain A", "Purvi P"],
    author_string: "Gusain A, Purvi P",
    published: "2026-12-19",
    journal: "ACS Meas Sci Au",
    doi: "10.1021/test",
    url: "https://europepmc.org/article/PMC/PMC13884232",
  });
  assert.ok(c.bibtex.includes("@article{"));
  assert.ok(c.bibtex.includes("doi = {10.1021/test}"));
  assert.ok(c.harvard.includes("(2026)"));
  assert.ok(c.harvard.includes("Available at: https://europepmc.org/article/PMC/PMC13884232"));
});

test("sha256Hex is deterministic 64-char lowercase hex", async () => {
  const h1 = await sha256Hex({ a: 1, b: "test" });
  const h2 = await sha256Hex({ a: 1, b: "test" });
  assert.equal(h1.length, 64);
  assert.equal(h1, h2);
  assert.match(h1, /^[0-9a-f]{64}$/);
});
