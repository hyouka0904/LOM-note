#!/usr/bin/env node
// 用法：node tools/game-windows.mjs <mortal-web-database 的 public 目錄>
//
// 從遊戲解包資料（mortal.eraser.moe 的資料庫）讀每個觸發器的可觸發時間（minTime～maxTime），
// 對到本站事件，寫成 src/data/windows.json：事件 id → { from, to, trigger }。
// 只讀 JSON，不執行對方的程式碼。
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const [pub] = process.argv.slice(2);
if (!pub) {
  console.error('用法：node tools/game-windows.mjs <mortal-web-database/public>');
  process.exit(1);
}

// 名稱對不上、但確定是同一個事件的（觸發器 id → 本站事件 id）
const MANUAL = {
  S0018_01: '1-08-1-談論武穆王寶藏',
  S2902_01: '2-04-3-神秘人送錢',
  S3004_01: '2-10-1-四師兄訪青城',
  S0003_00: '1-04-3-初遇葉氏兄妹',
  S2300_01: '2-10-3-小梅投靠',
  S0019_01: '3-09-3-龍湘夜遊',
  S0012_01: '2-03-1-留學生衝突',
  S0101_01: '1-08-2-假字據',
  S0202_02: '1-09-2-下山郊遊',
  S3001_01: '2-08-3-青城排擠',
  S3003_01: '2-09-1-申屠贈禮',
  S0020_01: '3-11-2-龍湘心事',
};

const L = JSON.parse(readFileSync(join(pub, 'locales/zh-tw.json'), 'utf8'));
const scriptName = (id) => L.Script?.Name?.[id] ?? null;
const trigName = (id) => L.Trigger?.Name?.[id] ?? null;
const norm = (s) => String(s ?? '').replace(/[\s「」・·()（）]/g, '');
const tkey = (t) => t.year * 36 + (t.month - 1) * 3 + (t.xun - 1);
const fromGame = (t) => (t?.year ? { year: +t.year, month: +t.month, xun: +t.stage } : null);
const fmt = (t) => `${t.year}-${String(t.month).padStart(2, '0')}-${t.xun}`;

const events = JSON.parse(readFileSync(join(ROOT, 'src/data/events.json'), 'utf8'));
const byTitle = new Map();
for (const e of events) (byTitle.get(norm(e.title)) ?? byTitle.set(norm(e.title), []).get(norm(e.title))).push(e);

const out = {};
const report = [];
const dir = join(pub, 'data/trigger');
for (const f of readdirSync(dir).sort()) {
  if (!f.endsWith('.json')) continue;
  const id = f.replace(/\.json$/, '');
  const j = JSON.parse(readFileSync(join(dir, f), 'utf8'));
  const from = fromGame(j.minTime);
  const to = fromGame(j.maxTime);
  if (!from || !to || tkey(from) === tkey(to)) continue;
  // 自由行動是一段時間可以做的事，不是單一事件
  if (j.type === 'Free') continue;
  let ev = null;
  if (MANUAL[id]) ev = events.find((e) => e.id === MANUAL[id]) ?? null;
  else {
    const names = [trigName(id), ...(j.eventFlow ?? []).filter((x) => x.type === 'Script').slice(0, 1).map((x) => scriptName(x.id))]
      .map(norm)
      .filter((n) => n.length >= 2);
    const cands = names.flatMap((n) => byTitle.get(n) ?? []);
    ev = cands.find((e) => e.time && tkey(e.time) >= tkey(from) && tkey(e.time) <= tkey(to)) ?? null;
  }
  if (!ev) continue;
  const prev = out[ev.id];
  // 同一事件有多個觸發器（例如分支版本）：取最早到最晚
  if (prev) {
    if (tkey(from) < tkey(prev.from)) prev.from = from;
    if (tkey(to) > tkey(prev.to)) prev.to = to;
    prev.trigger.push(id);
  } else out[ev.id] = { from, to, trigger: [id] };
}
for (const [id, w] of Object.entries(out)) report.push(`${id}：${fmt(w.from)}～${fmt(w.to)}（${w.trigger.join('、')}）`);
writeFileSync(join(ROOT, 'src/data/windows.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`可觸發時間 ${Object.keys(out).length} 個事件`);
console.log(report.join('\n'));
