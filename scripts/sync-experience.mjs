// Atualiza a seção "Experiência profissional" do README a partir do
// experiences.json do portfólio (RenatoBonettiNeto.github.io).
//
// Uso: node scripts/sync-experience.mjs [caminho-ou-url-do-json]

import { readFile, writeFile } from "node:fs/promises";

const SOURCE =
  process.argv[2] ??
  "https://raw.githubusercontent.com/RenatoBonettiNeto/RenatoBonettiNeto.github.io/main/public/data/experiences.json";
const README = new URL("../README.md", import.meta.url);
const START = "<!-- EXPERIENCE:START -->";
const END = "<!-- EXPERIENCE:END -->";

// Empresas que aparecem em cartão com logo. As demais vão para a lista recolhida.
const LOGOS = {
  "Neo Sistemas": { src: "assets/neo-sistemas.png", width: 110 },
  "MKM Internet Solution Provider": { src: "assets/mkm-internet.png", width: 80 },
};

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const month = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTHS[m - 1]}/${y}`;
};
const year = (ym) => ym.slice(0, 4);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function periodBadge(exp) {
  const text = `${month(exp.startDate)} → ${exp.current ? "hoje" : month(exp.endDate)}`;
  const label = encodeURIComponent(text).replace(/-/g, "--");
  const color = exp.current ? "0a74ff" : "5a6b8c";
  return `<img src="https://img.shields.io/badge/${label}-${color}?style=flat-square" alt="${text}"/>`;
}

function description(exp) {
  const sentences = exp.description
    .split(/(?<=\.)\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (exp.current && sentences.length > 2) {
    const [lead, ...rest] = sentences;
    return `${esc(lead)}\n      <ul>\n${rest.map((s) => `        <li>${esc(s)}</li>`).join("\n")}\n      </ul>`;
  }
  return `${esc(sentences.join(" "))}<br><br>`;
}

function card(exp) {
  const logo = LOGOS[exp.company];
  const now = exp.current
    ? ' &nbsp;<img src="https://img.shields.io/badge/atual-45ba63?style=flat-square" alt="atual"/>'
    : "";
  const tags = exp.technologies.map((t) => `<code>${esc(t)}</code>`).join(" ");
  return `  <tr>
    <td width="150" align="center" valign="middle">
      <img src="${logo.src}" width="${logo.width}" alt="${esc(exp.company)}"/><br><br>
      ${periodBadge(exp)}
    </td>
    <td valign="top">
      <h3>${esc(exp.position)}${now}</h3>
      <b>🏢 ${esc(exp.company)}</b><br><br>
      ${description(exp)}
      ${tags}
    </td>
  </tr>`;
}

function render(experiences) {
  const visible = experiences.filter((e) => e.visible !== false).sort((a, b) => a.order - b.order);
  const cards = visible.filter((e) => LOGOS[e.company]);
  const others = visible.filter((e) => !LOGOS[e.company]);

  let out = `<table>\n${cards.map(card).join("\n")}\n</table>\n`;

  if (others.length) {
    const from = Math.min(...others.map((e) => +year(e.startDate)));
    const to = Math.max(...others.map((e) => +year(e.endDate ?? e.startDate)));
    const rows = others
      .map((e) => `| ${month(e.startDate)} – ${e.current ? "hoje" : month(e.endDate)} | ${e.position} | ${e.company} |`)
      .join("\n");
    out += `
<details>
<summary><b>🏭 Experiências anteriores na indústria (${from} – ${to})</b></summary>
<br>

| Período | Cargo | Empresa |
|---|---|---|
${rows}

</details>
`;
  }
  return out;
}

const raw = /^https?:/.test(SOURCE) ? await (await fetch(SOURCE)).text() : await readFile(SOURCE, "utf8");
const experiences = JSON.parse(raw);
const readme = await readFile(README, "utf8");

const a = readme.indexOf(START);
const b = readme.indexOf(END);
if (a < 0 || b < a) throw new Error(`Marcadores ${START} / ${END} não encontrados no README`);

const updated = `${readme.slice(0, a + START.length)}\n${render(experiences)}${readme.slice(b)}`;
if (updated === readme) {
  console.log("Experiência já está atualizada.");
} else {
  await writeFile(README, updated);
  console.log("README atualizado com a experiência do portfólio.");
}
