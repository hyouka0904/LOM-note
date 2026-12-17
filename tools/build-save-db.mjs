#!/usr/bin/env node
// 用法：node tools/build-save-db.mjs <mortal-web-database 路徑>
//
// 讀「活俠傳事件分岐資料庫」（https://mortal.eraser.moe，原始碼 lianyener/mortal-web-database，MIT）
// 的 public/data 與 public/locales/zh-tw.json，輸出存檔解析器用的對照表：
//   src/data/save-db.json
//
// 只取 ID 對名稱的短標籤（劇本名、觸發名、數值名、人物名、秘笈名、選項文字）與觸發時間窗，
// 不取對話內容。

import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const [srcDir] = process.argv.slice(2);
if (!srcDir) {
  console.error('用法：node tools/build-save-db.mjs <mortal-web-database 路徑>');
  process.exit(1);
}

const pub = join(srcDir, 'public');
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const msg = readJson(join(pub, 'locales/zh-tw.json'));
const dataDir = (name) => join(pub, 'data', name);
const listIds = (name) =>
  readdirSync(dataDir(name)).filter((f) => f.endsWith('.json') && f !== 'all.json').map((f) => f.slice(0, -5));

// 「[*PlayerStat.faction*]」這類互相引用的字串展開成實際文字（不認得的就去掉）
function resolve(text, depth = 0) {
  if (typeof text !== 'string') return text;
  return text.replace(/\[\*([^*\]]+)\*\]/g, (_, path) => {
    if (depth > 4) return '';
    const v = path.split('.').reduce((o, k) => (o == null ? o : o[k]), msg);
    return typeof v === 'string' ? resolve(v, depth + 1) : '';
  }).trim();
}
const table = (obj) => Object.fromEntries(Object.entries(obj ?? {}).map(([k, v]) => [k, resolve(v)]));
// 年 0 表示沒有限制
const time = (t) => (t && +t.year ? `${+t.year}-${String(+t.month).padStart(2, '0')}-${+t.stage}` : null);

// ---- 觸發（事件）：時間窗與事件流程 ----
const triggerIds = listIds('trigger').sort();
const triggers = [];
const scriptTrigger = new Map();
const raw = triggerIds.map((id) => ({ id, t: readJson(join(dataDir('trigger'), `${id}.json`)) }));
// 主線先、時間早的先，讓同一劇本出現在多個觸發時歸給最早的
raw.sort((a, b) => String(a.t.orderKey ?? a.id).localeCompare(String(b.t.orderKey ?? b.id)));
for (const { id, t } of raw) {
  const idx = triggers.length;
  const missionName = resolve(msg.Mission?.Name?.[t.mission]) || null;
  const entry = {
    id,
    name: resolve(msg.Trigger?.Name?.[id]) || missionName || resolve(msg.Script?.Name?.[t.script]) || id,
    script: t.script ? t.script.toLowerCase() : null,
    mission: t.mission ?? null,
    missionName,
    type: t.type ?? null,
    min: time(t.minTime),
    max: time(t.maxTime),
    sheet: t.sheet || null,
  };
  for (const k of Object.keys(entry)) if (entry[k] == null) delete entry[k];
  triggers.push(entry);
  const flow = [t.script, ...(t.eventFlow ?? []).filter((x) => x.type === 'Script').map((x) => x.id)];
  for (const s of flow) {
    if (s && !scriptTrigger.has(s.toLowerCase())) scriptTrigger.set(s.toLowerCase(), idx);
  }
}

// ---- 劇本 ----
const scripts = {};
let scriptsWithTrigger = 0;
for (const id of listIds('script')) {
  const k = id.toLowerCase();
  const tr = scriptTrigger.get(k) ?? -1;
  if (tr >= 0) scriptsWithTrigger++;
  scripts[k] = [resolve(msg.Script?.Name?.[id]) || id, tr];
}

// ---- 人物 ----
const chars = {};
for (const [k, v] of Object.entries(msg.Character ?? {})) {
  const title = resolve(msg.CharacterTitle?.[k]);
  chars[k] = title && title !== '{title}' ? [resolve(v), title] : [resolve(v)];
}

// ---- 物品類：只留名稱（秘笈多留類型） ----
const names = (cat) => table(msg[cat]?.Name);
const books = {};
for (const [id, name] of Object.entries(names('Book'))) {
  const p = join(dataDir('book'), `${id}.json`);
  const type = existsSync(p) ? readJson(p).type || null : null;
  books[id] = type ? [name, type] : [name];
}

const options = {};
for (const [k, v] of Object.entries(msg.Story ?? {})) {
  if (k.startsWith('O_')) options[k] = resolve(v);
}

let commit = null;
try {
  commit = execFileSync('git', ['-C', srcDir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
} catch {}
let gameVersion = null;
try {
  gameVersion = readJson(join(pub, 'web/updatelog.json')).Log?.[0]?.GameVersion ?? null;
} catch {}

const db = {
  source: {
    name: '活俠傳事件分岐資料庫',
    url: 'https://mortal.eraser.moe',
    repo: 'https://github.com/lianyener/mortal-web-database',
    commit,
    gameVersion,
  },
  triggers,
  scripts,
  stats: table(msg.PlayerStat),
  statLevels: table(msg.StatLevel),
  sheets: table(msg.Sheet),
  chars,
  lovers: table(msg.PlayerInfo?.Lover),
  titles: table(msg.PlayerInfo?.Title),
  books,
  talents: names('PlayerTalent'),
  miscs: names('Misc'),
  specials: names('Special'),
  equips: names('Equip'),
  options,
};

writeFileSync(join(ROOT, 'src/data/save-db.json'), JSON.stringify(db));
console.log(
  `觸發 ${triggers.length}、劇本 ${Object.keys(scripts).length}（有歸屬觸發 ${scriptsWithTrigger}）、` +
    `人物 ${Object.keys(chars).length}、秘笈 ${Object.keys(books).length}、選項 ${Object.keys(options).length}`,
);
