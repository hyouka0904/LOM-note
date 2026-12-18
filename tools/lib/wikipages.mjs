// 原 wiki 的參考條目（人物、系統、事件三組）→ 本站 /wiki/<路徑>/ 頁面的資料。
// 入口頁（資料庫）照原 wiki 導覽列的分組；子頁（書頁、結局頁…）跟著主條目一起匯入。

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { parse as parseJs } from 'acorn';
import YAML from 'yaml';
import { renderWiki } from './md.mjs';

/** 入口頁的分組。path 是原 wiki 的路徑；children 是一起匯入的子頁資料夾 */
export const HUB = [
  {
    name: '人物',
    entries: [
      { title: '人物列表', local: 'characters/', desc: '全部人物：稱號、簡介、關係與相關事件。' },
      { title: '稱號列表', path: 'people/title-list', desc: '江湖稱號與對應人物。' },
      { title: '陣營列表', path: 'people/factions', children: 'people/factions', desc: '門派、世家、幫會與國家。' },
      { title: '江湖眾生相', path: 'people/mobs', children: 'people/mobs', desc: '沒有名字的龍套們的小故事。' },
    ],
  },
  {
    name: '系統',
    entries: [
      { title: '門派設施', path: 'system/facility', desc: '唐門各設施的功能與升級。' },
      { title: '秘笈列表', path: 'system/books', children: 'system/books', desc: '每本秘笈的種類、武學點、價格、素質與條件。' },
      { title: '技能效果', path: 'system/skill', desc: '戰鬥技能與天賦的效果。' },
      { title: '隱藏參數列表', path: 'system/hidden-params', desc: '遊戲不會直接顯示的數值與旗標。' },
      { title: '對戰指南', path: 'system/engagement/battle-commands', children: 'system/engagement', exclude: ['system/engagement/battle-ui'], desc: '對戰指令、技能、狀態與小建議。' },
      { title: '開發項目路線圖', path: 'system/forge-roadmap', desc: '鍛冶場、煉丹房的開發樹與數值。' },
      { title: '道具列表', path: 'system/items', children: 'system/items', desc: '道具的效果與取得方式。' },
      { title: '養成指令', path: 'system/training', children: 'system/training', desc: '各設施的養成指令與隨機事件。' },
      { title: '四師兄商店', path: 'system/shop', desc: '四師兄的商品與價格。' },
      { title: '彈珠台', path: 'system/pinball', desc: '彈珠台的玩法與獎品。' },
    ],
  },
  {
    name: '事件',
    entries: [
      { title: '劇情攻略彙總', path: 'event/guide-list', children: ['event/guide', 'event/stories', 'event/detailed_description'], desc: '主線與大型事件的攻略文章。' },
      { title: '事件列表', path: 'event/story-simple-table', desc: '原 wiki 的主支線簡易表格。本站的事件頁在「事件」。' },
      { title: '開幕前史年表', path: 'event/pre-game-timeline', desc: '遊戲開始之前的江湖大事。' },
      { title: '風雲史（成就）', path: 'event/achievements', desc: '成就與達成條件。' },
      { title: '生死簿（驟死結局）', path: 'event/badends', children: 'event/badends', desc: '每個驟死結局的條件。' },
      { title: '汗青書（結局）', path: 'event/ends', children: 'event/ends', desc: '每個結局的條件與分歧。' },
      { title: '夢境心上人', path: 'event/pursuit', children: 'event/pursuit', desc: '心上人機制與結緣攻略原文。' },
    ],
  },
];

const pick = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v.root ?? Object.values(v)[0] : v);

/** 原 wiki 路徑 → 檔案 */
export function fileOf(docs, path) {
  for (const f of [join(docs, `${path}.md`), join(docs, path, 'index.md')]) if (existsSync(f)) return f;
  return null;
}

/** 列出要匯入的全部路徑 */
export function collectPaths(docs) {
  const out = new Set();
  for (const g of HUB) {
    for (const e of g.entries) {
      if (e.path) out.add(e.path);
      for (const a of e.also ?? []) out.add(a);
      for (const dir of [e.children ?? []].flat()) {
        const abs = join(docs, dir);
        if (!existsSync(abs)) continue;
        for (const f of readdirSync(abs)) {
          if (!f.endsWith('.md') || f.startsWith('_')) continue;
          out.add(f === 'index.md' ? dir : `${dir}/${f.replace(/\.md$/, '')}`);
        }
      }
    }
  }
  // 使用者要求不收的頁面
  for (const g of HUB) for (const e of g.entries) for (const x of e.exclude ?? []) out.delete(x);
  return [...out].filter((p) => fileOf(docs, p));
}

