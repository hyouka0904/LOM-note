// 原 wiki（VitePress）的 Markdown 頁 → 安全的 HTML。
// 處理：GFM（表格、註腳、刪除線）、HTML 表格、::: 容器、[[標題]] 連結、||劇透||，
// 以及原 wiki 的 Vue 元件（拿掉外殼、留下文字；表格類元件轉成 <table>）。
// 立繪、圖示圖片一律不收（本站不放遊戲圖片）。

import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeRaw from 'rehype-raw';
import rehypeStringify from 'rehype-stringify';
import { visit, SKIP } from 'unist-util-visit';

const ALLOWED = new Set([
  'p', 'br', 'hr', 'a', 'strong', 'b', 'em', 'i', 'del', 's', 'u', 'sup', 'sub', 'small', 'mark', 'code', 'kbd', 'pre',
  'ul', 'ol', 'li', 'blockquote', 'h2', 'h3', 'h4', 'h5', 'h6',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption', 'colgroup', 'col',
  'details', 'summary', 'div', 'span', 'section', 'input', 'dl', 'dt', 'dd',
]);
const DROP = new Set(['img', 'script', 'style', 'iframe', 'video', 'audio', 'source', 'svg', 'template', 'object', 'embed', 'form', 'button', 'ch', 'bookrequires', 'backtotop']);
const KEEP_ATTR = { a: ['href'], td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan'], ol: ['start'], li: [], input: ['type', 'checked', 'disabled'], details: ['open'] };

const ICON_LABEL = { achievementicon: '風雲史', endicon: '汗青書', badendicon: '生死簿' };

/** Markdown 解析前的整理 */
export function preprocess(src) {
  let s = src.replace(/\r/g, '');
  s = s.replace(/^---\n[\s\S]*?\n---\n?/, '');
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/^#\s+\{\{.*\}\}\s*$/gm, '');
  s = s.replace(/\{\{[^}]*\}\}/g, '');
  // 原 wiki 列表頁開頭的「防劇透唐嬌嬌鎮樓」（原本下面接一張圖，本站不放圖）
  s = s.replace(/^(#+\s*)?防劇透.*鎮樓[:：]?\s*$/gm, '');
  s = s.replace(/^#\s+.+$/m, (h) => (/^#\s/.test(h) ? '' : h)); // 頁面標題由本站版面顯示
  // 自閉合的元件 <X ... /> → <X ...></X>（HTML 解析器不認自閉合）
  s = s.replace(/<([A-Z][\w-]*)((?:[^>"'`]|"[^"]*"|'[^']*'|`[^`]*`)*?)\/>/g, '<$1$2></$1>');
  // 表格類元件直接換成 HTML 表格（HTML 解析器在 table 外會丟掉 tr/td）
  s = s.replace(/<(BTable|Btable|Table|ChTable)\b(?:[^>"'`]|"[^"]*"|'[^']*'|`[^`]*`)*>/g, '<table>');
  s = s.replace(/<\/(BTable|Btable|Table|ChTable)>/g, '</table>');
  s = s.replace(/<ChTr\b[^>]*>/g, '<tr>').replace(/<\/ChTr>/g, '</tr>');
  s = s.replace(/<ChTd\b([^>]*)>([\s\S]*?)<\/ChTd>/g, (_, a, c) => (/isTitle\s*=\s*['"]?true/.test(a) ? `<th>${c}</th>` : `<td>${c}</td>`));
  // ::: 容器
  s = s.replace(/^\s*:::\s*(details)\s*(.*)$/gm, (_, k, t) => `\n<details><summary>${t || '詳細'}</summary>\n`);
  s = s.replace(/^\s*:::\s*(tip|info|warning|danger|note)\s*(.*)$/gm, (_, k, t) => `\n<div class="callout ${k}">${t ? `<p class="callout-title">${t}</p>` : ''}\n`);
  s = s.replace(/^\s*:::\s*$/gm, (m, off) => {
    // 往前找最近未關的容器
    return '\n</CLOSE>\n';
  });
  s = closeContainers(s);
  // HTML 表格：去掉空行與縮排，免得被當成程式碼區塊或切斷
  s = s.replace(/<(table)\b[\s\S]*?<\/\1>/g, (t) =>
    t.split('\n').map((l) => l.trim()).filter(Boolean).join('\n'),
  );
  // 行內語法在 HTML 區塊裡不會被解析，先換成 HTML
  s = s.replace(/\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/g, (_, t, l) => `<a href="wiki:${t.trim()}">${(l ?? t).trim()}</a>`);
  s = s.replace(/(?<!!)\[((?:[^\[\]\n]|\\\[|\\\])*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_, t, h) => `<a href="${h}">${t.replace(/\\([\[\]])/g, '$1')}</a>`);
  s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, '');
  s = s.replace(/\|\|([^|\n]+?)\|\|/g, '<span class="spo" data-spoiler>$1</span>');
  s = s.replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>');
  return s;
}

/** 把 </CLOSE> 換成對應的 </details> 或 </div> */
function closeContainers(s) {
  const out = [];
  const stack = [];
  for (const part of s.split(/(<details><summary>|<div class="callout [^"]*">|<\/CLOSE>)/)) {
    if (part === '<details><summary>') stack.push('details');
    else if (part.startsWith('<div class="callout')) stack.push('div');
    else if (part === '</CLOSE>') {
      const t = stack.pop();
      out.push(t ? `</${t}>` : '');
      continue;
    }
    out.push(part);
  }
  while (stack.length) out.push(`\n</${stack.pop()}>\n`);
  return out.join('');
}

const textOf = (node) => {
  if (!node) return '';
  if (node.type === 'text') return node.value;
  return (node.children ?? []).map(textOf).join('');
};

// 與 VitePress 相同的錨點規則，原 wiki 的 #錨點 才對得上
// eslint-disable-next-line no-control-regex
const rControl = /[\u0000-\u001f]/g;
const rSpecial = /[\s~`!@#$%^&*()\-_+=[\]{}|\\;:"'“”‘’<>,.?/]+/g;
export const slugify = (t) =>
  t.normalize('NFKD').replace(rControl, '').replace(rSpecial, '-').replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '').replace(/^(\d)/, '_$1').toLowerCase();

/**
 * @param {string} src 原始 Markdown
 * @param {(href: string) => string | null} link 連結轉換；回傳 null 代表只留文字
 * @returns {{ html: string, headings: { level: number, text: string, id: string }[] }}
 */
export function renderWiki(src, link) {
  const headings = [];
  const used = new Map();
  const transform = () => (tree) => {
    visit(tree, 'element', (node, index, parent) => {
      const tag = node.tagName;
      const props = node.properties ?? {};

      if (DROP.has(tag)) {
        parent.children.splice(index, 1);
        return [SKIP, index];
      }
      // 表格類元件
      if (['btable', 'table', 'chtable'].includes(tag)) node.tagName = 'table';
      if (tag === 'chtr') node.tagName = 'tr';
      if (tag === 'chtd') node.tagName = Object.keys(props).some((k) => /istitle/i.test(k)) ? 'th' : 'td';
      // 圖示：有文字留文字，沒有就寫「風雲史 No.01」；本站有那一頁就加連結
      if (ICON_LABEL[tag]) {
        const no = String(props.no ?? props[':no'] ?? '').replace(/[`'"]/g, '');
        const target = no && { endicon: `/event/ends/end-${Number(no)}`, badendicon: `/event/badends/badend-${Number(no)}` }[tag];
        const to = target ? link(target) : null;
        if (!textOf(node).trim()) node.children = [{ type: 'text', value: `${ICON_LABEL[tag]}${no ? ` No.${no}` : ''}` }];
        if (to && to.includes('/LOM-note/')) {
          node.tagName = 'a';
          for (const k of Object.keys(props)) delete props[k];
          props.href = target; // 下面的連結處理會轉成本站網址
        } else {
          node.tagName = 'span';
          node.properties = textOf(node).startsWith(ICON_LABEL[tag]) ? { className: ['icon-label'] } : {};
          return;
        }
      }
      // 結局文本
      if (tag === 'endbackground' || tag === 'badendbackground') {
        node.tagName = 'blockquote';
        node.properties = { className: ['ending-text'] };
        return;
      }
      // 分頁：每頁一個小標題
      if (tag === 'tab' || tag === 'chtab' || tag === 'info') {
        const title = String(props.title ?? '');
        node.tagName = 'section';
        node.properties = { className: ['tab'] };
        if (title) node.children.unshift({ type: 'element', tagName: 'p', properties: { className: ['tab-title'] }, children: [{ type: 'text', value: title }] });
        return;
      }
      if (tag === 'chname') {
        const zh = String(props.namezh ?? props.nameZh ?? '');
        node.tagName = 'p';
        node.properties = { className: ['ch-name'] };
        node.children = zh ? [{ type: 'element', tagName: 'strong', properties: {}, children: [{ type: 'text', value: zh }] }] : [];
        return;
      }
      if (tag === 'chmeet') {
        const desc = String(props.desc ?? '');
        const title = [props.nametitle, props.namemain].filter(Boolean).join(' ');
        node.tagName = 'div';
        node.properties = { className: ['ch-meet'] };
        const lines = desc.replace(/<(?!br)[^>]+>/g, '').split(/<br\s*\/?>/);
        const para = lines.flatMap((l, i) => (i ? [{ type: 'element', tagName: 'br', properties: {}, children: [] }] : []).concat({ type: 'text', value: l }));
        node.children = [
          ...(title ? [{ type: 'element', tagName: 'p', properties: {}, children: [{ type: 'element', tagName: 'strong', properties: {}, children: [{ type: 'text', value: title }] }] }] : []),
          { type: 'element', tagName: 'p', properties: {}, children: para },
        ];
        return;
      }

      if (!ALLOWED.has(node.tagName)) {
        // 不認得的元件：拿掉外殼，留下內容
        parent.children.splice(index, 1, ...(node.children ?? []));
        return [SKIP, index];
      }

      // 屬性白名單
      const keep = KEEP_ATTR[node.tagName] ?? [];
      const next = {};
      for (const k of keep) if (props[k] !== undefined) next[k] = props[k];
      const cls = (props.className ?? []).filter((c) => /^(callout|tip|info|warning|danger|note|callout-title|spo|icon-label|ending-text|tab|tab-title|ch-name|ch-meet|footnotes|data-footnote-backref)$/.test(c));
      if (cls.length) next.className = cls;
      if (props.dataSpoiler !== undefined) next.dataSpoiler = '';
      // 保留原文的錨點（註腳，以及 <td id="思想戰"> 這類給內文連結跳轉用的 id）
      if (props.id && String(props.id).trim()) next.id = String(props.id).trim();
      if (node.tagName === 'a') {
        const href = String(props.href ?? '');
        const to = href ? link(href) : null;
        if (!to) {
          parent.children.splice(index, 1, ...(node.children ?? []));
          return [SKIP, index];
        }
        next.href = to;
        if (/^https?:/.test(to) && !to.includes('/LOM-note/')) Object.assign(next, { target: '_blank', rel: 'noopener' });
      }
      if (/^h[2-4]$/.test(node.tagName)) {
        // VitePress 自訂錨點：## 標題 {#錨點}
        let custom = null;
        const last = node.children?.at(-1);
        const cm = last?.type === 'text' ? /\s*\{#([^}]+)\}\s*$/.exec(last.value) : null;
        if (cm) {
          custom = cm[1];
          last.value = last.value.slice(0, cm.index);
        }
        const text = textOf(node).trim();
        let id = custom ?? (slugify(text) || 'section');
        const n = used.get(id) ?? 0;
        used.set(id, n + 1);
        if (n) id = `${id}-${n}`;
        next.id = id;
        headings.push({ level: Number(node.tagName[1]), text, id });
      }
      node.properties = next;
    });
  };

  // 沒有表頭的表格：第一列當表頭
  const headerRow = () => (tree) => {
    visit(tree, 'element', (node) => {
      if (node.tagName !== 'table') return;
      const rows = [];
      visit(node, 'element', (n) => { if (n.tagName === 'tr') rows.push(n); });
      if (!rows.length || rows.some((r) => r.children.some((c) => c.tagName === 'th'))) return;
      for (const c of rows[0].children) if (c.tagName === 'td') c.tagName = 'th';
    });
  };

  const file = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype, { allowDangerousHtml: true, footnoteLabel: '註腳', footnoteBackLabel: '回到內文' })
    .use(rehypeRaw)
    .use(transform)
    .use(headerRow)
    .use(rehypeStringify)
    .processSync(preprocess(src));
  let html = String(file)
    .replace(/<p>\s*<\/p>/g, '')
    .replace(/(\s*<br>\s*)+(<\/(?:blockquote|td|th|p|li)>)/g, '$2')
    .replace(/(<(?:blockquote[^>]*|td|th|p|li)>)(\s*<br>\s*)+/g, '$1');
  // 表格包一層，窄螢幕可以橫向捲動
  html = html.replace(/<table>/g, '<div class="table-wrap"><table>').replace(/<\/table>/g, '</table></div>');
  return { html, headings };
}

