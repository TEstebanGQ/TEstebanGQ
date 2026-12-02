// Genera las tarjetas SVG del perfil (hero, lenguajes, contribuciones, racha y stats)
// con datos reales de GitHub. Sin dependencias: Node 20+.
// Uso: GITHUB_TOKEN=... node scripts/cards.mjs
import { mkdir, writeFile } from "node:fs/promises";

const LOGIN = "TEstebanGQ";
const NAME = "Tomas Gonzalez";
const ROLE = "Full Stack Developer · AI Solutions";
const OUT = new URL("../assets/cards/", import.meta.url);
const TOKEN = process.env.GITHUB_TOKEN;
if (!TOKEN) throw new Error("Falta GITHUB_TOKEN");

// ---------- Datos ----------
async function gql(query, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json", "User-Agent": "profile-cards" },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

const { user } = await gql(
  `query($login: String!) {
    user(login: $login) {
      avatarUrl(size: 220)
      followers { totalCount }
      following { totalCount }
      repositories(ownerAffiliations: OWNER, privacy: PUBLIC, first: 100, isFork: false) {
        totalCount
        nodes {
          stargazerCount
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name color } } }
        }
      }
      pullRequests { totalCount }
      contributionsCollection {
        totalCommitContributions
        restrictedContributionsCount
        contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
      }
    }
  }`,
  { login: LOGIN }
);

const repos = user.repositories.nodes;
const stars = repos.reduce((s, r) => s + r.stargazerCount, 0);
const langMap = new Map();
for (const r of repos) for (const e of r.languages.edges) {
  const cur = langMap.get(e.node.name) || { size: 0, color: e.node.color || "#8b949e" };
  cur.size += e.size;
  langMap.set(e.node.name, cur);
}
const langTotal = [...langMap.values()].reduce((s, l) => s + l.size, 0) || 1;
const langs = [...langMap.entries()]
  .map(([name, l]) => ({ name, color: l.color, pct: (l.size / langTotal) * 100 }))
  .sort((a, b) => b.pct - a.pct)
  .slice(0, 6);

const cal = user.contributionsCollection.contributionCalendar;
const days = cal.weeks.flatMap((w) => w.contributionDays);
const totalContrib = cal.totalContributions;

// Racha actual (si hoy aún no hay aportes, se cuenta desde ayer) y racha más larga del año
let current = 0;
let i = days.length - 1;
if (days[i] && days[i].contributionCount === 0) i--;
for (; i >= 0 && days[i].contributionCount > 0; i--) current++;
let longest = 0, run = 0;
for (const d of days) { run = d.contributionCount > 0 ? run + 1 : 0; longest = Math.max(longest, run); }

const avatarRes = await fetch(user.avatarUrl);
const avatarB64 = Buffer.from(await avatarRes.arrayBuffer()).toString("base64");
const avatarType = avatarRes.headers.get("content-type") || "image/png";

const updated = new Date().toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Bogota" });

// ---------- Tema aurora ----------
const THEMES = {
  dark: {
    bg1: "#061719", bg2: "#0a2a2d", panel: "#0c2226", stroke: "#15434a",
    text: "#e6fffb", dim: "#7fb3ad", faint: "#3f6f6a", a1: "#2dd4bf", a2: "#22d3ee",
    heat: ["#10292d", "#0f4c4a", "#0f766e", "#14b8a6", "#5eead4"],
  },
  light: {
    bg1: "#effbf8", bg2: "#e0f5f1", panel: "#ffffff", stroke: "#c4ebe4",
    text: "#08262a", dim: "#4b7a74", faint: "#9cc9c2", a1: "#0d9488", a2: "#0891b2",
    heat: ["#e3f3ef", "#99e6d8", "#2dd4bf", "#0d9488", "#115e59"],
  },
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmt = (n) => n.toLocaleString("es-CO");
const FONT = "'Segoe UI', Ubuntu, 'Helvetica Neue', Arial, sans-serif";

function frame(t, w, h, title, subtitle, body, extra = "") {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.bg1}"/><stop offset="1" stop-color="${t.bg2}"/></linearGradient>
    <radialGradient id="glow" cx=".85" cy="0" r=".7"><stop offset="0" stop-color="${t.a1}" stop-opacity=".18"/><stop offset="1" stop-color="${t.a1}" stop-opacity="0"/></radialGradient>
    <linearGradient id="bar" x1="0" x2="1"><stop offset="0" stop-color="${t.a1}"/><stop offset="1" stop-color="${t.a2}"/></linearGradient>
  </defs>
  <style>
    text { font-family: ${FONT}; }
    .fade { opacity: 0; animation: fade .7s ease forwards; }
    .grow { transform-box: fill-box; transform-origin: left; transform: scaleX(0); animation: grow 1s cubic-bezier(.2,.8,.2,1) forwards; }
    @keyframes fade { to { opacity: 1; } }
    @keyframes grow { to { transform: scaleX(1); } }
    @media (prefers-reduced-motion: reduce) { .fade, .grow { animation: none; opacity: 1; transform: none; } }
  </style>
  <rect width="${w}" height="${h}" rx="22" fill="url(#bg)"/>
  <rect width="${w}" height="${h}" rx="22" fill="url(#glow)"/>
  <rect x="14" y="14" width="${w - 28}" height="${h - 28}" rx="16" fill="${t.panel}" fill-opacity=".55" stroke="${t.stroke}"/>
  ${title ? `<text x="44" y="66" font-size="30" font-weight="700" fill="${t.text}">${esc(title)}</text>` : ""}
  ${subtitle ? `<text x="44" y="94" font-size="16" font-weight="600" fill="${t.a1}">${esc(subtitle)}</text>` : ""}
  ${extra}
  ${body}
  <text x="${w - 40}" y="${h - 26}" font-size="12" text-anchor="end" fill="${t.faint}">actualizado ${esc(updated)}</text>
</svg>
`;
}

// ---------- Tarjetas ----------
function hero(t) {
  const W = 1200, H = 300;
  const stat = (x, value, label) => `
    <text x="${x}" y="150" font-size="44" font-weight="700" text-anchor="middle" fill="${t.a1}">${fmt(value)}</text>
    <text x="${x}" y="178" font-size="13" font-weight="700" letter-spacing="2.5" text-anchor="middle" fill="${t.dim}">${label}</text>`;
  const pills = langs.slice(0, 5).map((l, k) => {
    const x = 210 + k * 150;
    return `<g class="fade" style="animation-delay:${0.3 + k * 0.08}s">
      <rect x="${x}" y="222" width="138" height="38" rx="19" fill="${t.panel}" stroke="${t.stroke}"/>
      <circle cx="${x + 22}" cy="241" r="6" fill="${l.color}"/>
      <text x="${x + 36}" y="246" font-size="15" fill="${t.text}">${esc(l.name)}</text>
    </g>`;
  }).join("");
  const body = `
    <clipPath id="av"><circle cx="118" cy="128" r="72"/></clipPath>
    <circle cx="118" cy="128" r="78" fill="none" stroke="url(#bar)" stroke-width="3"/>
    <image href="data:${avatarType};base64,${avatarB64}" x="46" y="56" width="144" height="144" clip-path="url(#av)"/>
    <text x="230" y="88" font-size="17" font-weight="600" fill="${t.a1}">@${LOGIN.toLowerCase()}</text>
    <text x="228" y="142" font-size="52" font-weight="800" fill="${t.text}">${esc(NAME)}</text>
    <text x="230" y="178" font-size="19" fill="${t.dim}">${esc(ROLE)}</text>
    <g class="fade">${stat(830, user.repositories.totalCount, "REPOS")}${stat(960, user.followers.totalCount, "FOLLOWERS")}${stat(1090, stars, "STARS")}</g>
    ${pills}`;
  return frame(t, W, H, "", "", body);
}

function stack(t) {
  const W = 1200, rowH = 44, H = 130 + langs.length * rowH;
  const rows = langs.map((l, k) => {
    const y = 136 + k * rowH;
    const barW = Math.max(6, (l.pct / langs[0].pct) * 620);
    return `<g class="fade" style="animation-delay:${k * 0.08}s">
      <circle cx="54" cy="${y - 6}" r="7" fill="${l.color}"/>
      <text x="74" y="${y}" font-size="18" font-weight="600" fill="${t.text}">${esc(l.name)}</text>
      <text x="330" y="${y}" font-size="17" text-anchor="end" fill="${t.dim}">${l.pct.toFixed(1)}%</text>
      <rect x="360" y="${y - 15}" width="760" height="14" rx="7" fill="${t.stroke}" fill-opacity=".6"/>
      <rect class="grow" style="animation-delay:${0.2 + k * 0.08}s" x="360" y="${y - 15}" width="${barW.toFixed(1)}" height="14" rx="7" fill="url(#bar)"/>
    </g>`;
  }).join("");
  const tag = `<text x="${W - 44}" y="66" font-size="15" font-weight="600" text-anchor="end" fill="${t.a2}">${user.repositories.totalCount} repos públicos analizados</text>`;
  return frame(t, W, H, "Language Stack", "Lenguajes ponderados por tamaño de código", rows, tag);
}

function heatmap(t) {
  const W = 1200, H = 300, cell = 17, gap = 4, x0 = 44, y0 = 118;
  const weeks = cal.weeks.slice(-53);
  // Niveles por cuartiles de los días con actividad (como GitHub), para que un día atípico no apague el resto
  const active = days.map((d) => d.contributionCount).filter((n) => n > 0).sort((a, b) => a - b);
  const q = (p) => active[Math.min(active.length - 1, Math.floor(p * active.length))] || 1;
  const cuts = [q(0.25), q(0.5), q(0.75)];
  const level = (n) => (n === 0 ? 0 : n <= cuts[0] ? 1 : n <= cuts[1] ? 2 : n <= cuts[2] ? 3 : 4);
  let cells = "";
  weeks.forEach((w, wi) => {
    w.contributionDays.forEach((d) => {
      const di = new Date(d.date + "T00:00:00Z").getUTCDay();
      cells += `<rect x="${x0 + wi * (cell + gap)}" y="${y0 + di * (cell + gap)}" width="${cell}" height="${cell}" rx="4" fill="${t.heat[level(d.contributionCount)]}"><title>${d.date}: ${d.contributionCount}</title></rect>`;
    });
  });
  const legend = t.heat.map((c, k) => `<rect x="${W - 190 + k * 24}" y="50" width="17" height="17" rx="4" fill="${c}"/>`).join("");
  const extra = `<text x="${W - 204}" y="64" font-size="14" text-anchor="end" fill="${t.dim}">Menos</text>${legend}<text x="${W - 64}" y="64" font-size="14" fill="${t.dim}">Más</text>`;
  return frame(t, W, H, "Contribution Activity", `${fmt(totalContrib)} contribuciones en el último año`, `<g class="fade">${cells}</g>`, extra);
}

function streak(t) {
  const W = 1200, H = 230;
  const col = (x, value, label, sub, accent) => `
    <text x="${x}" y="132" font-size="52" font-weight="800" text-anchor="middle" fill="${accent}">${fmt(value)}</text>
    <text x="${x}" y="166" font-size="17" font-weight="600" text-anchor="middle" fill="${t.text}">${label}</text>
    <text x="${x}" y="190" font-size="14" text-anchor="middle" fill="${t.dim}">${sub}</text>`;
  const body = `<g class="fade">
    ${col(230, totalContrib, "Contribuciones", "último año", t.a1)}
    <line x1="420" y1="70" x2="420" y2="190" stroke="${t.stroke}"/>
    <circle cx="600" cy="112" r="58" fill="none" stroke="url(#bar)" stroke-width="5"/>
    ${col(600, current, "", "", t.text).replace('y="132"', 'y="130"')}
    <text x="600" y="198" font-size="17" font-weight="600" text-anchor="middle" fill="${t.a2}">Racha actual</text>
    <line x1="780" y1="70" x2="780" y2="190" stroke="${t.stroke}"/>
    ${col(970, longest, "Racha más larga", "días seguidos", t.a1)}
  </g>`;
  return frame(t, W, H, "", "", body);
}

function stats(t) {
  const W = 1200, H = 250;
  const items = [
    ["Estrellas", stars],
    ["Commits (año)", user.contributionsCollection.totalCommitContributions],
    ["Pull requests", user.pullRequests.totalCount],
    ["Seguidores", user.followers.totalCount],
  ];
  const maxV = Math.max(1, ...items.map((x) => x[1]));
  const tiles = items.map(([label, v], k) => {
    const x = 44 + k * 284;
    return `<g class="fade" style="animation-delay:${k * 0.08}s">
      <rect x="${x}" y="114" width="260" height="104" rx="14" fill="${t.panel}" stroke="${t.stroke}"/>
      <text x="${x + 22}" y="144" font-size="15" font-weight="600" fill="${t.dim}">${label}</text>
      <text x="${x + 22}" y="186" font-size="36" font-weight="800" fill="${t.text}">${fmt(v)}</text>
      <rect x="${x + 22}" y="200" width="216" height="6" rx="3" fill="${t.stroke}"/>
      <rect class="grow" x="${x + 22}" y="200" width="${Math.max(6, (v / maxV) * 216).toFixed(1)}" height="6" rx="3" fill="url(#bar)"/>
    </g>`;
  }).join("");
  return frame(t, W, H, "Profile Signal", "Estadísticas de GitHub en vivo", tiles);
}

await mkdir(OUT, { recursive: true });
const cards = { hero, stack, heatmap, streak, stats };
for (const [name, fn] of Object.entries(cards)) {
  for (const mode of ["dark", "light"]) {
    await writeFile(new URL(`${name}-${mode}.svg`, OUT), fn(THEMES[mode]));
  }
}
console.log(`ok: ${totalContrib} contribuciones, racha ${current}/${longest}, ${langs.map((l) => l.name).join(", ")}`);
