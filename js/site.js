import { TABLES } from "./data.js";
import { Pipeline } from "./core/pipeline.js";
import { g } from "./core/py.js";
import { bnLabel } from "./core/explain.js";

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ---------------------------------------------------------------- theme
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* */ } } };
if (store.get("theme")) document.documentElement.dataset.theme = store.get("theme");
$("#theme").addEventListener("click", () => {
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const cur = document.documentElement.dataset.theme ?? (dark ? "dark" : "light");
  const nxt = cur === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = nxt; store.set("theme", nxt);
});

// ---------------------------------------------------------------- tables (sortable)
const numOf = (s) => { const m = String(s).replace(/,/g, "").match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : NaN; };
function renderTable(el) {
  const t = TABLES[el.dataset.table]; if (!t) return;
  let rows = t.rows.map((r, i) => ({ r, i })), sort = null;
  const draw = () => {
    el.innerHTML = `<p class="cap">${esc(t.caption)}</p><div class="scroll"><table><thead><tr>${t.cols.map((c, j) =>
      `<th data-j="${j}" class="${sort?.j === j ? (sort.d > 0 ? "asc" : "desc") : ""}" title="Sort">${esc(c)}</th>`).join("")}</tr></thead>
      <tbody>${rows.map(({ r, i }) => `<tr class="${t.hl === i ? "hl" : ""}">${r.map((c, j) => `<td data-j="${j}" class="${t.num?.includes(j) ? "n" : ""}">${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  };
  draw();
  el.addEventListener("click", (e) => {
    const th = e.target.closest("th"); if (!th) return;
    const j = +th.dataset.j; sort = { j, d: sort?.j === j ? -sort.d : 1 };
    rows.sort((a, b) => { const x = numOf(a.r[j]), y = numOf(b.r[j]);
      return (Number.isNaN(x) || Number.isNaN(y) ? String(a.r[j]).localeCompare(String(b.r[j])) : x - y) * sort.d; });
    draw(); applyCols(el);
  });
}
$$("[data-table]").forEach(renderTable);
function applyCols(el) {
  const tg = $(`.toggle[data-for="${el.dataset.table}"] .on`); if (!tg) return;
  const keep = tg.dataset.cols === "all" ? null : tg.dataset.cols.split(",").map(Number);
  $$("th, td", el).forEach((c) => { const j = +c.dataset.j; c.hidden = keep ? j !== 0 && !keep.includes(j) : false; });
}
$$(".toggle[data-for]").forEach((tg) => tg.addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  $$("button", tg).forEach((x) => x.classList.toggle("on", x === b)); applyCols($(`[data-table="${tg.dataset.for}"]`));
}));

// ---------------------------------------------------------------- result tabs
$$(".subnav button").forEach((b) => b.addEventListener("click", () => {
  $$(".subnav button").forEach((x) => x.classList.toggle("on", x === b));
  $$(".pane").forEach((p) => p.classList.toggle("on", p.id === b.dataset.pane));
}));

// ---------------------------------------------------------------- counters
const io = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return; io.unobserve(e.target);
  const el = e.target, to = +el.dataset.count, dec = +(el.dataset.dec || 0), suf = el.dataset.suffix || "";
  const t0 = performance.now(), D = 1100;
  const step = (t) => { const k = Math.min(1, (t - t0) / D), v = to * (1 - Math.pow(1 - k, 3));
    el.textContent = (dec ? v.toFixed(dec) : Math.round(v).toLocaleString("en-US")) + suf; if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}), { threshold: 0.4 });
$$("[data-count]").forEach((el) => io.observe(el));

// ---------------------------------------------------------------- live demo (real core, rules + template)
const TAGS = { en: { PHONE: "Phone", NID: "National ID", ID: "ID", FACILITY: "Facility", ADDRESS: "Address", DATE: "Date", NAME: "Name", DOCTOR: "Doctor" },
               bn: { PHONE: "ফোন", NID: "এনআইডি", ID: "আইডি", FACILITY: "প্রতিষ্ঠান", ADDRESS: "ঠিকানা", DATE: "তারিখ", NAME: "নাম", DOCTOR: "ডাক্তার" } };
const FLAG = { en: { high: "High", low: "Low", normal: "Normal", unknown: "No range" }, bn: { high: "বেশি", low: "কম", normal: "স্বাভাবিক", unknown: "সীমা নেই" } };
const pipe = new Pipeline();
let samples = [], dLang = "bn";
async function runDemo() {
  const text = $("#d-text").value, t0 = performance.now();
  const r = await pipe.run(text, dLang), ms = performance.now() - t0;
  $("#d-red").innerHTML = esc(r.redacted).replace(/\[([A-Z_]+)\]/g, (_, k) => `<mark>${esc(TAGS[dLang][k] ?? k)}</mark>`);
  $("#d-chips").innerHTML = Object.entries(r.removed).map(([k, n]) => `<span>🔒 ${esc(TAGS[dLang][k] ?? k)} × ${n}</span>`).join("") || `<span>—</span>`;
  $("#d-labs").innerHTML = r.labs.length ? `<table class="mini">${r.labs.map((l) => `<tr><td>${esc(dLang === "bn" ? bnLabel(l.name) ?? l.name : l.name)}</td>
      <td class="n">${esc(g(l.value))} <small>${esc(l.unit)}</small></td><td><span class="pill p-${l.flag}">${FLAG[dLang][l.flag]}</span></td></tr>`).join("")}</table>` : `<p class="mu small">No lab rows in this text.</p>`;
  $("#d-exp").innerHTML = r.explanation.split("\n").map((s) => `<p>${esc(s)}</p>`).join("");
  $("#d-time").textContent = `${r.spans.length} personal details hidden · ${r.labs.length} lab rows · ${ms.toFixed(1)} ms in this browser · format rules only (the PII encoders are not loaded on this page)`;
}
fetch("data/samples.json").then((x) => x.json()).then((d) => {
  samples = d.samples;
  $("#d-sample").innerHTML = samples.map((s, i) => `<option value="${i}">${esc(s.title)}</option>`).join("");
  $("#d-sample").value = "1"; $("#d-text").value = samples[1].text; runDemo();
});
$("#d-sample").addEventListener("change", (e) => { $("#d-text").value = samples[+e.target.value].text; runDemo(); });
$("#d-run").addEventListener("click", runDemo);
$("#d-lang").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; dLang = b.dataset.l;
  $$("#d-lang button").forEach((x) => x.classList.toggle("on", x === b)); runDemo(); });

// ---------------------------------------------------------------- lightbox
const lb = $("#lightbox");
document.addEventListener("click", (e) => {
  const z = e.target.closest("[data-zoom]"); if (!z) return;
  e.preventDefault(); $("img", lb).src = z.dataset.zoom || z.src; lb.hidden = false;
});
lb.addEventListener("click", () => { lb.hidden = true; });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") lb.hidden = true; });

// ---------------------------------------------------------------- scrollspy + bib
const secs = $$("main section[id]"), links = $$(".nav .links a");
const spy = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) links.forEach((a) => a.classList.toggle("on", a.getAttribute("href") === "#" + e.target.id)); }), { rootMargin: "-45% 0px -50% 0px" });
secs.forEach((s) => spy.observe(s));
$("#copy-bib").addEventListener("click", async () => { try { await navigator.clipboard.writeText($("#bib").textContent); $("#copy-bib").textContent = "Copied"; } catch { /* */ } });

// ---------------------------------------------------------------- video chapters
const vid = $("#vid"), chaps = $$(".chaps button");
chaps.forEach((b) => b.addEventListener("click", () => { vid.currentTime = +b.dataset.a + 0.05; vid.play(); }));
vid.addEventListener("timeupdate", () => chaps.forEach((b) => { const a = +b.dataset.a, z = +b.dataset.b, t = vid.currentTime;
  b.style.setProperty("--p", Math.max(0, Math.min(1, (t - a) / (z - a)))); b.classList.toggle("on", t >= a && t < z); }));

// ---------------------------------------------------------------- step-by-step pipeline
// Texts and hidden spans: synthetic held-out documents and the stored output of the deployed configuration.
const PL = { step: 2, view: "protected", lang: "bn", variant: 3 };
const PSTEPS = [["Develop", "data, models, size", "#475569", "M3 17v2h6v-2zM3 5v2h10V5zm10 16v-2h8v-2h-8v-2h-2v6zM7 9v2H3v2h4v2h2V9zm14 4v-2H11v2zm-6-4h2V7h4V5h-4V3h-2z"],
  ["Read", "typed text", "#2A78D6", "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zm2 16H8v-2h8zm0-4H8v-2h8zm-3-5V3.5L18.5 9z"],
  ["Protect", "hide the person", "#0F766E", "M12 1 3 5v6c0 5.550 3.840 10.740 9 12 5.160-1.260 9-6.450 9-12V5zm-2 16-4-4 1.400-1.400L10 14.200l6.600-6.600L18 9z"],
  ["Flag", "compare the range", "#C8701A", "M14.400 6 14 4H5v17h2v-7h5.600l.4 2h7V6z"],
  ["Explain", "fixed sentences", "#6250D6", "M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zm-3 10H7v-2h10zm0-4H7V6h10z"]];
// {type|text} = hidden part, <text> = protected medicine
const PLAB = `{FACILITY|DHALESHWARI SPECIALIZED HOSPITAL}
{ADDRESS|Sadar Road, Barishal}
Patient: {NAME|Lipi Khan}   Age: {PII|79} F
Lab ID: {ID|PMS-24-20876}   Date: {DATE|06.03.2025}
Mobile: {PHONE|01411-608520}
Ref. by: Dr. {DOCTOR|Kamrul Pramanik}
Test   Result   Reference
HbA1c   4.9 %   4.0-5.6
Triglyceride   183 mg/dL   40-150
Platelet Count   121 x10^9/L   150-400
Reported by: Dr. {DOCTOR|Belal Karim}, {PII|Consultant Pathologist}`;
const PRX = `Dr. {DOCTOR|Kamrul Karim}, MBBS, {PII|MD} (Cardiology)
Chamber: {FACILITY|Rupsha Medical Centre}, {ADDRESS|Kazla, Rajshahi}
Pt: {NAME|Saiful Pramanik}   {PII|71 M}   Date: {DATE|17/11/2026}   Mob: {PHONE|01647-747874}
Rx
1. Tab. <Napa> 665 mg   ১+০+১ — খাবার আগে — ১৪ দিন
2. Tab. <Atova> 20 mg   0+1+0 — খাবার আগে — ১০ দিন
3. Tab. <Monas> 10 mg   ০+০+১ — খাবার আগে — ১ মাস
4. Tab. <Fexo> 120 mg   ০+১+০ — খাবার আগে — ৩ মাস
পরামর্শ: মিষ্টি ও তেলযুক্ত খাবার কম খাবেন। পর্যাপ্ত পানি পান করবেন।`;
const pfmt = (s, mode) => s.replace(/\{(\w+)\|([^}]*)\}|<([^>]*)>/g, (_, k, v, m) => m ? (mode === "plain" ? m : `<span class="pl-med" title="Medicine: protected from redaction">${m}</span>`)
  : mode === "plain" ? v : mode === "original" ? `<span class="pl-raw" title="${k}">${v}</span>` : `<span class="pl-tag" title="${k === "PII" ? "Hidden by the PII encoder, no specific type" : k}">[${k}]</span>`);
const PVAR = [["FP32", 1602, 1.5, 0], ["INT8, full", 486, 1.5, 100], ["INT8, reduced range", 486, 40.5, 25.5], ["INT8, embedding only", 770, 1.5, 0]];
const PVALS = [["HbA1c", 4.9, "%", 4, 5.6, 2.5, 8, "normal"], ["Triglyceride", 183, "mg/dL", 40, 150, 0, 260, "high"], ["Platelet Count", 121, "x10^9/L", 150, 400, 0, 520, "low"]];
const PEXP = { bn: ["গড় রক্তের শর্করা (HbA1c) — HbA1c: 4.9 % — স্বাভাবিক সীমার মধ্যে (স্বাভাবিক সীমা 4-5.6)।", "ট্রাইগ্লিসারাইড — Triglyceride: 183 mg/dL — স্বাভাবিকের চেয়ে বেশি (স্বাভাবিক সীমা 40-150)।", "প্লাটিলেট (অণুচক্রিকা) — Platelet Count: 121 x10^9/L — স্বাভাবিকের চেয়ে কম (স্বাভাবিক সীমা 150-400)।", "এই রিপোর্টটি আপনার ডাক্তারকে দেখান।"],
  en: ["HbA1c: 4.9 % is within the normal range (normal range 4-5.6).", "Triglyceride: 183 mg/dL is higher than normal (normal range 40-150).", "Platelet Count: 121 x10^9/L is lower than normal (normal range 150-400).", "Please show this report to your doctor."] };
const ptog = (key, opts) => `<div class="toggle">${opts.map(([v, l]) => `<button data-k="${key}" data-v="${v}" class="${String(PL[key]) === String(v) ? "on" : ""}">${l}</button>`).join("")}</div>`;
const pdocs = (mode) => `<div class="grid2"><div><h4>Lab report</h4><pre class="mono">${pfmt(PLAB, mode)}</pre></div><div><h4>Prescription</h4><pre class="mono">${pfmt(PRX, mode)}</pre></div></div>`;
const PBODY = [
  () => { const v = PVAR[PL.variant], bar = (l, x, m, c, u) => `<div class="pl-v"><span>${l}</span><div><i style="width:${x / m * 100}%;background:${c}"></i></div><b>${x.toLocaleString("en-US")}${u}</b></div>`;
    return `<h3>Train the encoders, then make them small</h3><p>The medicine tagger is fine-tuned on Bangla-HealthNER. Two PII encoders, one per language, find names that no rule can describe. Choose how both PII encoders are stored:</p>
    ${ptog("variant", PVAR.map((x, i) => [i, x[0]]))}${bar("Size of both", v[1], 1602, "#475569", " MB")}${bar("English names missed", v[2], 100, "#2A78D6", "%")}${bar("Bengali names missed", v[3], 100, "#D1561F", "%")}
    <p class="pl-key">Names without a label inside sentences, models alone, measured on the server. Storing the remaining English weights in 16 bits reduces the embedding-only version to 688 MB.</p>`; },
  () => `<h3>The user types or pastes the text, and checks it</h3>${pdocs("plain")}<p class="pl-key">Both documents are synthetic. Every person is invented.</p>`,
  () => `<h3>Hide the person, keep the medicine</h3>${ptog("view", [["original", "What was found"], ["protected", "Protected text"]])}${pdocs(PL.view)}<p class="pl-key"><span class="pl-tag">[NAME]</span> hidden identity &nbsp; <span class="pl-med">Napa</span> protected medicine &nbsp; <span class="pl-tag">[PII]</span> hidden without a specific type. Some harmless words are also hidden, for example “Consultant Pathologist”.</p>`,
  () => `<h3>Rules compare each value with the printed range</h3>${PVALS.map(([n, v, u, lo, hi, a, z, f]) => { const p = (x) => (x - a) / (z - a) * 100; return `<div class="pl-g"><div><b>${n}</b><br><small class="mu">range ${lo}–${hi}</small></div><div><b>${v}</b> <small>${u}</small></div><div class="pl-tr"><b style="left:${p(lo)}%;width:${p(hi) - p(lo)}%"></b><u style="left:${p(v)}%;background:var(--${f})"></u></div><span class="pill p-${f}">${f[0].toUpperCase() + f.slice(1)}</span></div>`; }).join("")}<p class="pl-key">The green zone is the range printed on the same report. No model decides whether a value is abnormal.</p>`,
  () => `<h3>Fixed sentences, filled only with the checked values</h3>${ptog("lang", [["bn", "বাংলা"], ["en", "English"]])}<div class="card">${PEXP[PL.lang].map((s, i) => i === 3 ? `<p style="margin:0"><b>${s}</b></p>` : `<p>${s}</p>`).join("")}</div><p class="pl-key">No number can be invented, because every number is copied from a checked field.</p>`];
function drawPL() {
  $(".pl-steps").innerHTML = PSTEPS.map(([a, b, c, d], i) => `${i ? `<hr class="${i <= PL.step ? "done" : ""}">` : ""}<button role="tab" data-i="${i}" aria-selected="${i === PL.step}" style="--c:${c}"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></span><span>${i + 1} ${a}<small>${b}</small></span></button>`).join("");
  $(".pl-body").innerHTML = PBODY[PL.step]();
}
$("#pl").addEventListener("click", (e) => { const s = e.target.closest("[data-i]"), k = e.target.closest("[data-k]");
  if (s) PL.step = +s.dataset.i; else if (k) PL[k.dataset.k] = k.dataset.k === "variant" ? +k.dataset.v : k.dataset.v; else return; drawPL(); });
drawPL();
