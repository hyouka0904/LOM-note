// 讀原 wiki 的 docs/event/simple/ 檔名，依 src/data/chapters.json 把事件分到各章，輸出 docs/CHAPTERS.md 供人工檢查。
// 用法：node tools/draft-chapters.mjs <LoM-wiki 的路徑> [來源 commit]
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [wikiDir, commit = ''] = process.argv.slice(2);
if (!wikiDir) {
  console.error('用法：node tools/draft-chapters.mjs <LoM-wiki 的路徑> [來源 commit]');
  process.exit(1);
}

const key = (t) => {
  const [y, m, x] = t.split('-').map(Number);
  return y * 100 + m * 4 + x;
};
const { chapters } = JSON.parse(readFileSync('src/data/chapters.json', 'utf8'));
const files = readdirSync(join(wikiDir, 'docs/event/simple'))
  .filter((f) => f.endsWith('.md'))
  .map((f) => f.slice(0, -3))
  .filter((id) => !/old$/.test(id)) // 原 wiki 保留的舊版頁面
  .sort();

const anytime = [];
const byChapter = new Map(chapters.map((c) => [c.id, []]));
const orphan = [];
for (const id of files) {
  const m = /^(\d+-\d{1,2}-\d)-(.+)$/.exec(id);
  if (!m) { orphan.push(id); continue; }
  const [, time, title] = m;
  if (/^0-0+-0$/.test(time)) { anytime.push(title); continue; }
  const ch = chapters.find((c) => key(time) >= key(c.from) && key(time) <= key(c.to));
  if (!ch) { orphan.push(id); continue; }
  const route = ch.routes?.find((r) => r.match.some((w) => title.includes(w)))?.name;
  byChapter.get(ch.id).push({ id, time, title, route });
}

const XUN = ['上', '中', '下'];
const label = (t) => { const [y, m, x] = t.split('-').map(Number); return `${y}年${m}月${XUN[x - 1]}`; };
const out = [];
out.push('# 主線章節草案', '');
out.push('> 由 `tools/draft-chapters.mjs` 產生，請勿手動修改；要調整請改 `src/data/chapters.json` 後重新產生。');
out.push(`> 來源：Mr-Smilin/LoM-wiki \`docs/event/simple/\`${commit ? `（commit ${commit.slice(0, 7)}）` : ''}，共 ${files.length} 個事件。`);
out.push('> 「路線」是用事件名稱的關鍵字推測的，標「—」表示共通或還沒判斷，都需要人工確認。', '');
out.push('| 章 | 名稱 | 遊戲時間 | 事件數 | 分歧點 |', '| --- | --- | --- | --- | --- |');
chapters.forEach((c, i) => {
  out.push(`| ${i + 1} | ${c.name} | ${label(c.from)} – ${label(c.to)} | ${byChapter.get(c.id).length} | ${c.branch ? c.branch.replace(/^\d+-\d{2}-\d-/, '') : '—'} |`);
});
out.push('', `另有「任意時間」事件 ${anytime.length} 個：${anytime.join('、')}。`, '');
chapters.forEach((c, i) => {
  const evs = byChapter.get(c.id);
  out.push(`## 第 ${i + 1} 章　${c.name}`, '', `${label(c.from)} – ${label(c.to)}。${c.summary}`, '');
  if (c.routes) out.push(`路線：${c.routes.map((r) => r.name).join('／')}${c.branch ? `（分歧點：${c.branch.replace(/^\d+-\d{2}-\d-/, '')}）` : ''}`, '');
  out.push('| 時間 | 事件 | 路線 |', '| --- | --- | --- |');
  for (const e of evs) out.push(`| ${label(e.time)} | ${c.keyEvents.includes(e.id) ? `**${e.title}**` : e.title} | ${e.route ?? '—'} |`);
  out.push('');
});
if (orphan.length) out.push('## 無法歸類', '', ...orphan.map((o) => `- ${o}`), '');
writeFileSync('docs/CHAPTERS.md', out.join('\n'));
console.log(`寫入 docs/CHAPTERS.md：${files.length} 個事件，${orphan.length} 個無法歸類`);
for (const c of chapters) {
  const evs = byChapter.get(c.id);
  const missing = c.keyEvents.filter((k) => !evs.some((e) => e.id === k));
  console.log(c.name, evs.length, c.routes ? `未判路線 ${evs.filter((e) => !e.route).length}` : '', missing.length ? `缺少關鍵事件 ${missing}` : '');
}
