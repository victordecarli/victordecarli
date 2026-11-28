// Gera os SVGs do perfil (versões "dark" = terminal e "light" = formulário contínuo).
// Uso: GITHUB_TOKEN=... node scripts/generate.mjs [pasta-de-saída]
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const USER = "victordecarli";
const OUT = process.argv[2] ?? "dist";
const TOKEN = process.env.GITHUB_TOKEN;
const NOT_LANGUAGES = new Set(["HTML", "CSS"]);
const MAX_PROJECTS = 6;

// ---------- tema ----------
const THEMES = {
  dark: { bg: "#0B0F0C", line: "#22302A", ink: "#C9D7CC", dim: "#6B7F71", g: "#39D353", y: "#FEDF00", b: "#2A5BD7", star: "#FFFFFF", band: "#E9F2EC",
    lv: ["#121A15", "#0E4429", "#006D32", "#26A641", "#39D353"], off: "#16211A", paper: false },
  light: { bg: "#FCFCF7", bar: "#E4F1E0", line: "#B9C2B6", ink: "#1D2B21", dim: "#6A766D", g: "#00873E", y: "#FEDF00", b: "#002776", star: "#FFFFFF", band: "#FFFFFF",
    lv: ["#EBEDE6", "#9BE9A8", "#40C463", "#30A14E", "#216E39"], off: "#E4E6DE", paper: true },
};
const FONT = "ui-monospace,SFMono-Regular,'JetBrains Mono',Menlo,Consolas,'Liberation Mono',monospace";
const CW = 0.6; // largura de um caractere monoespaçado, em fração do tamanho da fonte
const LH = 22; // altura de linha; casa com as faixas do formulário contínuo
const LANG_COLORS = { Rust: "#DEA584", PowerShell: "#012456", Python: "#3572A5", Batchfile: "#C1F12E", Shell: "#89E051", TypeScript: "#3178C6",
  PLpgSQL: "#336790", JavaScript: "#F1E05A", Java: "#B07219", Kotlin: "#A97BFF", Swift: "#F05138", Go: "#00ADD8", "C++": "#F34B7D", Nix: "#7E7EFF", Other: "#8B949E" };

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Texto com trechos coloridos. parts: string | [texto, { c, hl, b }]
// Cada trecho é um <text> com textLength fixo: a geometria fica igual em qualquer fonte
// monoespaçada do visitante, então espaços e marca-texto não desalinham.
function text(t, x, y, parts, { size = 13, weight = 400, anchor = "start" } = {}) {
  const list = (Array.isArray(parts) ? parts : [parts]).map((p) => (typeof p === "string" ? [p, {}] : p));
  const cw = size * CW, total = list.reduce((a, [s]) => a + [...s].length, 0) * cw;
  let cx = anchor === "end" ? x - total : anchor === "middle" ? x - total / 2 : x, out = "";
  for (const [s, o] of list) {
    const chars = [...s];
    // Palavra a palavra: SVG descarta espaços repetidos, então cada palavra vai na sua coluna exata.
    const words = [...s.matchAll(/\S+/g)].map((m) => [[...s.slice(0, m.index)].length, m[0]]);
    if (o.hl && t.paper && words.length) {
      const first = words[0][0], [li, lw] = words[words.length - 1], last = li + [...lw].length;
      out += `<rect x="${(cx + first * cw - 2).toFixed(1)}" y="${(y - size * 0.86).toFixed(1)}" width="${((last - first) * cw + 4).toFixed(1)}" height="${(size * 1.18).toFixed(1)}" fill="${t.y}"/>`;
    }
    const fill = o.hl && !t.paper ? t.y : o.c ? (t[o.c] ?? o.c) : t.ink;
    for (const [i, word] of words)
      out += `<text x="${(cx + i * cw).toFixed(1)}" y="${y}" font-size="${size}" font-weight="${o.b ? 800 : weight}" fill="${fill}" textLength="${([...word].length * cw).toFixed(1)}" lengthAdjust="spacingAndGlyphs">${esc(word)}</text>`;
    cx += chars.length * cw;
  }
  return out;
}

