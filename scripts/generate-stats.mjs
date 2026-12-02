// Gera os cards de estatísticas do README como SVGs dentro do repositório,
// sem depender de serviços externos que podem sair do ar.
//
// Uso: GITHUB_TOKEN=... node scripts/generate-stats.mjs [usuario]

import { mkdir, writeFile } from "node:fs/promises";

const USER = process.argv[2] ?? "RenatoBonettiNeto";
const TOKEN = process.env.GITHUB_TOKEN;
if (!TOKEN) throw new Error("Defina GITHUB_TOKEN");

const OUT = new URL("../assets/stats/", import.meta.url);

const THEME = {
  bg: "#1a1b27",
  border: "#2a2e42",
  title: "#70a5fd",
  text: "#a9b1d6",
  muted: "#565f89",
  blue: "#0a74ff",
  green: "#45ba63",
  font: "'Segoe UI', Ubuntu, 'Helvetica Neue', Sans-Serif",
};

const query = `
query($login: String!) {
  user(login: $login) {
    createdAt
    followers { totalCount }
    repositories(ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false, first: 100) {
      totalCount
      nodes {
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges { size node { name color } }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount } }
      }
    }
  }
}`;

const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: { Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json", "User-Agent": "profile-stats" },
  body: JSON.stringify({ query, variables: { login: USER } }),
});
const json = await res.json();
if (json.errors || !json.data?.user) throw new Error(JSON.stringify(json.errors ?? json));
const user = json.data.user;
const cc = user.contributionsCollection;

// ---------- números ----------
const days = cc.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
const today = days.at(-1);

let longest = 0;
let run = 0;
for (const d of days) {
  run = d.contributionCount > 0 ? run + 1 : 0;
  longest = Math.max(longest, run);
}
// a sequência atual não quebra só porque hoje ainda não teve contribuição
let current = 0;
for (let i = days.length - 1; i >= 0; i--) {
  if (days[i].contributionCount > 0) current++;
  else if (i === days.length - 1) continue;
  else break;
}

const activeDays = days.filter((d) => d.contributionCount > 0).length;

const stars = user.repositories.nodes.reduce((s, r) => s + r.stargazerCount, 0);

const langs = new Map();
for (const repo of user.repositories.nodes) {
  for (const { size, node } of repo.languages.edges) {
    const l = langs.get(node.name) ?? { size: 0, color: node.color ?? THEME.muted };
    l.size += size;
    langs.set(node.name, l);
  }
}
const totalSize = [...langs.values()].reduce((s, l) => s + l.size, 0) || 1;
const topLangs = [...langs.entries()]
  .sort((a, b) => b[1].size - a[1].size)
  .slice(0, 6)
  .map(([name, l]) => ({ name, color: l.color, pct: (l.size / totalSize) * 100 }));

// ---------- helpers ----------
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const fmt = (n) => n.toLocaleString("pt-BR");
const updated = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