const resolveIncludes = (src, file, docs) =>
  src.replace(/<!--\s*@include:\s*([^\s]+?)\s*-->/g, (_, p) => {
    const f = p.startsWith('@/') ? join(docs, p.slice(2)) : join(dirname(file), p);
    return existsSync(f) ? readFileSync(f, 'utf8').replace(/^---\n[\s\S]*?\n---\n?/, '') : '';
  });

// ---------- 秘笈列表（原 wiki 是 <BookList> 元件，資料在各書頁開頭） ----------
const fmtReq = (r) => {
  if (!r) return '';
  if (Array.isArray(r)) return r.join('、').replace(/\|\|/g, ' 或 ');
  return Object.entries(r).map(([lv, xs]) => `${lv}：${fmtReq(xs)}`).join('；');
};
const fmtBonus = (b) => (b ? Object.entries(b).map(([k, v]) => `${k}${typeof v === 'number' ? (v > 0 ? '+' : '') + v : ` ${v}`}`).join('、') : '');

export function bookMeta(src) {
  const m = /^---\n([\s\S]*?)\n---/.exec(src.replace(/\r/g, ''));
  if (!m) return null;
  try {
    const fm = YAML.parse(m[1]);
    return fm.book ? { title: fm.title, ...fm.book } : null;
  } catch {
    return null;
  }
}