// Moldura: janela de terminal (dark) ou folha de formulário contínuo (light)
function frame(t, W, H, title, sheet, body, { torn = false } = {}) {
  let bg;
  if (!t.paper) {
    bg = `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="8" fill="${t.bg}" stroke="${t.line}"/>
      <circle cx="18" cy="18" r="5" fill="#FF5F56"/><circle cx="34" cy="18" r="5" fill="#FFBD2E"/><circle cx="50" cy="18" r="5" fill="#27C93F"/>
      ${text(t, 66, 22, [[title, { c: "dim" }]], { size: 12 })}
      <line x1="0" x2="${W}" y1="36.5" y2="36.5" stroke="${t.line}"/>`;
  } else {
    const SH = torn ? H - 12 : H;
    let bars = "", holes = "";
    for (let y = 36; y < SH; y += 44) bars += `<rect x="26" y="${y}" width="${W - 52}" height="${Math.min(22, SH - y)}" fill="${t.bar}"/>`;
    for (let y = 11; y < SH - 4; y += 22) holes += `<circle cx="13" cy="${y}" r="5" fill="#FFFFFF" stroke="#CFCDBF"/><circle cx="${W - 13}" cy="${y}" r="5" fill="#FFFFFF" stroke="#CFCDBF"/>`;
    let edge = "";
    if (torn) {
      let d = `M0 ${SH}`;
      for (let x = 0; x <= W; x += 14) d += ` L${x} ${SH + (x / 14) % 2 * 10}`;
      edge = `<path d="${d} L${W} ${SH} Z" fill="${t.bg}"/>`;
    }
    bg = `<rect x=".5" y=".5" width="${W - 1}" height="${SH - 1}" fill="${t.bg}" stroke="#D6D4C6"/>${edge}${bars}${holes}
      <line x1="26.5" x2="26.5" y1="0" y2="${SH}" stroke="#DDDACD" stroke-dasharray="3 3"/><line x1="${W - 26.5}" x2="${W - 26.5}" y1="0" y2="${SH}" stroke="#DDDACD" stroke-dasharray="3 3"/>
      <text x="40" y="23" font-size="10.5" letter-spacing="1" fill="${t.dim}">${esc(title.toUpperCase())}</text>
      <text x="${W - 40}" y="23" font-size="10.5" letter-spacing="1" fill="${t.dim}" text-anchor="end">${esc(sheet.toUpperCase())}</text>
      <line x1="34" x2="${W - 34}" y1="33.5" y2="33.5" stroke="${t.line}" stroke-dasharray="4 3"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${FONT}" xml:space="preserve">
<style>.blink{animation:blink 1.05s steps(1) infinite}@keyframes blink{50%{opacity:0}}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>
${bg}${body}</svg>`;
}
const X0 = (t) => (t.paper ? 44 : 24);

// ---------- dados ----------
async function gh(path) {
  const res = await fetch(`https://api.github.com${path}`, { headers: { Accept: "application/vnd.github+json", ...(TOKEN && { Authorization: `Bearer ${TOKEN}` }) } });
  if (!res.ok) throw new Error(`GET ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}
async function graphql(query, variables) {
  if (!TOKEN) throw new Error("GITHUB_TOKEN é obrigatório para ler o calendário de contribuições");
  const res = await fetch("https://api.github.com/graphql", { method: "POST", headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify({ query, variables }) });
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

function languageShare(raw) {
  const entries = Object.entries(raw).filter(([k]) => !NOT_LANGUAGES.has(k));
  const total = entries.reduce((a, [, v]) => a + v, 0);
  const main = [];
  let other = 0;
  for (const [k, v] of entries.sort((a, b) => b[1] - a[1])) {
    const pc = (v / total) * 100;
    if (pc >= 1 && main.length < 3) main.push([k, pc]);
    else other += pc;
  }
  if (other >= 0.05) main.push(["Other", other]);
  return main;
}

async function loadData() {
  const user = await gh(`/users/${USER}`);
  const repos = (await gh(`/users/${USER}/repos?per_page=100&type=owner`))
    .filter((r) => !r.fork && !r.archived && r.name !== USER)
    .sort((a, b) => b.pushed_at.localeCompare(a.pushed_at));
  const projects = [];
  for (const r of repos) {
    if (projects.length === MAX_PROJECTS) break;
    const langs = languageShare(await gh(`/repos/${USER}/${r.name}/languages`));
    if (langs.length) projects.push({ name: r.name, url: r.html_url, description: r.description, langs });
  }
  const { user: cc } = await graphql(`query($login:String!){user(login:$login){contributionsCollection{
    totalCommitContributions totalPullRequestContributions totalIssueContributions
    contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}}}`, { login: USER });
  return { user, projects, lastPushed: repos[0]?.name, contributions: cc.contributionsCollection };
}

function streaks(weeks) {
  const days = weeks.flatMap((w) => w.contributionDays);
  let longest = 0, run = 0;
  for (const d of days) { run = d.contributionCount > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
  let i = days.length - 1, current = 0;
  if (days[i]?.contributionCount === 0) i--; // hoje ainda pode não ter contribuição
  for (; i >= 0 && days[i].contributionCount > 0; i--) current++;
  const weekly = weeks.slice(-12).map((w) => w.contributionDays.reduce((a, d) => a + d.contributionCount, 0));
  return { current, longest, weekly };
}

// ---------- seções ----------
// Bandeira em pixel art 80×56 pela construção oficial (Lei 5.700), em módulos M de uma bandeira
// 20×14: losango a 1,7 M da borda, círculo de raio 3,5 M no centro e faixa entre os arcos de raio
// 8 M e 8,5 M com centro em (8, 14). O verde é um bloco inteiro e parado; só o emblema é pixelado
// e ondula por cima dele.
const FLAG = { w: 420, h: 294, cols: 80, rows: 56 };
const FLAG_COLORS = { green: "#009C3B", yellow: "#FEDF00", blue: "#002776", white: "#FFFFFF" };
// As 27 estrelas em raios do círculo (u para a direita, v para baixo) e o tamanho em M,
// medidos numa referência. A primeira é a Spica (Distrito Federal), a única acima da faixa.
const STARS = [[0.27, -0.39, 0.15], [-0.79, -0.15, 0.15], [0.21, -0.07, 0.05], [-0.41, 0.02, 0.07], [-0.65, 0.16, 0.07],
  [-0.02, 0.16, 0.1], [0.12, 0.21, 0.1], [-0.75, 0.24, 0.15], [-0.17, 0.26, 0.1], [-0.84, 0.31, 0.07], [-0.07, 0.31, 0.07],
  [-0.55, 0.31, 0.07], [0.70, 0.33, 0.15], [0.79, 0.36, 0.07], [-0.02, 0.42, 0.15], [0.75, 0.45, 0.1], [-0.60, 0.45, 0.07],
  [0.65, 0.50, 0.1], [-0.46, 0.52, 0.15], [0.17, 0.54, 0.1], [0.46, 0.54, 0.1], [0.36, 0.59, 0.1], [0.56, 0.59, 0.125],
  [0.27, 0.69, 0.1], [0.46, 0.69, 0.1], [0.46, 0.79, 0.1], [-0.02, 0.79, 0.1]];

function flag(t, x, y) {
  const { w, h, cols, rows } = FLAG, ps = w / cols, M = cols / 20; // pixels por módulo
  const inDisk = (c, r) => Math.hypot((c + 0.5) / M - 10, (r + 0.5) / M - 7) <= 3.5;
  // Cor de cada pixel pela maioria de 3×3 amostras da geometria oficial
  const grid = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => {
    const n = {};
    for (const a of [0.2, 0.5, 0.8]) for (const b of [0.2, 0.5, 0.8]) {
      const X = (c + a) / M, Y = (r + b) / M;
      const k = Math.hypot(X - 10, Y - 7) <= 3.5 ? "blue" : Math.abs(X - 10) / 8.3 + Math.abs(Y - 7) / 5.3 <= 1 ? "yellow" : "green";
      n[k] = (n[k] ?? 0) + 1;
    }
    return Object.entries(n).sort((p, q) => q[1] - p[1])[0][0];
  }));
  // Faixa: 2 px por coluna (0,5 M), a partir da borda de cima oficial (arco de raio 8,5 M em torno de (8, 14))
  const band = grid.map((line) => line.map(() => false));
  for (let c = 0; c < cols; c++) {
    const X = (c + 0.5) / M, dy = 8.5 ** 2 - (X - 8) ** 2;
    if (dy < 0) continue;
    const top = Math.round((14 - Math.sqrt(dy)) * M);
    for (const r of [top, top + 1]) if (r >= 0 && r < rows && inDisk(c, r)) { grid[r][c] = "white"; band[r][c] = true; }
  }
  // Estrelas: as de primeira grandeza viram cruz de 5 px se não houver outra estrela a até
  // 2 px nem a faixa encostada (senão viram mancha); as demais, 1 px.
  const pos = STARS.map(([u, v, r]) => [Math.floor((10 + u * 3.5) * M), Math.floor((7 + v * 3.5) * M), r]);
  const nearBand = (c, row) => [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => band[row + b]?.[c + a]));
  const cross = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [c, row, r] of pos) {
    const crowded = pos.some(([c2, r2]) => (c2 !== c || r2 !== row) && Math.abs(c2 - c) <= 2 && Math.abs(r2 - row) <= 2);
    const pts = r >= 0.15 && !crowded && !cross.some(([dx, dy]) => nearBand(c + dx, row + dy)) ? cross : [[0, 0]];
    for (const [dx, dy] of pts) if (grid[row + dy]?.[c + dx] === "blue") grid[row + dy][c + dx] = "white";
  }
  let body = "";
  for (let c = 0; c < cols; c++) {
    let col = "";
    // agrupa pixels iguais em sequência vertical num só retângulo; o verde fica no bloco de fundo
    for (let r = 0; r < rows; ) {
      let e = r;
      while (e + 1 < rows && grid[e + 1][c] === grid[r][c]) e++;
      if (grid[r][c] !== "green")
        col += `<rect x="${(c * ps).toFixed(2)}" y="${(r * ps).toFixed(2)}" width="${ps.toFixed(2)}" height="${((e - r + 1) * ps).toFixed(2)}" fill="${FLAG_COLORS[grid[r][c]]}"/>`;
      r = e + 1;
    }
    // delay negativo: todas as colunas já começam em movimento
    if (col) body += `<g style="animation:onda 2.4s steps(1,end) ${(-2.4 + c * 0.1).toFixed(2)}s infinite">${col}</g>`;
  }
  return `<style>
    @keyframes onda{0%{transform:translateY(0)}25%{transform:translateY(-${ps.toFixed(2)}px)}50%{transform:translateY(0)}75%{transform:translateY(${ps.toFixed(2)}px)}}
    </style>
    <g transform="translate(${x} ${y})" shape-rendering="crispEdges"><rect width="${w}" height="${h}" fill="${FLAG_COLORS.green}"/>${body}</g>`;
}

function header(t, d) {
  const W = 900, H = 36 + 24 + FLAG.h + 36, x0 = X0(t), y0 = 36, rx = x0 + FLAG.w + 32;
  const date = new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "2-digit", month: "short", year: "numeric", timeZone: "America/Sao_Paulo" })
    .format(new Date()).replace(/\./g, "").replace(/,/g, "").replace(/ de /g, " ");
  let chips = "", cx = rx;
  for (const c of ["react", "angular", "typescript", "node", "rust"]) {
    const w = c.length * 12 * CW + 16;
    chips += `<rect x="${cx}" y="${y0 + 250}" width="${w}" height="22" rx="${t.paper ? 0 : 4}" fill="none" stroke="${t.paper ? t.ink : t.line}"/>${text(t, cx + 8, y0 + 265, c, { size: 12 })}`;
    cx += w + 6;
  }
  const body = `${flag(t, x0, y0 + 24)}
    ${text(t, x0 + FLAG.w / 2, y0 + 24 + FLAG.h + 18, [[`bandeira.png: PNG image data, ${FLAG.cols} x ${FLAG.rows}, 8-bit colormap`, { c: "dim" }]], { size: 12, anchor: "middle" })}
    ${text(t, rx, y0 + 44, [[`Last login: ${date} from Brasil`, { c: "dim" }]])}
    ${text(t, rx, y0 + 66, [["$ ", { c: "g" }], "ssh visitante@victordecarli ", ["... ", { c: "dim" }], ["conectado", { c: "g" }]])}
    ${text(t, rx, y0 + 134, "victor", { size: 52, weight: 800 })}
    <text x="${rx}" y="${y0 + 190}" font-size="52" font-weight="800" fill="${t.ink}">de carli<tspan class="blink" fill="${t.paper ? t.g : t.y}">_</tspan></text>
    ${text(t, rx, y0 + 228, ["desenvolvedor fullstack ", ["· ", { c: "dim" }], ["brasil", { hl: true }]], { size: 14 })}
    ${chips}`;
  return frame(t, W, H, "ssh visitante@victordecarli", "folha 01 · sessão", body);
}

function sobre(t, d) {
  const W = 900, x0 = X0(t), y = (i) => 36 + 26 + i * LH;
  const meter = (i, label, pct, color) => {
    let cells = "";
    const on = Math.round((pct / 100) * 30);
    for (let k = 0; k < 30; k++) cells += `<rect x="${x0 + 64 + k * 10}" y="${y(i) - 10}" width="8" height="12" fill="${k < on ? color : t.off}"/>`;
    return text(t, x0, y(i), [[label, { c: "g" }]]) + cells + text(t, x0 + 372, y(i), `${pct}%`);
  };
  const ix = 480, since = new Date(d.user.created_at).toLocaleDateString("pt-BR", { month: "short", year: "numeric" }).replace(/\./g, "").replace(" de ", " ");
  const info = [
    ["Usuário:", "victor de carli"], ["Uptime:", `desde ${since} no GitHub`], ["Tarefas:", `${d.user.public_repos} repositórios públicos`],
  ].map(([k, v], i) => text(t, ix, y(i), [[k.padEnd(14), { c: "dim" }], v])).join("");
  const running = text(t, ix, y(3), [["Em execução:".padEnd(14), { c: "dim" }], [d.lastPushed, { hl: true }]]);
  const hy = y(5);
  const head = t.paper
    ? `<line x1="${x0}" x2="${W - x0}" y1="${hy + 6}" y2="${hy + 6}" stroke="${t.ink}"/>`
    : `<rect x="${x0 - 6}" y="${hy - 15}" width="${W - 2 * x0 + 12}" height="21" fill="${t.g}"/>`;
  const hc = t.paper ? "ink" : "#07140B";
  const cols = (i, pid, user, cpu, cmd, o = {}) =>
    text(t, x0 + 40, y(i), [[pid, { ...o, hl: false }]], { anchor: "end" }) + text(t, x0 + 64, y(i), [[user, { ...o, hl: false }]]) + text(t, x0 + 190, y(i), [[cpu, { ...o, hl: false }]], { anchor: "end" }) + text(t, x0 + 214, y(i), [[cmd, o]]);
  const procs = [["2021", "38.0", "react --typescript", true], ["2022", "24.0", "angular --strict"], ["2025", "18.0", "node --with mongodb"], ["2026", "12.0", "rust --release"], ["0042", "8.0", "git push --daily"]];
  const body = `${meter(0, "front", 62, t.g)}${meter(1, "back", 24, t.g)}${meter(2, "tools", 14, t.paper ? t.ink : t.y)}${info}${running}
    ${head}${cols(5, "PID", "USER", "%CPU", "COMMAND", { c: hc, b: true })}
    ${procs.map(([pid, cpu, cmd, hl], i) => cols(6 + i, pid, "victor", cpu, cmd, { hl })).join("")}
    ${text(t, x0, y(12), [["F1 ajuda  F5 árvore  F9 contratar  F10 sair", { c: "dim" }]], { size: 12 })}`;
  return frame(t, W, y(12) + 22, "htop — victor", "folha 02 · processos", body);
}

const STACK = [
  ["front", ["react", "angular", "redux", "vite"], "Interfaces web", [["react", "componentes e hooks"], ["angular", "apps corporativos"], ["redux", "estado global"], ["vite", "build e dev server"]]],
  ["lang", ["typescript", "javascript", "rust", "java"], "Linguagens", [["typescript", "usado em QueflowIA · portfolio · Fitapp"], ["javascript", "usado em dashboardpedidos · portfolio"], ["rust", "usado em Vice-clean-NVIDIA"], ["java", "usado em Tamagotchi-java"]]],
  ["back", ["node", "mongodb"], "API e dados", [["node", "APIs e scripts"], ["mongodb", "banco de documentos"]]],
  ["tools", ["git", "github", "vscode", "shell"], "Ferramentas", [["shell", "usado em project-init-script"], ["git", "versionamento"], ["github", "código e CI"], ["vscode", "editor"]]],
];
function stack(t) {
  const W = 900, x0 = X0(t), y = (i) => 36 + 26 + i * LH, px = 474, period = STACK.length * 2.6;
  const line = (i, [dir, items], dark = false) => {
    const c = dark ? "#0B0F0C" : undefined;
    return text(t, x0, y(i + 1), [[i === STACK.length - 1 ? "└── " : "├── ", { c: c ?? "dim" }], [(dir + "/").padEnd(9), { c: c ?? "g" }], [items.join("  "), { c: c ?? "ink" }]]);
  };
  const total = STACK.reduce((a, s) => a + s[1].length, 0);
  let states = "";
  STACK.forEach((s, i) => {
    const [dir, items, title, rows] = s;
    const w = (4 + 9 + items.join("  ").length) * 13 * CW + 12;
    const preview = text(t, px, y(0), [[`preview · ~/stack/${dir}/`, { c: "dim" }]], { size: 12 }) +
      text(t, px, y(1), [[title, { hl: true }]], { size: 15, weight: 800 }) +
      rows.map(([k, v], r) => text(t, px, y(2 + r), [[k.padEnd(12), { c: "g" }], v], { size: 12.5 })).join("") +
      text(t, px, y(6.4), [[`${i + 1}/${STACK.length}`, { c: "dim" }]], { size: 11.5 }) +
      text(t, W - x0, y(6.4), [["↑↓ navegar · enter abrir", { c: "dim" }]], { size: 11.5, anchor: "end" });
    states += `<g style="opacity:0;animation:cyc ${period}s linear ${(i * 2.6 - period).toFixed(1)}s infinite">
      <rect x="${x0 - 6}" y="${y(i + 1) - 15}" width="${w}" height="21" rx="3" fill="${t.y}"/>${line(i, s, true)}${preview}</g>`;
  });
  const body = `<style>@keyframes cyc{0%,24.9%{opacity:1}25%,100%{opacity:0}}</style>
    ${text(t, x0, y(0), [["~/stack", { c: "g" }]])}${STACK.map((s, i) => line(i, s)).join("")}
    ${text(t, x0, y(6), [[`${STACK.length} diretórios, ${total} itens`, { c: "dim" }]])}
    <line x1="450" x2="450" y1="52" y2="${y(6.4) + 6}" stroke="${t.line}"${t.paper ? ' stroke-dasharray="4 3"' : ""}/>
    <line x1="${px}" x2="${W - x0}" y1="${y(5.6)}" y2="${y(5.6)}" stroke="${t.line}"${t.paper ? ' stroke-dasharray="4 3"' : ""}/>
    ${states}`;
  return frame(t, W, y(6.4) + 22, "tree ~/stack", "folha 03 · stack", body);
}

function wrap(s, max, lines) {
  const words = s.split(/\s+/), out = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > max) { out.push(cur); cur = w; } else cur = (cur + " " + w).trim();
  }
  out.push(cur);
  if (out.length > lines) { out.length = lines; out[lines - 1] = out[lines - 1].slice(0, max - 1).trimEnd() + "…"; }
  return out;
}
function card(t, p, i) {
  const W = 440, H = 210, x0 = X0(t), inner = W - 2 * x0;
  const desc = p.description ?? "Sem descrição no repositório.";
  const lines = wrap(desc, Math.floor(inner / (12.5 * CW)), 2);
  const by = H - 66;
  let bx = x0, bar = "";
  p.langs.forEach(([k, pc], j) => {
    const w = (inner - (p.langs.length - 1) * (t.paper ? 0 : 2)) * (pc / 100);
    bar += `<rect x="${bx.toFixed(1)}" y="${by}" width="${Math.max(w, 1).toFixed(1)}" height="8" fill="${LANG_COLORS[k] ?? LANG_COLORS.Other}"/>`;
    if (t.paper && j > 0) bar += `<line x1="${bx.toFixed(1)}" x2="${bx.toFixed(1)}" y1="${by}" y2="${by + 8}" stroke="${t.ink}"/>`;
    bx += w + (t.paper ? 0 : 2);
  });
  const clip = t.paper ? `<rect x="${x0}" y="${by}" width="${inner}" height="8" fill="none" stroke="${t.ink}"/>`
    : `<clipPath id="bar"><rect x="${x0}" y="${by}" width="${inner}" height="8" rx="4"/></clipPath>`;
  const legend = p.langs.map(([k, pc], j) => {
    const lx = x0 + (j % 2) * (inner / 2), ly = H - 34 + Math.floor(j / 2) * 18;
    return `<circle cx="${lx + 4}" cy="${ly - 4}" r="4.5" fill="${LANG_COLORS[k] ?? LANG_COLORS.Other}"${t.paper ? ` stroke="${t.ink}"` : ""}/>` +
      text(t, lx + 14, ly, [[k, { b: true }], [` ${pc.toFixed(1)}%`, { c: "dim" }]], { size: 12 });
  }).join("");
  const body = `${text(t, x0, 36 + 40, [[p.name, { b: true }], [".", { c: t.paper ? "g" : "y", b: true }]], { size: 22, weight: 800 })}
    ${lines.map((l, k) => text(t, x0, 36 + 68 + k * 19, [[l, { c: p.description ? "ink" : "dim" }]], { size: 12.5 })).join("")}
    ${clip}<g${t.paper ? "" : ' clip-path="url(#bar)"'}>${bar}</g>${legend}`;
  return frame(t, W, H, `~/projects/${p.name}`, `ficha ${String(i + 1).padStart(2, "0")}`, body);
}

function atividade(t, d) {
  const W = 900, x0 = X0(t), y = (i) => 36 + 26 + i * LH, c = d.contributions, s = streaks(c.contributionCalendar.weeks);
  const row = (i, label, value, hl) => text(t, x0, y(i), [[(label + " ").padEnd(21, "."), { c: "dim" }], " ", [String(value), { hl }]]);
  const max = Math.max(1, ...s.weekly);
  const spark = s.weekly.map((v, k) => {
    const h = Math.max(2, Math.round((v / max) * 16));
    return `<rect x="${x0 + 290 + k * 11}" y="${y(2) - h + 2}" width="8" height="${h}" fill="${v === max ? (t.paper ? t.ink : t.y) : t.g}"/>`;
  }).join("");
  const body = `${text(t, x0, y(0), [["$ ", { c: "g" }], `gh stats --user ${USER} --ultimos 12 meses`])}
    ${row(2, "contribuições", c.contributionCalendar.totalContributions, true)}${spark}${text(t, x0 + 290 + 12 * 11 + 8, y(2), [["12 sem.", { c: "dim" }]], { size: 12 })}
    ${row(3, "commits", c.totalCommitContributions)}${row(4, "pull requests", c.totalPullRequestContributions)}${row(5, "issues", c.totalIssueContributions)}
    ${row(6, "sequência atual", `${s.current} dia${s.current === 1 ? "" : "s"}`, true)}${row(7, "maior sequência", `${s.longest} dias`)}`;
  return frame(t, W, y(7) + 22, "gh stats", "folha 05 · atividade", body);
}

function footer(t) {
  const W = 900, x0 = X0(t), y = (i) => 36 + 26 + i * LH, H = y(5) + 22 + (t.paper ? 12 : 0);
  const lines = [
    [["$ ", { c: "g" }], "exit"], ["logout"], [["sessão: 7 comandos · 0 erros", { c: "dim" }]],
    ["Connection to ", ["victordecarli", { hl: true }], " closed."], [""],
    [["[processo concluído] obrigado pela visita · feito no Brasil", { c: "dim" }]],
  ].map((l, i) => text(t, x0, y(i), l)).join("");
  if (t.paper) return frame(t, W, H, "exit", "folha 07 · fim", lines, { torn: true });
  const cy = (36 + H) / 2;
  const body = `<style>
    .scr{transform-origin:${W / 2}px ${cy}px;animation:off 12s cubic-bezier(.7,0,.3,1) infinite}
    @keyframes off{0%,58%{transform:scale(1,1);opacity:1}63%{transform:scale(1,.012);opacity:1}67%,92%{transform:scale(0,.012);opacity:0}95%{transform:scale(1,.012);opacity:1}98%,100%{transform:scale(1,1);opacity:1}}
    .dot{opacity:0;animation:dot 12s ease-out infinite}
    @keyframes dot{0%,66%{opacity:0}67%{opacity:1}74%,100%{opacity:0}}</style>
    <g class="scr">${lines}</g><circle class="dot" cx="${W / 2}" cy="${cy}" r="4" fill="#E9FFEF"/><circle class="dot" cx="${W / 2}" cy="${cy}" r="14" fill="${t.g}" fill-opacity=".25"/>`;
  return frame(t, W, H, "exit", "", body);
}

// ---------- main ----------
const data = await loadData();
await mkdir(OUT, { recursive: true });
const files = {};
for (const [mode, t] of Object.entries(THEMES)) {
  files[`header-${mode}.svg`] = header(t, data);
  files[`sobre-${mode}.svg`] = sobre(t, data);
  files[`stack-${mode}.svg`] = stack(t);
  files[`atividade-${mode}.svg`] = atividade(t, data);
  files[`footer-${mode}.svg`] = footer(t);
  data.projects.forEach((p, i) => (files[`projeto-${i + 1}-${mode}.svg`] = card(t, p, i)));
}
await Promise.all(Object.entries(files).map(([name, svg]) => writeFile(join(OUT, name), svg)));

// Reescreve no README os links dos cards, que seguem a ordem dos pushes
const README = "README.md";
const BASE = `https://raw.githubusercontent.com/${USER}/${USER}/output`;
const readme = await readFile(README, "utf8");
const cards = data.projects.map((p, i) => `<a href="${p.url}"><picture><source media="(prefers-color-scheme: dark)" srcset="${BASE}/projeto-${i + 1}-dark.svg"><img alt="${esc(p.name)}" src="${BASE}/projeto-${i + 1}-light.svg" width="49%"></picture></a>`);
const rows = [];
for (let i = 0; i < cards.length; i += 2) rows.push(`<p align="center">\n  ${cards.slice(i, i + 2).join("\n  ")}\n</p>`);
const updated = readme.replace(/(<!-- projetos:start -->)[\s\S]*?(<!-- projetos:end -->)/, `$1\n${rows.join("\n")}\n$2`);
if (updated !== readme) await writeFile(README, updated);
console.log(`${Object.keys(files).length} SVGs em ${OUT}/ · projetos: ${data.projects.map((p) => p.name).join(", ")}`);
