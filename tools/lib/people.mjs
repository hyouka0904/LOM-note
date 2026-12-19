// 原 wiki 人物頁（docs/people/characters/*.md）→ 人物資料。
// 頁面混用 Vue 元件（ChTabs、ChTr、InfoList…）與 Markdown，這裡只取文字：
// 稱號與簡介、資料表（性別、生日…）、關係、各段落；立繪與畫廊不收（本站不放遊戲圖片）。

import { parseFrontmatter, toRich } from './wiki.mjs';

const SKIP_SECTIONS = /^(畫廊|立繪|圖片)$/;

const attr = (src, name) => {
  const m = new RegExp(`${name}=(['"])([\\s\\S]*?)\\1`).exec(src);
  return m ? m[2] : '';
};

const stripCell = (s) => s.replace(/<\/?ChTd[^>]*>/g, '').trim();

/** ChTr 列 → { info: [{k, v}], groups: [{k, items}] } */
function parseRows(src, link) {
  const info = [];
  const groups = [];
  let group = null;
  for (const tr of src.matchAll(/<ChTr>([\s\S]*?)<\/ChTr>/g)) {
    const tds = [...tr[1].matchAll(/<ChTd([^>]*)>([\s\S]*?)<\/ChTd>/g)].map((m) => ({
      title: /isTitle\s*=\s*['"]?true/.test(m[1]),
      text: stripCell(m[2]),
    }));
    if (tds.length >= 2 && tds[0].title) {
      group = null;
      const v = toRich(tds.slice(1).map((t) => t.text).join('<br>'), link).html;
      if (v) info.push({ k: toRich(tds[0].text, link).lines.map((l) => l.text).join(' '), v });
    } else if (tds.length === 1 && tds[0].title) {
      group = { k: toRich(tds[0].text, link).lines.map((l) => l.text).join(' '), items: [] };
      groups.push(group);
    } else if (tds.length >= 1) {
      const html = toRich(tds.map((t) => t.text).join('<br>'), link).html;
      if (!html) continue;
      if (!group) {
        group = { k: '', items: [] };
        groups.push(group);
      }
      group.items.push(html);
    }
  }
  return { info, groups: groups.filter((g) => g.items.length) };
}

/** 去掉元件、圖片、::: 容器標記，只留文字 */
function cleanText(s) {
  return s
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^#\s+\{\{.*\}\}\s*$/gm, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/<img\b[^>]*>/gi, '')
    .replace(/^:::.*$/gm, '')
    .replace(/<(Ch\w*|Info\w*|MarkdownWrapper|Girl\d*Icon|Badge)\b[^>]*\/>/g, '')
    .replace(/^>\s?/gm, '')
    .replace(/~~([^~\n]+)~~/g, '$1');
}

// 註腳：原文的 [^n] 先換成私用區字元包住的記號，toRich 處理完再換成連結；
// 「\[」「\]」（連結文字裡跳脫的方括號）也先藏起來，免得打斷 Markdown 連結
const FN_L = '\uE010';
const FN_R = '\uE011';
const BR_L = '\uE001';
const BR_R = '\uE002';
const hideMarks = (s) => s.replace(/\\\[/g, BR_L).replace(/\\\]/g, BR_R).replace(/\[\^(\w+)\]/g, `${FN_L}$1${FN_R}`);

/** 取出註腳定義（[^n]: 內容），回傳去掉定義的正文 */
function takeNotes(body) {
  const notes = [];
  const rest = body.replace(/^\[\^(\w+)\]:[ \t]*(.*)$/gm, (_, id, text) => {
    notes.push({ id, text });
    return '';
  });
  return { rest, notes };
}

/**
 * @param {string} src 人物頁 Markdown
 * @param {(href: string) => string | null} link
 * @param {string} id 檔名（不含 .md）
 */
export function parsePerson(src, link, id) {
  const { data, body: raw } = parseFrontmatter(src);
  const taken = takeNotes(raw);
  const body = hideMarks(taken.rest);
  const name = String(data.title ?? '').trim();
  const tags = Array.isArray(data.tags) ? data.tags.map(String) : [];

  const tabs = /<ChTabs[\s\S]*?<\/ChTabs>/.exec(body)?.[0] ?? '';
  const infoList = /<InfoList[\s\S]*?<\/InfoList>/.exec(body)?.[0] ?? '';
  const meet = /<ChMeet\b[\s\S]*?\/>/.exec(tabs)?.[0] ?? '';
  const firstName = [...tabs.matchAll(/<ChName\b[\s\S]*?\/>/g)].map((m) => m[0]).find((t) => attr(t, 'nameZh') === name) ?? '';
  const rows = parseRows(tabs + infoList, link);
  // 一頁多人（同一立繪）時資料會重複
  const seen = new Set();
  const info = rows.info.filter((r) => !seen.has(r.k + r.v) && seen.add(r.k + r.v));
  const groups = [];
  for (const g of rows.groups) {
    const same = groups.find((x) => x.k === g.k);
    if (same) same.items.push(...g.items.filter((i) => !same.items.includes(i)));
    else groups.push({ k: g.k, items: [...new Set(g.items)] });
  }

  const title = attr(meet, 'nameTitle') || info.find((r) => r.k === '稱號')?.v.split('<br>')[0] || '';
  const nameEn = attr(firstName, 'nameEn');
  const desc = attr(meet, 'desc');

  // 其餘內容：依 ##／### 切段
  const rest = cleanText(body.replace(tabs, '').replace(infoList, ''));
  const parts = rest.split(/^(#{2,4})\s+(.+?)\s*$/m);
  // 遊戲內簡介常和正文開頭重複
  const head = parts[0].replace(/<[^>]+>|\[\[|\]\]/g, '').replace(/\s+/g, '');
  const dupDesc = desc
    .split(/<br\s*\/?>/)
    .map((l) => l.replace(/<[^>]+>/g, '').replace(/\s+/g, '').slice(0, 14))
    .some((l) => l.length >= 8 && head.includes(l));
  const intro = [dupDesc ? '' : desc, parts[0]].filter((x) => x && x.trim()).join('<br><br>');
  const sections = [];
  let skipping = false;
  for (let i = 1; i < parts.length; i += 3) {
    const level = parts[i].length === 2 ? 2 : 3;
    // 標題可能整個是劇透（||屍心丹||）：保留 HTML，頁面上照樣遮住
    const heading = toRich(parts[i + 1].replace(/<\/?MarkdownWrapper>/g, ''), link).html;
    if (level === 2) skipping = SKIP_SECTIONS.test(heading.replace(/<[^>]+>/g, ''));
    if (skipping) continue;
    const html = toRich(parts[i + 2] ?? '', link).html;
    sections.push({ title: heading, level, html });
  }
  // 沒有內容、也沒有子段落的標題拿掉
  const kept = sections.filter((s, i) => s.html || (s.level === 2 && sections[i + 1]?.level === 3));

  // 記號換回：第一次出現的引用帶 id，註腳的「回到內文」連回這裡
  const refSeen = new Set();
  const fix = (html) =>
    html
      .replaceAll(BR_L, '[')
      .replaceAll(BR_R, ']')
      .replace(new RegExp(`${FN_L}(\\w+)${FN_R}`, 'g'), (_, n) => {
        const first = !refSeen.has(n);
        refSeen.add(n);
        return `<sup class="fn-ref"><a href="#fn-${n}"${first ? ` id="fnref-${n}"` : ''}>[${n}]</a></sup>`;
      });
  const infoOut = info.filter((r) => r.k !== '稱號' || r.v.includes('<br>')).map((r) => ({ k: fix(r.k), v: fix(r.v) }));
  const introOut = intro ? fix(toRich(intro, link).html) : '';
  const groupsOut = groups.map((g) => ({ k: fix(g.k), items: g.items.map(fix) }));
  const sectionsOut = kept.map((x) => ({ ...x, title: fix(x.title), html: fix(x.html) }));
  const notes = taken.notes
    .sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0))
    .map((n) => ({ id: n.id, html: fix(toRich(hideMarks(n.text), link).html), ref: refSeen.has(n.id) }));

  return {
    id,
    name,
    nameEn,
    title: title.replace(/<[^>]+>/g, '').replace(new RegExp(`${FN_L}\\w+${FN_R}`, 'g'), '').replaceAll(BR_L, '[').replaceAll(BR_R, ']'),
    tags: tags.filter((t) => t !== '人物'),
    intro: introOut,
    info: infoOut,
    groups: groupsOut,
    sections: sectionsOut,
    notes,
  };
}

/** 人物列表頁（index.md）→ 名字依序、所屬勢力、分組 */
export function parsePeopleIndex(src) {
  const rows = [];
  for (const tr of src.matchAll(/<tr>\s*<td>([\s\S]*?)<\/td>\s*<td>([\s\S]*?)<\/td>/g)) {
    const first = tr[1].replace(/<\/?MarkdownWrapper>/g, '');
    const [main, ...alias] = first.split(/<br\s*\/?>/);
    const name = main.replace(/\[\[|\]\]/g, '').split('|')[0].trim();
    if (!name || name === '姓名') continue;
    const factions = tr[2].split(/<br\s*\/?>/).map((x) => x.trim()).filter(Boolean);
    rows.push({ name, alias: alias.join(' ').replace(/\[\[|\]\]/g, '').trim(), factions });
  }
  // 勢力分組（結緣那組是查詢條件，不收；本站另用結緣攻略列出）
  const groups = [];
  const g = /:groups="\[([\s\S]*?)\]">/.exec(src)?.[1] ?? '';
  for (const m of g.matchAll(/\{\s*name:\s*'([^']+)',\s*tags:\s*\[(.*?)\]\s*\}/g)) {
    if (m[2].includes('{')) continue;
    groups.push({ name: m[1], tags: [...m[2].matchAll(/'([^']+)'/g)].map((t) => t[1]) });
  }
  return { rows, groups };
}