/** 原 wiki <BookList :kinds="[...]" ...> 的按鈕設定（單引號陣列）。 */
function bookListProps(tag) {
  const arr = (name) => {
    const m = new RegExp(`:${name}="(\\[[^"]*\\])"`).exec(tag);
    if (!m) return [];
    try { return JSON.parse(m[1].replace(/'/g, '"')); } catch { return []; }
  };
  return { kinds: arr('kinds'), stats: arr('stats'), talents: arr('talents') };
}

/** 書頁的「## 獲得方式」那節（到下一個 ## 為止）。 */
function bookSourceMd(src) {
  const m = /^## 獲得方式[^\n]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(src.replace(/\r/g, ''));
  return m ? m[1].trim() : '';
}

/** 秘笈列表的資料：給本站的 BookList 元件做篩選與排序。 */
function bookListData(docs, tag, link) {
  const dir = join(docs, 'system/books');
  const rows = readdirSync(dir)
    .filter((f) => /^book_\d+\.md$/.test(f))
    .sort()
    .flatMap((f) => {
      const id = f.replace(/\.md$/, '');
      const src = readFileSync(join(dir, f), 'utf8');
      const b = bookMeta(src);
      if (!b) return [];
      const srcMd = bookSourceMd(src);
      return [{
        id,
        title: String(b.title ?? id),
        href: link(`/system/books/${id}`) ?? null,
        kind: String(b.kind ?? ''),
        points: typeof b.points === 'number' ? b.points : null,
        price: typeof b.price === 'number' ? b.price : null,
        bonus: Object.entries(b.bonus ?? {}).map(([k, v]) => [k, v]),
        talents: (b.talents ?? []).map(String),
        requires: fmtReq(b.requires).replace(/>=/g, '≧').replace(/<=/g, '≦').replace(/==/g, '＝').replace(/>/g, '＞').replace(/</g, '＜'),
        source: srcMd ? renderWiki(srcMd, link).html : '',
      }];
    });
  return { ...bookListProps(tag), rows };
}

function bookRequiresMd(src) {
  const b = bookMeta(src);
  if (!b) return '';
  return [
    `- 種類：${b.kind}`,
    `- 武學點：${b.points}`,
    b.price !== undefined ? `- 價格：${b.price}` : '',
    b.bonus ? `- 練滿素質：${fmtBonus(b.bonus)}` : '',
    b.talents?.length ? `- 天賦：${b.talents.join('、')}` : '',
    b.requires ? `- 修練條件：${fmtReq(b.requires)}` : '',
  ].filter(Boolean).join('\n');
}

/**
 * 讀 `export default { ... }` 資料檔，不執行程式碼：只接受字面值（物件、陣列、字串、數字、布林、null）。
 * 資料檔來自下載的 wiki，所以不用 import()。
 */
export function readDataModule(code) {
  const ast = parseJs(code, { ecmaVersion: 'latest', sourceType: 'module' });
  const decl = ast.body.find((n) => n.type === 'ExportDefaultDeclaration');
  if (!decl) return {};
  const lit = (n) => {
    switch (n.type) {
      case 'ObjectExpression':
        return Object.fromEntries(n.properties.map((p) => {
          if (p.type !== 'Property' || p.computed) throw new Error('資料檔只能有字面值');
          return [p.key.type === 'Identifier' ? p.key.name : p.key.value, lit(p.value)];
        }));
      case 'ArrayExpression': return n.elements.map(lit);
      case 'Literal': return n.value;
      case 'TemplateLiteral':
        if (n.expressions.length) throw new Error('資料檔只能有字面值');
        return n.quasis.map((q) => q.value.cooked).join('');
      case 'UnaryExpression':
        if (n.operator === '-' && n.argument.type === 'Literal') return -n.argument.value;
        throw new Error('資料檔只能有字面值');
      default: throw new Error(`資料檔只能有字面值（${n.type}）`);
    }
  };
  return lit(decl.declaration);
}

// ---------- 開發項目路線圖（原 wiki 是 <ForgeRoot> 元件，資料在 theme/data/forge/*.js） ----------
async function forgeMd(docs, category) {
  const f = join(docs, '.vitepress/theme/data/forge', `${category}.js`);
  if (!existsSync(f)) return '';
  const data = readDataModule(readFileSync(f, 'utf8'));
  const out = [];
  if (data.intro) out.push(pick(data.intro), '');
  for (const it of data.items ?? []) {
    const name = pick(it.name);
    out.push(`### ${name}`, '');
    const meta = [];
    if (it.special) meta.push('特殊取得（不在開發樹上）');
    else meta.push(`上一階：${it.parent ?? '（開發樹起點）'}`);
    const req = pick(it.requires);
    if (req?.length) meta.push(`解鎖條件：${req.join('、')}`);
    out.push(meta.join('　'), '');
    const table = it.stats ?? it.info;
    if (table && Object.keys(table).length) {
      const multi = Object.values(table).some((v) => Array.isArray(v));
      if (multi) {
        const n = Math.max(...Object.values(table).map((v) => (Array.isArray(v) ? v.length : 1)));
        out.push(`<table><tr><th>素質</th>${Array.from({ length: n }, (_, i) => `<th>Lv${i}</th>`).join('')}</tr>${Object.entries(table).map(([k, v]) => `<tr><td>${k}</td>${Array.isArray(v) ? v.map((x) => `<td>${x}</td>`).join('') : `<td colspan="${n}">${v}</td>`}</tr>`).join('')}</table>`, '');
      } else {
        out.push(`<table>${Object.entries(table).map(([k, v]) => `<tr><td>${k}</td><td>${String(pick(v)).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>`, '');
      }
    }
    const obtain = pick(it.obtain);
    if (obtain) out.push('**獲得方式**', '', obtain, '');
    const note = pick(it.note);
    if (note) out.push('**備註**', '', note, '');
  }
  return out.join('\n');
}

/**
 * 匯入一頁。
 * @returns {Promise<{ path, title, html, headings, description }>}
 */
export async function importPage(docs, path, link) {
  const file = fileOf(docs, path);
  let src = readFileSync(file, 'utf8');
  const fm = /^---\n([\s\S]*?)\n---/.exec(src.replace(/\r/g, ''));
  let meta = {};
  try { meta = fm ? YAML.parse(fm[1]) ?? {} : {}; } catch { meta = {}; }
  src = resolveIncludes(src, file, docs);
  let books = null;
  const bl = /<BookList\b[\s\S]*?<\/BookList>/.exec(src);
  if (bl) {
    books = bookListData(docs, bl[0], link);
    src = src.replace(bl[0], '\n\nBOOKLIST_SLOT\n\n');
  }
  if (/<BookRequires\b/.test(src)) src = src.replace(/<BookRequires\b[^>]*?(\/>|><\/BookRequires>)/, `\n${bookRequiresMd(src)}\n`);
  // 原 wiki 的開發樹是互動元件，本站改成表格，拿掉操作說明
  if (/<ForgeRoot\b/.test(src)) src = src.replace(/^-\s*(點開發樹上的項目|卡片與連線顏色).*$/gm, '');
  for (const m of [...src.matchAll(/<ForgeRoot\s+category="(\w+)"\s*\/>/g)]) src = src.replace(m[0], `\n${await forgeMd(docs, m[1])}\n`);
  const { html, headings } = renderWiki(src, link);
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return {
    path,
    title: String(meta.title ?? path.split('/').pop()),
    description: String(meta.description ?? '').trim() || text.slice(0, 100),
    html,
    headings,
    ...(books ? { books } : {}),
  };
}
