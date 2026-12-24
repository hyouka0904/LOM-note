#!/usr/bin/env node
// 用法：node tools/import-wiki.mjs <LoM-wiki 路徑>
//
// 讀原 wiki（Mr-Smilin/LoM-wiki）的 docs/event/simple/*.md，輸出：
//   src/data/events/<id>.json   每個事件的完整資料（原文 HTML、流程圖）
//   src/data/events.json        事件索引（標題、時間、所屬路線段落）
//   src/data/characters.json    人物（docs/people/characters/*.md）
//   src/data/wiki/              參考條目（稱號、陣營、系統、結局…），見 tools/lib/wikipages.mjs
//   src/data/source.json        來源 commit 與匯入時間
//   tools/import-report.md      流程圖解析不到的事件（人工處理用）
//
// 事件屬於哪條路線：依原 wiki 的「主支線簡易表格」分欄（見 tools/lib/routes.mjs）。

import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  parseFilename, parseFrontmatter, splitBody, parseTable, parseSections,
  toRich, buildGraph, stageGraph, makeLinker,
} from './lib/wiki.mjs';
import { assignSegments, routeColumns } from './lib/routes.mjs';
import { parsePursuit } from './lib/pursuit.mjs';
import { fixAnchors } from './lib/anchors.mjs';
import { buildScriptGraph, hasScriptStyle } from './lib/script.mjs';
import { parsePerson, parsePeopleIndex } from './lib/people.mjs';
import { HUB, collectPaths, importPage, fileOf, resolveIncludes } from './lib/wikipages.mjs';
import { collectGates } from './lib/gates.mjs';
import { parseWindow } from './lib/timewin.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = '/LOM-note/';
const WIKI_BASE = 'https://smilin.net/LoM-wiki';

const [wikiDir] = process.argv.slice(2);
if (!wikiDir) {
  console.error('用法：node tools/import-wiki.mjs <LoM-wiki 路徑>');
  process.exit(1);
}

const simpleDir = join(wikiDir, 'docs/event/simple');
const files = readdirSync(simpleDir).filter((f) => f.endsWith('.md') && !/old\.md$/.test(f)).sort();
const metas = files.map(parseFilename).filter(Boolean);
// 原 wiki 沒有、依遊戲解包資料（1.0.6001.4）補寫的事件：tools/game-events/*.md，格式同 wiki 簡易事件表
const gameDir = join(ROOT, 'tools/game-events');
for (const f of readdirSync(gameDir).filter((f) => f.endsWith('.md')).sort()) {
  const m = parseFilename(f);
  if (!m) throw new Error(`game-events 檔名不合格式：${f}`);
  if (files.includes(f)) throw new Error(`game-events 與 wiki 重複：${f}`);
  metas.push({ ...m, dir: gameDir });
}
const ids = new Set(metas.map((m) => m.id));
// 原 wiki 的劇情攻略只有這幾篇在本站時間線找不到對應事件，收成事件補缺口；其餘劇情攻略的內容本站事件已涵蓋，不重複收
const GAP_GUIDES = {
  '3-08-1-四師兄遠遊經商': ['m3'],
  '4-01-2-唐門圍攻戰': ['e2'],
  '4-02-2-東西武林盟會戰': ['e1'],
  '4-02-2-飛俠歸來': ['e1'],
};
for (const id of Object.keys(GAP_GUIDES)) ids.add(id);
// 其餘劇情攻略已由本站事件涵蓋：連到對應的事件
const COVERED_GUIDES = {
  '3-08-2-武林大會': '3-10-2-武林大會',
  '3-10-2-客棧歸途': '3-10-2-啟程返家',
  '3-12-1-眾人的決策': '3-12-1-武林盟對策',
};
// 與遊戲資料（解包 1.0.6001.4）比對後確認 wiki 寫錯的觸發條件：依遊戲資料改寫
const CONDITION_FIXES = {
  // 遊戲 S0022_01「出公差」：固定一年九月中旬觸發，沒有好感條件；wiki 這格誤抄了「下山買牛」（四師兄好感≥15）的條件
  '1-09-2-四師兄抓公差': { from: '四師兄好感5以上自動觸發<br>最快第一年四月下旬觸發', to: '第一年九月中旬自動觸發（遊戲資料無好感條件）' },
};
// [[標題]] 的對照：人物頁連到本站，其他頁連到原 wiki
const charDir = join(wikiDir, 'docs/people/characters');
const personFiles = readdirSync(charDir)
  .filter((f) => f.endsWith('.md') && f !== 'index.md')
  .map((f) => ({ id: f.replace(/\.md$/, ''), src: readFileSync(join(charDir, f), 'utf8') }))
  .filter((f) => (parseFrontmatter(f.src).data.tags ?? []).includes('人物'));