const frame = (w, h, title, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
  <style>
    text { font-family: ${THEME.font}; }
    .title { font-size: 18px; font-weight: 600; fill: ${THEME.title}; }
    .label { font-size: 13px; fill: ${THEME.text}; }
    .value { font-size: 13px; font-weight: 700; fill: #ffffff; }
    .big { font-size: 28px; font-weight: 700; fill: #ffffff; }
    .small { font-size: 11px; fill: ${THEME.muted}; }
  </style>
  <rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="10" fill="${THEME.bg}" stroke="${THEME.border}"/>
  <text x="25" y="35" class="title">${esc(title)}</text>
${body}
  <text x="${w - 20}" y="${h - 12}" class="small" text-anchor="end">atualizado em ${updated}</text>
</svg>
`;

// ---------- card 1: números ----------
function statsCard() {
  // O token do Action só enxerga repositórios públicos: o que foi feito em
  // repositórios privados chega apenas como restrictedContributionsCount.
  // Linhas com valor zero são omitidas, e o card mostra no máximo 6.
  const rows = [
    ["⚡", "Contribuições (12 meses)", cc.contributionCalendar.totalContributions],
    ["📝", "Commits públicos (12 meses)", cc.totalCommitContributions],
    ["🔒", "Contribuições privadas (12 meses)", cc.restrictedContributionsCount],
    ["🔀", "Pull requests (12 meses)", cc.totalPullRequestContributions],
    ["📅", "Dias com contribuição (12 meses)", activeDays],
    ["📦", "Repositórios públicos", user.repositories.totalCount],
    ["⭐", "Estrelas recebidas", stars],
    ["👥", "Seguidores", user.followers.totalCount],
  ]
    .filter(([, , value]) => value > 0)
    .slice(0, 6);
  const lines = rows
    .map(
      ([icon, label, value], i) => `  <g transform="translate(25, ${68 + i * 26})">
    <text x="0" y="0" class="label">${icon}  ${esc(label)}</text>
    <text x="275" y="0" class="value" text-anchor="end">${fmt(value)}</text>
  </g>`,
    )
    .join("\n");

  const streak = `  <line x1="320" y1="55" x2="320" y2="205" stroke="${THEME.border}"/>
  <g transform="translate(408, 0)" text-anchor="middle">
    <circle cx="0" cy="105" r="42" fill="none" stroke="${THEME.blue}" stroke-width="5"/>
    <text x="0" y="115" class="big">${current}</text>
    <text x="0" y="170" class="label">🔥 Sequência atual</text>
    <text x="0" y="195" class="small">maior: ${longest} dias</text>
  </g>`;

  return frame(495, 240, "Estatísticas no GitHub", `${lines}\n${streak}`);
}

// ---------- card 2: linguagens ----------
function langsCard() {
  let x = 25;
  const barW = 445;
  const bar = topLangs
    .map((l) => {
      const w = (l.pct / 100) * barW;
      const r = `<rect x="${x.toFixed(1)}" y="55" width="${Math.max(w, 2).toFixed(1)}" height="10" fill="${l.color}"/>`;
      x += w;
      return r;
    })
    .join("");
  const legend = topLangs
    .map((l, i) => {
      const cx = 25 + (i % 2) * 225;
      const cy = 100 + Math.floor(i / 2) * 32;
      return `  <circle cx="${cx + 6}" cy="${cy - 4}" r="6" fill="${l.color}"/>
  <text x="${cx + 20}" y="${cy}" class="label">${esc(l.name)}</text>
  <text x="${cx + 205}" y="${cy}" class="value" text-anchor="end">${l.pct.toFixed(1).replace(".", ",")}%</text>`;
    })
    .join("\n");
  return frame(
    495,
    240,
    "Linguagens mais usadas",
    `  <clipPath id="bar"><rect x="25" y="55" width="${barW}" height="10" rx="5"/></clipPath>
  <g clip-path="url(#bar)">${bar}</g>
${legend}`,
  );
}

// ---------- card 3: atividade semanal ----------
function activityCard() {
  const weeks = cc.contributionCalendar.weeks.map((w) => ({
    date: w.contributionDays[0].date,
    total: w.contributionDays.reduce((s, d) => s + d.contributionCount, 0),
  }));
  const W = 1000;
  const H = 260;
  const left = 50;
  const right = 25;
  const top = 60;
  const bottom = 50;
  const cw = W - left - right;
  const ch = H - top - bottom;
  const max = Math.max(1, ...weeks.map((w) => w.total));
  const step = cw / Math.max(1, weeks.length - 1);
  const pts = weeks.map((w, i) => [left + i * step, top + ch - (w.total / max) * ch]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L${(left + cw).toFixed(1)},${top + ch} L${left},${top + ch} Z`;

  const grid = [0, 0.5, 1]
    .map((f) => {
      const y = top + ch - f * ch;
      return `  <line x1="${left}" y1="${y}" x2="${left + cw}" y2="${y}" stroke="${THEME.border}" stroke-dasharray="3 4"/>
  <text x="${left - 8}" y="${y + 4}" class="small" text-anchor="end">${Math.round(f * max)}</text>`;
    })
    .join("\n");

  const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  let lastMonth = -1;
  const labels = weeks
    .map((w, i) => {
      const m = Number(w.date.slice(5, 7)) - 1;
      if (m === lastMonth) return "";
      lastMonth = m;
      if (i === 0) return "";
      return `  <text x="${(left + i * step).toFixed(1)}" y="${top + ch + 22}" class="small" text-anchor="middle">${MONTHS[m]}</text>`;
    })
    .filter(Boolean)
    .join("\n");

  return frame(
    W,
    H,
    `Atividade semanal — ${fmt(cc.contributionCalendar.totalContributions)} contribuições nos últimos 12 meses`,
    `  <defs>
    <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${THEME.blue}" stop-opacity="0.45"/>
      <stop offset="1" stop-color="${THEME.green}" stop-opacity="0.05"/>
    </linearGradient>
  </defs>
${grid}
  <path d="${area}" fill="url(#fill)"/>
  <path d="${line}" fill="none" stroke="${THEME.blue}" stroke-width="2.5" stroke-linejoin="round"/>
${labels}`,
  );
}

await mkdir(OUT, { recursive: true });
await writeFile(new URL("stats.svg", OUT), statsCard());
await writeFile(new URL("languages.svg", OUT), langsCard());
await writeFile(new URL("activity.svg", OUT), activityCard());
console.log(
  `Cards gerados: ${cc.contributionCalendar.totalContributions} contribuições, sequência ${current}/${longest}, ${topLangs.length} linguagens (até ${today.date}).`,
);
