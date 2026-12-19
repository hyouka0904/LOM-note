// 原 wiki 的「結緣攻略」頁（docs/event/pursuit/girlN.md） → 結緣攻略頁資料。
import { parseFrontmatter, toRich, eventLinks } from './wiki.mjs';

const ZH = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12 };
const XUN = { 上: 1, 中: 2, 下: 3 };

/**
 * 找出文字裡的遊戲時間，例如「第二年四月上旬至四月下旬」。
 * 沒寫年的沿用前一個時間的年；沒寫旬的回傳 xun: null。
 */
export function findTimes(text, startYear = null) {
  const out = [];
  let year = startYear;
  for (const m of text.matchAll(/(?:第([一二三四])年)?(十[一二]|[一二三四五六七八九十])月(?:([上中下])旬?)?/gu)) {
    if (m[1]) year = ZH[m[1]];
    if (year === null) continue;
    out.push({ year, month: ZH[m[2]], xun: m[3] ? XUN[m[3]] : null });
  }
  return out;
}

const fmt = (t, end) => `${t.year}-${String(t.month).padStart(2, '0')}-${t.xun ?? (end ? 3 : 1)}`;

/**
 * 時間欄文字 → 可觸發的時間窗 [{ from, to }]。
 * 「或」分開的是不同時間窗；「至／到／及」連起來的是同一個時間窗的頭尾。
 * 相對時間（「條件1觸發後一個月內」）回傳空陣列，頁面上只顯示原文。
 */
export function parseWindows(text) {
  const windows = [];
  let year = null; // 「或」後面沒寫年時沿用前一段
  for (const part of text.split(/或/u)) {
    const ts = findTimes(part, year);
    if (!ts.length) continue;
    year = ts.at(-1).year;
    const ranged = /[至到及]|起/u.test(part) && ts.length > 1;
    windows.push({ from: fmt(ts[0], false), to: fmt(ranged ? ts.at(-1) : ts[0], true) });
  }
  return windows;
}

const NAME_PREFIX = /^[且或及與和、，需保確]+/u;

/**
 * 「葉雲裳好感≧30」→ [{ who: '葉雲裳', value: 30 }]，同一人取最高門檻。
 * names：已知人名（原 wiki 人物頁標題），抓到的字串以已知人名結尾時用人名，
 * 例如「確保郁竹」→「郁竹」。
 */
export function findAffinity(text, names = []) {
  const best = new Map();
  for (const m of text.matchAll(/([\u4e00-\u9fff]{2,4})好感\s*(?:≧|≥|>=|＞＝|大於等於)\s*(\d+)/gu)) {
    const known = names.filter((n) => m[1].endsWith(n)).sort((a, b) => b.length - a.length)[0];
    const who = known ?? m[1].replace(NAME_PREFIX, '');
    if (who.length < 2) continue;
    best.set(who, Math.max(best.get(who) ?? 0, Number(m[2])));
  }
  return [...best].map(([who, value]) => ({ who, value }));
}

export function parsePursuit(src, rawLink, id, names = []) {
  // 原文的「#條件N」指向自己頁面的第 N 列：換成本站步驟卡片的錨點
  const link = (h) => {
    const m = /^#條件(\d+)$/.exec(h);
    return m ? `#${id}-step-${m[1]}` : rawLink(h);
  };
  const { data, body } = parseFrontmatter(src);
  const name = (data.title ?? '').replace(/結緣攻略$/, '');
  const [reqPart, ...rest] = body.split(/^##\s+結緣後改變的事件\s*$/m);
  const steps = [];
  for (const tr of reqPart.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
    const tds = [...tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
    if (tds.length < 4 || !/^\s*\d+\s*$/.test(tds[0])) continue;
    const timeText = toRich(tds[1], link).lines.map((l) => l.text).join(' ').replace(/\s+/g, ' ').trim();
    const contentRich = toRich(tds[3], link);
    const plain = contentRich.lines.map((l) => l.text).join('\n');
    steps.push({
      order: Number(tds[0]),
      timeText,
      windows: parseWindows(timeText),
      events: eventLinks(tds[2]),
      eventsHtml: toRich(tds[2], link).html,
      affinity: findAffinity(plain, names),
      content: contentRich.html,
      advice: tds[4] ? toRich(tds[4], link).html : '',
    });
  }
  // 結緣後改變的事件與備註：保留原文
  const after = rest.join('\n');
  const notesSplit = after.split(/^##\s+備註\s*$/m);
  // 表格拆成一列一筆，其他文字照原文；去掉 VitePress 的 ::: 容器標記
  const changes = [];
  const afterText = notesSplit[0]
    .replace(/<table>[\s\S]*?<\/table>/g, (table) => {
      for (const tr of table.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
        const tds = [...tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
        if (tds.length < 4 || !/^\s*\d+\s*$/.test(tds[0])) continue;
        // 去掉儲存格頭尾的空行；事件、時間欄的連續空行併成一行
        const cell = (i, tight = false) => {
          if (!tds[i]?.trim()) return '';
          const html = toRich(tds[i], link).html.replace(/^(<br>)+|(<br>)+$/g, '');
          return tight ? html.replace(/(<br>){2,}/g, '<br>') : html;
        };
        changes.push({
          order: Number(tds[0]),
          time: cell(1, true),
          events: cell(2, true),
          content: cell(3),
          note: cell(4),
        });
      }
      return '';
    })
    .replace(/^:::.*$/gm, '')
    .replace(/^###\s+(.+)$/gm, '**$1**');
  return {
    id,
    name,
    steps,
    changes,
    after: afterText.trim() ? toRich(afterText, link).html : '',
    notes: notesSplit[1]?.trim() ? toRich(notesSplit[1], link).html : '',
  };
}