const personByName = new Map();
for (const f of personFiles) {
  const title = String(parseFrontmatter(f.src).data.title ?? '').trim();
  for (const n of [title, ...title.split('/')]) if (n && !personByName.has(n)) personByName.set(n, f.id);
}
const wikiTitles = new Map();
const walk = (dir, rel) => {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    if (ent.isDirectory()) { if (!/^(en|ja|public|develop)$/.test(ent.name)) walk(join(dir, ent.name), `${rel}/${ent.name}`); continue; }
    if (!ent.name.endsWith('.md')) continue;
    const t = String(parseFrontmatter(readFileSync(join(dir, ent.name), 'utf8')).data.title ?? '').trim();
    const path = `${rel}/${ent.name.replace(/\.md$/, '').replace(/^index$/, '')}`;
    if (t && !wikiTitles.has(t)) wikiTitles.set(t, path);
  }
};
walk(join(wikiDir, 'docs'), '');
const docsDir = join(wikiDir, 'docs');
// 沒有內文的頁面（只有標題）不收；內文只有 <!--@include--> 的頁面先展開再判斷
const wikiPaths = new Set(
  collectPaths(docsDir).filter((p) =>
    resolveIncludes(readFileSync(fileOf(docsDir, p), 'utf8'), fileOf(docsDir, p), docsDir).replace(/^---\n[\s\S]*?\n---/, '').replace(/<!--[\s\S]*?-->|^#\s.*$/gm, '').trim(),
  ),
);
const wikiUrl = (p) => `${BASE}wiki/${p}/`;
// 原 wiki 的事件列表由本站的事件（依時間）取代；劇情攻略不收，連回原 wiki
const localOf = (rel) => {
  if (rel === 'event/story-simple-table') return `${BASE}events/`;
  const gap = /^event\/detailed_description\/(.+)$/.exec(rel);
  if (gap && GAP_GUIDES[gap[1]]) return `${BASE}events/${encodeURIComponent(gap[1])}/`;
  if (gap && COVERED_GUIDES[gap[1]]) return `${BASE}events/${encodeURIComponent(COVERED_GUIDES[gap[1]])}/`;
  return wikiPaths.has(rel) ? wikiUrl(rel) : null;
};
const link = makeLinker({
  wikiBase: WIKI_BASE,
  resolveEvent: (id) => (ids.has(id) ? `${BASE}events/${encodeURIComponent(id)}/` : null),
  resolveTitle: (t) => {
    if (personByName.has(t)) return `${BASE}characters/${personByName.get(t)}/`;
    if (ids.has(t)) return `${BASE}events/${encodeURIComponent(t)}/`;
    const [title, hash] = t.split('#');
    if (personByName.has(title)) return `${BASE}characters/${personByName.get(title)}/`;
    const p = wikiTitles.get(title);
    if (!p) return null;
    const rel = p.replace(/^\/+/, '').replace(/\/$/, '');
    const local = localOf(rel);
    if (local) return local.includes('#') ? local : local + (hash ? `#${hash}` : '');
    return WIKI_BASE + p + (hash ? `#${hash}` : '');
  },
  resolvePath: (p) => {
    const ev = /^event\/simple\/(.+)$/.exec(p);
    if (ev && ids.has(ev[1])) return `${BASE}events/${encodeURIComponent(ev[1])}/`;
    const ch = /^people\/characters\/([^/]+)$/.exec(p);
    if (ch && personFiles.some((f) => f.id === ch[1])) return `${BASE}characters/${ch[1]}/`;
    if (p === 'people/characters') return `${BASE}characters/`;
    return localOf(p);
  },
});

const COLS = {
  階段名稱: 'name', 事件名稱: 'name', 設施名稱: 'name',
  觸發條件: 'condition', 事件內容: 'content', 備註: 'notes',
};

// ---------- 路線分欄 ----------
const routeCols = routeColumns(readFileSync(join(wikiDir, 'docs/event/story-simple-table.md'), 'utf8'));

const routes = JSON.parse(readFileSync(join(ROOT, 'src/data/routes.json'), 'utf8'));

// ---------- 轉換 ----------
const outDir = join(ROOT, 'src/data/events');
if (existsSync(outDir)) rmSync(outDir, { recursive: true });
mkdirSync(outDir, { recursive: true });

const index = [];
const events = [];
const report = { noGraph: [], noTable: [], unrouted: [], rowsNoGraph: [], rows: 0 };

for (const meta of metas) {
  const src = readFileSync(join(meta.dir ?? simpleDir, `${meta.id}.md`), 'utf8');
  const { data, body } = parseFrontmatter(src);
  const sections = [];
  const tables = [];
  const allLinks = [];
  for (const part of splitBody(body)) {
    if (part.kind === 'md') {
      for (const s of parseSections(part.src)) {
        const rich = toRich(s.src, link);
        allLinks.push(...rich.links);
        // 原 wiki 的「::: warning … :::」提示框
        const html = rich.html.replace(/:::\s*(?:warning|tip|info|danger|details)?([^<]*)<br>([\s\S]*?)(?:<br>)?:::/g, (_, title, body) =>
          `<span class="callout">${title.trim() ? `<b>${title.trim()}</b><br>` : ''}${body}</span>`);
        if (html || s.heading) sections.push({ heading: s.heading, html });
      }
    } else {
      if (!sections.some((x) => x.rows)) sections.push({ heading: null, html: '', rows: true }); // 表格放在原文的位置
      const t = parseTable(part.src);
      const keys = t.headers.map((h) => COLS[h] ?? null);
      const rows = t.rows.map((r) => {
        const row = { extra: [] };
        let links = [];
        r.cells.forEach((cell, i) => {
          const key = keys[i];
          const rich = toRich(cell, link);
          if (key === 'name') {
            row.name = rich.lines.map((l) => l.text).join(' ').trim();
            row.anchor = r.id ?? row.name;
          } else if (key === 'content') {
            row.content = rich.html;
            // 有腳本式寫法（標題 + 清單）的格子用 buildScriptGraph（裡面的「A → B」段落仍交給 buildGraph）；
            // 只有「A → B」寫法的沿用 buildGraph。哪一個沒連線就改用另一個。
            const arrow = buildGraph(rich.lines);
            const script = hasScriptStyle(rich.lines) || !arrow.edges.length ? buildScriptGraph(rich.lines, rich.links) : null;
            row.graph = script && script.edges.length ? script : arrow;
            links = rich.links;
            allLinks.push(...rich.links);
          } else if (key) {
            row[key] = rich.html;
            if (key === 'condition') row._cond = rich.lines.map((l) => l.text).join('\n');
          } else if (rich.html) {
            row.extra.push({ label: t.headers[i] ?? '', html: rich.html });
          }
        });
        if (!row.extra.length) delete row.extra;
        row._links = links;
        return row;
      });
      tables.push(rows);
    }
  }

  const rows = tables.flat();
  const fix = CONDITION_FIXES[meta.id];
  if (fix) {
    const hit = rows.find((r) => r.condition?.includes(fix.from));
    if (!hit) throw new Error(`CONDITION_FIXES: ${meta.id} 找不到「${fix.from}」`);
    hit.condition = hit.condition.replace(fix.from, fix.to);
  }
  const named = rows.filter((r) => r.name);
  const stageEdges = named.length > 1 ? stageGraph(named.map((r) => ({ name: r.name, anchor: r.anchor, links: r._links, condition: r._cond }))) : [];
  rows.forEach((r) => { delete r._links; delete r._cond; });

  const graphEdges = rows.reduce((n, r) => n + (r.graph?.edges.length ?? 0), 0);
  if (!rows.length) report.noTable.push(meta.id);
  else if (!graphEdges && !stageEdges.length) report.noGraph.push(meta.id);
  for (const r of rows) {
    report.rows++;
    if (r.graph?.edges.length) continue;
    const text = (r.content ?? '').replace(/<br>/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    const why = !text ? '空白' : /^請見/.test(text) ? '指向其他條目' : '只有一個步驟或寫法認不出';
    report.rowsNoGraph.push(`${meta.id}｜${r.name ?? '（無名稱）'}｜${why}｜${text.slice(0, 40)}`);
  }

  const cols = routeCols.get(meta.id);
  const segments = meta.dir ? (data.segments ?? []) : assignSegments(meta, cols, routes);
  const prefix = `${BASE}events/`;
  const children = allLinks
    .filter((l) => l.href.startsWith(prefix))
    .map((l) => decodeURIComponent(l.href.slice(prefix.length).replace(/\/.*$/, '')));

  const event = {
    id: meta.id,
    title: data.title ?? meta.title,
    time: meta.time,
    segments,
    sections,
    rows,
    stageEdges,
    source: meta.dir ? `game/${data.game}` : `docs/event/simple/${meta.id}.md`,
  };
  events.push({ event, meta, children, stages: named.length, hasGraph: graphEdges > 0 || stageEdges.length > 0 });
}

// 簡易表格沒列的事件（多半是系列事件的子事件）：繼承連到它的上層事件的路線
const byId = new Map(events.map((e) => [e.event.id, e]));
for (let pass = 0; pass < 3; pass++) {
  const parents = new Map();
  for (const e of events) {
    if (!e.event.segments.length) continue;
    for (const c of e.children) (parents.get(c) ?? parents.set(c, new Set()).get(c)).add(e.event.id);
  }
  let changed = false;
  for (const e of events) {
    if (e.event.segments.length || !e.meta.time || !parents.has(e.event.id)) continue;
    const inherited = new Set([...parents.get(e.event.id)].flatMap((p) => byId.get(p).event.segments));
    const segs = assignSegments(e.meta, { inter: inherited, union: inherited }, routes);
    if (segs.length) {
      e.event.segments = segs;
      changed = true;
    }
  }
  if (!changed) break;
}

// 補缺口的劇情攻略：整篇照 wiki 頁面的方式轉換
for (const [id, segments] of Object.entries(GAP_GUIDES)) {
  const meta = parseFilename(`${id}.md`);
  const page = await importPage(docsDir, `event/detailed_description/${id}`, link);
  if (!page) throw new Error(`找不到劇情攻略 ${id}`);
  const html = page.html.replace(/^\s*<h1[^>]*>[\s\S]*?<\/h1>/, '');
  const body = html.replace(/<p><strong>類別<\/strong>：[^<]*<\/p>\s*/, '');
  const event = {
    id, title: page.title, time: meta.time, segments,
    sections: [{ heading: null, html: body, wiki: true }],
    rows: [], stageEdges: [],
    source: `docs/event/detailed_description/${id}.md`,
  };
  events.push({ event, meta, children: [], stages: 0, hasGraph: false });
}

const gameWindows = existsSync(join(ROOT, 'src/data/windows.json')) ? JSON.parse(readFileSync(join(ROOT, 'src/data/windows.json'), 'utf8')) : {};
const plainText = (html) => String(html).replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/^\s*•\s*/, '').trim();
for (const { event, meta, stages, hasGraph } of events) {
  if (meta.time && !event.segments.length) {
    const cols = routeCols.get(meta.id);
    report.unrouted.push(`${meta.id}（${cols ? [...cols.union].join('、') : '簡易表格沒有'}）`);
  }
  writeFileSync(join(outDir, `${meta.id}.json`), JSON.stringify(event) + '\n');
  // 可觸發時間：原 wiki「事件時間」段落，與遊戲解包資料（tools/game-windows.mjs 產生）
  const note = event.sections.find((x) => x.heading === '事件時間');
  const timeNote = note ? plainText(note.html) : null;
  const wiki = timeNote ? parseWindow(timeNote) : null;
  const game = gameWindows[event.id] ? { from: gameWindows[event.id].from, to: gameWindows[event.id].to } : null;
  const win = game ?? (wiki?.to ? wiki : null);
  index.push({
    id: event.id, title: event.title, time: event.time, segments: event.segments, stages, hasGraph,
    ...(win ? { window: { ...win, source: game ? 'game' : 'wiki' } } : {}),
    ...(timeNote ? { timeNote } : {}),
  });
}

writeFileSync(join(ROOT, 'src/data/events.json'), JSON.stringify(index, null, 1) + '\n');

// ---------- 原 wiki 結緣攻略 → 本站結緣攻略頁 ----------
const pursuitDir = join(wikiDir, 'docs/event/pursuit');
const names = readdirSync(charDir)
  .filter((f) => f.endsWith('.md'))
  .map((f) => parseFrontmatter(readFileSync(join(charDir, f), 'utf8')).data.title)
  .filter((n) => n && n.length >= 2 && n !== '人物列表');
const pursuits = readdirSync(pursuitDir)
  .filter((f) => /^girl\d+\.md$/.test(f))
  .sort((a, b) => parseInt(a.slice(4)) - parseInt(b.slice(4)))
  .map((f) => parsePursuit(readFileSync(join(pursuitDir, f), 'utf8'), link, f.replace(/\.md$/, ''), names));
// 原 wiki 只寫了開始時間（或「到某條件為止」）的步驟：用事件的可觸發時間補上截止時間
const fmtT = (t) => `${t.year}-${String(t.month).padStart(2, '0')}-${t.xun}`;
for (const p of pursuits)
  for (const st of p.steps) {
    if (st.windows.length !== 1 || st.windows[0].from !== st.windows[0].to) continue;
    const ids = [...st.eventsHtml.matchAll(/events\/([^/"]+)\//g)].map((m) => decodeURIComponent(m[1]));
    const ev = ids.map((id) => index.find((e) => e.id === id)).find((e) => e?.window && fmtT(e.window.from) === st.windows[0].from);
    if (ev) st.windows[0] = { from: fmtT(ev.window.from), to: fmtT(ev.window.to), source: ev.window.source };
  }
writeFileSync(join(ROOT, 'src/data/affinity.json'), JSON.stringify(pursuits, null, 1) + '\n');
// ---------- 人物 ----------
const peopleIndex = parsePeopleIndex(readFileSync(join(charDir, 'index.md'), 'utf8'));
const eventText = new Map(
  index.map((e) => [e.id, readFileSync(join(outDir, `${e.id}.json`), 'utf8').replace(/<[^>]+>/g, '')]),
);
const pursuitByName = new Map(pursuits.map((p) => [p.name, p.id]));
const order = new Map(peopleIndex.rows.map((r, i) => [r.name, i]));
const people = personFiles
  .map((f) => {
    const p = parsePerson(f.src, link, f.id);
    const row = peopleIndex.rows.find((r) => r.name === p.name || p.name.split('/').includes(r.name));
    const factions = row ? row.factions : p.tags.filter((t) => t !== '可攻略女角');
    // 提到這個人的事件：名字至少兩個字，主角不列（幾乎每個事件都有）
    const keys = p.name.split('/').filter((n) => n.length >= 2);
    const mentions = p.id === 'player' ? [] : index.filter((e) => keys.some((k) => e.title.includes(k) || eventText.get(e.id).includes(k))).map((e) => e.id);
    return { ...p, alias: row?.alias ?? '', factions, pursuit: pursuitByName.get(p.name) ?? null, events: mentions };
  })
  .sort((a, b) => (order.get(a.name) ?? 1e4) - (order.get(b.name) ?? 1e4) || a.id.localeCompare(b.id));
writeFileSync(join(ROOT, 'src/data/characters.json'), JSON.stringify({ groups: peopleIndex.groups, people }, null, 1) + '\n');
// 好感門檻：事件內容裡「某人好感 ≧ N」的地方，依人物整理
const gates = collectGates(events.map((e) => e.event), people);
for (const list of Object.values(gates)) list.sort((x, y) => (x.time ? x.time.year * 100 + x.time.month * 3 + x.time.xun : 1e5) - (y.time ? y.time.year * 100 + y.time.month * 3 + y.time.xun : 1e5) || x.event.localeCompare(y.event));
// 好感列的內容取自事件頁，裡面「#階段」的連結是相對於那個事件頁的：補上事件網址
for (const list of Object.values(gates))
  for (const g of list) {
    const abs = (html) => html.replace(/href="#/g, `href="${BASE}events/${encodeURIComponent(g.event)}/#`);
    g.html = abs(g.html);
    if (g.after) g.after = JSON.parse(abs(JSON.stringify(g.after)).replace(/href=\\"#/g, `href=\\"${BASE}events/${encodeURIComponent(g.event)}/#`));
  }
writeFileSync(join(ROOT, 'src/data/gates.json'), JSON.stringify(gates) + '\n');

// ---------- 參考條目 ----------
const wikiOut = join(ROOT, 'src/data/wiki');
if (existsSync(wikiOut)) rmSync(wikiOut, { recursive: true });
mkdirSync(join(wikiOut, 'pages'), { recursive: true });
const wikiMeta = [];
for (const p of wikiPaths) {
  const page = await importPage(docsDir, p, link);
  // HUB 指定的頁面標題（例如原 wiki「夢境心上人」本站叫「變心夢」）
  const rename = HUB.flatMap((g) => g.entries).find((e) => e.path === p && e.pageTitle)?.pageTitle;
  if (rename) page.title = rename;
  // 結緣攻略的「#條件N」：連到本站結緣攻略頁的對應步驟
  const pursuitId = /^event\/pursuit\/(girl\d+)$/.exec(p)?.[1];
  if (pursuitId) page.html = page.html.replace(/href="#(?:%E6%A2%9D%E4%BB%B6|條件)(\d+)"/g, (_, n) => `href="${BASE}affinity/#${pursuitId}-step-${n}"`);
  writeFileSync(join(wikiOut, 'pages', `${p.replace(/\//g, '__')}.json`), JSON.stringify(page) + '\n');
  wikiMeta.push({ path: p, title: page.title, description: page.description });
}
wikiMeta.sort((a, b) => a.path.localeCompare(b.path, 'en', { numeric: true }));
writeFileSync(join(wikiOut, 'index.json'), JSON.stringify({ hub: HUB, pages: wikiMeta }, null, 1) + '\n');

// ---------- 站內錨點檢查（見 tools/lib/anchors.mjs） ----------
const idSets = new Map();
const idsIn = (s) => new Set([...s.matchAll(/\bid=\\?"([^"\\]+)\\?"/g)].map((m) => m[1]));
for (const f of readdirSync(outDir)) {
  const ev = JSON.parse(readFileSync(join(outDir, f), 'utf8'));
  const ids = idsIn(JSON.stringify(ev));
  for (const r of ev.rows) if (r.anchor) ids.add(r.anchor);
  for (const s of ev.sections) if (s.heading) ids.add(s.heading);
  idSets.set(`events/${ev.id}`, ids);
}
for (const p of wikiPaths) idSets.set(`wiki/${p}`, idsIn(readFileSync(join(wikiOut, 'pages', `${p.replace(/\//g, '__')}.json`), 'utf8')));
const eventByTitle = new Map(index.map((e) => [e.title, e.id]));
const anchorStats = { fixed: 0, dropped: 0, retarget: 0, droppedList: [] };
const anchorFiles = [
  ...readdirSync(outDir).map((f) => join(outDir, f)),
  ...readdirSync(join(wikiOut, 'pages')).map((f) => join(wikiOut, 'pages', f)),
  join(ROOT, 'src/data/characters.json'),
  join(ROOT, 'src/data/gates.json'),
  join(ROOT, 'src/data/affinity.json'),
];
for (const f of anchorFiles) {
  const before = readFileSync(f, 'utf8');
  const after = fixAnchors(before, BASE, (p) => idSets.get(p) ?? null, eventByTitle, anchorStats);
  if (after !== before) writeFileSync(f, after);
}

const noWindow = pursuits.flatMap((p) => p.steps.filter((s) => !s.windows.length).map((s) => `${p.name} 第 ${s.order} 步：${s.timeText}`));

let commit = null;
try {
  commit = execFileSync('git', ['-C', wikiDir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
} catch {}
writeFileSync(
  join(ROOT, 'src/data/source.json'),
  JSON.stringify({ repo: 'https://github.com/Mr-Smilin/LoM-wiki', commit, importedAt: new Date().toISOString().slice(0, 10) }, null, 2) + '\n',
);

const list = (xs) => (xs.length ? xs.map((x) => `- ${x}`).join('\n') : '（無）');
writeFileSync(
  join(ROOT, 'tools/import-report.md'),
  `# 匯入報告

來源 commit：${commit ?? '不明'}
事件數：${index.length}（有流程圖 ${index.filter((e) => e.hasGraph).length}）

## 沒有表格的事件（只顯示文字段落）
${list(report.noTable)}

## 有表格但解析不出流程圖（只顯示原文）
${list(report.noGraph)}

## 沒有流程圖的階段（共 ${report.rowsNoGraph.length} / ${report.rows} 列；頁面只顯示原文）
${list(report.rowsNoGraph)}

## 有時間但沒歸到任何路線段落
${list(report.unrouted)}

## 結緣步驟的時間無法換算（頁面上只顯示原文）
${list(noWindow)}

## 對不到的站內錨點（已拿掉錨點，連到頁面開頭）
${list([...new Set(anchorStats.droppedList)].sort())}
`,
);

console.log(`好感門檻 ${Object.values(gates).reduce((n, l) => n + l.length, 0)} 筆，${Object.keys(gates).length} 位人物`);
console.log(`站內錨點：修正 ${anchorStats.fixed}、改連事件 ${anchorStats.retarget}、對不到而拿掉 ${anchorStats.dropped}`);
console.log(`人物 ${people.length} 位，參考條目 ${wikiMeta.length} 頁`);
console.log(`結緣攻略 ${pursuits.length} 位，${pursuits.reduce((n, p) => n + p.steps.length, 0)} 個步驟`);
console.log(`事件 ${index.length} 個，有流程圖 ${index.filter((e) => e.hasGraph).length} 個`);
console.log(`無表格 ${report.noTable.length}、無流程圖 ${report.noGraph.length}、未歸路線 ${report.unrouted.length}；階段 ${report.rows} 列，沒有流程圖 ${report.rowsNoGraph.length} 列`);
