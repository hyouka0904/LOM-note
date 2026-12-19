// 把原 wiki 的事件 Markdown 轉成本站用的資料。
// 只產生我們自己組的 HTML（<br>、<a>、<span class="eff">），原始 HTML 一律當文字處理。

const ENTITIES = { '&lt;': '<', '&gt;': '>', '&amp;': '&', '&nbsp;': ' ', '&quot;': '"', '&#39;': "'" };

export function decode(s) {
  return s.replace(/&(lt|gt|amp|nbsp|quot|#39);/g, (m) => ENTITIES[m]);
}

export function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** 檔名 `Y-MM-X-標題` → { id, title, time }；`0-0-0` 代表不限時間。 */
export function parseFilename(name) {
  const m = /^(\d+)-(\d+)-(\d+)-(.+?)\.md$/.exec(name);
  if (!m) return null;
  const [y, mo, x] = [m[1], m[2], m[3]].map(Number);
  const id = name.replace(/\.md$/, '');
  const time = y === 0 ? null : { year: y, month: mo, xun: x };
  return { id, title: m[4], time };
}

export function parseFrontmatter(src) {
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(src);
  if (!m) return { data: {}, body: src };
  const data = {};
  let list = null; // 「key:」後面接「    - 值」的清單
  for (const line of m[1].replace(/\r/g, '').split('\n')) {
    const kv = /^(\w+):\s*(.*)$/.exec(line);
    const item = /^\s+-\s+(.+)$/.exec(line);
    if (kv) {
      list = null;
      if (kv[2] !== '') data[kv[1]] = kv[2].trim();
      else data[kv[1]] = list = [];
    } else if (item && list) list.push(item[1].trim());
  }
  for (const k of Object.keys(data)) if (Array.isArray(data[k]) && !data[k].length) delete data[k];
  return { data, body: src.slice(m[0].length) };
}

/**
 * wiki 內連結 → 本站或原 wiki 的網址。
 * resolveEvent(id) 回傳本站事件頁網址，找不到就連回原 wiki。
 */
export function makeLinker({ wikiBase, resolveEvent, resolveTitle = () => null, resolvePath = () => null }) {
  return (href) => {
    // [[標題]] 寫法：找得到頁面才給連結，否則只留文字
    if (href.startsWith('wiki:')) return resolveTitle(href.slice(5));
    if (/^https?:\/\//.test(href)) return href;
    if (href.startsWith('#')) return href;
    const ev = /^\/event\/simple\/([^#?]+?)(?:\.md)?(#.*)?$/.exec(href);
    if (ev) {
      const local = resolveEvent(decodeURIComponent(ev[1]));
      if (local) return local + (ev[2] ?? '');
    }
    if (href.startsWith('/')) {
      // 本站有的頁面（人物、參考條目）連到本站
      const m = /^([^#?]*?)(?:\.md|\.html)?\/?(#.*)?$/.exec(decodeURI(href));
      const local = m ? resolvePath(m[1].replace(/^\/+/, '').replace(/\/index$/, '')) : null;
      if (local) return local.includes('#') ? local : local + (m[2] ? encodeURI(m[2]).replace(/%25/g, '%') : '');
      return wikiBase.replace(/\/$/, '') + href;
    }
    return href;
  };
}

const P = { link: '\u0001', eff: '\u0002', end: '\u0003', spo: '\u0004', spc: '\u0005' };

/**
 * 原 wiki 的一段 HTML／Markdown 混合內容 → { html, lines }。
 * lines 是去掉標籤後的每一行（含效果），給流程圖解析用。
 */
export function toRich(raw, link) {
  const links = [];
  const effs = [];
  let s = raw.replace(/\r/g, '');
  // 換行
  s = s.replace(/\s*<br\s*\/?>\s*/gi, '\n');
  s = s.replace(/<\/?(li|p|div|ul|ol)\b[^>]*>/gi, '\n');
  // 原 wiki 的 [[標題]]、[[標題|顯示文字]]
  s = s.replace(/\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/g, (_, t, label) => {
    const text = (label ?? t).trim();
    const href = link(`wiki:${t.trim()}`);
    if (!href) return text;
    links.push({ text, href });
    return `${P.link}${links.length - 1}${P.end}`;
  });
  // 劇透 ||文字||
  s = s.replace(/\|\|([^|\n]+)\|\|/g, `${P.spo}$1${P.spc}`);
  // Markdown 連結（[文字](網址)）
  s = s.replace(/\[([^\]\n]*)\]\(([^)\s]+)\)/g, (_, t, h) => {
    links.push({ text: t, href: link(h) });
    return `${P.link}${links.length - 1}${P.end}`;
  });
  // HTML 連結
  s = s.replace(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_, h, t) => {
    links.push({ text: t.replace(/<[^>]+>/g, ''), href: link(h) });
    return `${P.link}${links.length - 1}${P.end}`;
  });
  // 帶效果的文字：<span title="效果">文字</span>
  s = s.replace(/<span\b[^>]*title="([^"]*)"[^>]*>([\s\S]*?)<\/span>/gi, (_, t, inner) => {
    const eff = normEffect(decode(t));
    if (!eff) return inner;
    effs.push(eff);
    return `${inner}${P.eff}${effs.length - 1}${P.end}`;
  });
  // 其他標籤一律拿掉，只留文字
  s = s.replace(/<\/?[A-Za-z][^>]*>/g, '');
  s = decode(s);
  // Markdown 粗體、清單符號
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '$1');

  const lines = s
    .split('\n')
    .map((l) => l.replace(/^\s*[-*]\s+/, '• ').replace(/[ \t]+/g, ' ').trim());
  // 去掉頭尾空行、連續空行
  const compact = [];
  for (const l of lines) {
    if (l === '' && (compact.length === 0 || compact.at(-1) === '')) continue;
    compact.push(l);
  }
  while (compact.at(-1) === '') compact.pop();

  const plain = (l) =>
    l
      .replace(new RegExp(`${P.link}(\\d+)${P.end}`, 'g'), (_, i) => links[i].text)
      .replace(new RegExp(`${P.eff}\\d+${P.end}`, 'g'), '')
      .replace(new RegExp(`[${P.spo}${P.spc}]`, 'g'), '')
      .trim();
  const lineEffects = (l) => [...l.matchAll(new RegExp(`${P.eff}(\\d+)${P.end}`, 'g'))].map((m) => effs[m[1]]);

  const html = compact
    .map((l) =>
      escapeHtml(l)
        .replace(new RegExp(`${P.link}(\\d+)${P.end}`, 'g'), (_, i) => {
          const { text, href } = links[i];
          const ext = /^https?:/.test(href) ? ' target="_blank" rel="noopener"' : '';
          return `<a href="${escapeHtml(href)}"${ext}>${escapeHtml(text)}</a>`;
        })
        .replace(new RegExp(`${P.eff}(\\d+)${P.end}`, 'g'), (_, i) => `<span class="eff">${escapeHtml(effs[i])}</span>`)
        .replace(new RegExp(P.spo, 'g'), '<span class="spo" data-spoiler>')
        .replace(new RegExp(P.spc, 'g'), '</span>'),
    )
    .join('<br>');

  return {
    html,
    lines: compact.map((l) => ({ text: plain(l), effects: lineEffects(l) })),
    links,
  };
}

function normEffect(t) {
  return t
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
    .join('；');
}

/** 把 body 切成表格與表格以外的 Markdown 區段。 */
export function splitBody(body) {
  const parts = [];
  const re = /<table\b[\s\S]*?<\/table>/gi;
  let last = 0;
  for (const m of body.matchAll(re)) {
    if (m.index > last) parts.push({ kind: 'md', src: body.slice(last, m.index) });
    parts.push({ kind: 'table', src: m[0] });
    last = m.index + m[0].length;
  }
  if (last < body.length) parts.push({ kind: 'md', src: body.slice(last) });
  return parts;
}

/** 表格 → { headers, rows: [{ id, cells: [raw] }] } */
export function parseTable(src) {
  const headers = [...src.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map((m) => m[1].replace(/<[^>]+>/g, '').trim());
  const rows = [];
  for (const tr of src.matchAll(/<tr\b(?![^>]*timeline-header)[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [];
    let id = null;
    for (const td of tr[1].matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)) {
      const idm = /id\s*=\s*"([^"]+)"/.exec(td[1]);
      if (idm && id === null) id = idm[1];
      cells.push(td[2]);
    }
    if (cells.length) rows.push({ id, cells });
  }
  return { headers, rows };
}

/** 表格以外的 Markdown：依 `##` 標題切段。 */
export function parseSections(md) {
  const out = [];
  let cur = null;
  for (const line of md.split('\n')) {
    const h = /^#{2,4}\s+(.+?)\s*$/.exec(line);
    if (h) {
      cur = { heading: h[1], src: '' };
      out.push(cur);
    } else if (/^#\s/.test(line)) {
      continue; // 頁面大標題（frontmatter title）
    } else {
      if (!cur) {
        cur = { heading: null, src: '' };
        out.push(cur);
      }
      cur.src += line + '\n';
    }
  }
  return out.filter((s) => s.src.trim() !== '' || s.heading);
}

// ---------- 流程圖 ----------

const KINDS = [
  [/^👉選[擇項]/u, 'choice'],
  [/^☯/u, 'event'],
  [/^⚔️?/u, 'battle'],
  [/^🆚/u, 'battle'],
  [/^🎲/u, 'dice'],
  [/^💬/u, 'chat'],
  [/^(事件結束|結束)$/u, 'end'],
  [/^設置🚩|^🚩/u, 'flag'],
  [/^(進入)?(生死簿|汗青書)/u, 'death'],
  [/^(接|接續)?.*(結局|END)/u, 'ending'],
];

export function nodeKind(label) {
  for (const [re, k] of KINDS) if (re.test(label)) return k;
  return 'text';
}

const isNodeLabel = (s) => nodeKind(s) !== 'text';
const isOption = (s) =>
  /^[「【]/.test(s) || /^(獲勝|落敗|平手|勝利|失敗|符合|不符合?|其他|是|否)(?=$|[\s:：(（])/u.test(s);

/**
 * 原 wiki 的「A → B」寫法 → 有向圖。
 * 一段（空行分隔）裡：
 *   - 只有一個節點的行：設為來源，例如「🎲天運：驚嚇指數」
 *   - 「A → B」且後面接選項：A 是來源、B 是預設去處，選項是 A→B 的邊
 *   - 選項行（「…」或【…】開頭）：從來源連出去，選項自己有 → 的話照它的去處
 * 解析不了的行不會報錯，只是不進圖；頁面一定會同時顯示原文。
 */
export function buildGraph(lines) {
  const nodes = new Map();
  const edges = [];
  const node = (label) => {
    const key = label.replace(/\s+/g, '');
    if (!nodes.has(key)) nodes.set(key, { id: `n${nodes.size}`, label, kind: nodeKind(label) });
    return nodes.get(key).id;
  };
  const addEdge = (from, to, label, effects) => {
    if (from === to) return;
    edges.push({ from, to, ...(label ? { label } : {}), ...(effects?.length ? { effects } : {}) });
  };

  const blocks = [];
  let cur = [];
  for (const l of lines) {
    if (l.text === '') {
      if (cur.length) blocks.push(cur);
      cur = [];
    } else cur.push(l);
  }
  if (cur.length) blocks.push(cur);

  for (const block of blocks) {
    let source = null;
    let target = null;
    let header = null; // { parts, effects, used }
    let root = false; // 來源是單獨一行的節點：同段後面的「A → B」都從它分出去
    const flushHeader = () => {
      if (header && !header.used) chain(header.parts, header.effects);
      header = null;
    };
    const chain = (parts, effects, from = null) => {
      let prev = from;
      let used = false;
      parts.forEach((p) => {
        const id = node(p);
        if (prev) {
          addEdge(prev, id, null, used ? null : effects);
          used = true;
        }
        prev = id;
      });
      return prev;
    };

    for (const l of block) {
      const text = l.text.replace(/^•\s*/, '');
      if (/^📖|^※|^註|^\(|^（/u.test(text)) continue;
      const parts = text.split(/\s*→\s*/).map((p) => p.trim()).filter(Boolean);
      if (!parts.length) continue;

      if (isOption(parts[0]) && source) {
        // 選項
        if (header) header.used = true;
        const label = parts[0];
        const rest = parts.slice(1);
        if (rest.length) {
          const first = node(rest[0]);
          addEdge(source, first, label, l.effects);
          chain(rest.slice(1), null, first);
        } else if (target) {
          addEdge(source, target, label, l.effects);
        } else {
          // 選項沒寫去處：選項本身當成一個結果節點
          addEdge(source, node(label), null, l.effects);
        }
        continue;
      }

      if (parts.length === 1) {
        if (isNodeLabel(parts[0])) {
          flushHeader();
          source = node(parts[0]);
          target = null;
          root = true;
          if (l.effects.length) nodes.get(parts[0].replace(/\s+/g, '')).effects = l.effects;
        }
        continue;
      }

      // 「A → B …」
      if (source && root && !header && isNodeLabel(parts[0])) {
        // 例：「☯事件：留學與否」下一行「☯事件：退席 → 事件結束」
        chain(parts, l.effects, source);
        continue;
      }
      flushHeader();
      root = false;
      source = node(parts[0]);
      target = node(parts.at(-1));
      header = { parts, effects: l.effects, used: false };
    }
    flushHeader();
  }

  return { nodes: [...nodes.values()], edges };
}

/** 新格式（有「階段名稱」欄）的事件：從「接「X」階段」的連結建立階段之間的圖。 */
export function stageGraph(stages) {
  const ids = new Map(stages.map((s, i) => [s.anchor ?? s.name, i]));
  const edges = [];
  const byName = new Map(stages.map((s, i) => [s.name, i]));
  const add = (from, to) => {
    if (to !== undefined && from !== undefined && to !== from && !edges.some((e) => e.from === from && e.to === to)) edges.push({ from, to });
  };
  stages.forEach((s, i) => {
    // 觸發條件寫「曾觸發「X」」：X → 這個階段
    for (const m of (s.condition ?? '').matchAll(/(?:曾觸發|完成|接續)「([^」]+)」/gu)) add(byName.get(m[1]), i);
    for (const l of s.links) {
      if (!l.href.startsWith('#')) continue;
      add(i, ids.get(decodeURIComponent(l.href.slice(1))));
    }
  });
  return edges;
}

/**
 * 有 rowspan／colspan 的表格 → 二維格子，每格是原始 HTML（合併的格子會重複出現）。
 * 只看 <tbody>；沒有 <tbody> 就看全部 <tr>（略過含 <th> 的列）。
 */
export function parseGrid(src) {
  const bodyM = /<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i.exec(src);
  const body = bodyM ? bodyM[1] : src;
  const grid = [];
  let r = 0;
  for (const tr of body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    if (/<th\b/i.test(tr[1])) continue;
    grid[r] ??= [];
    let c = 0;
    for (const td of tr[1].matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)) {
      while (grid[r][c] !== undefined) c++;
      const rs = Number(/rowspan\s*=\s*"?(\d+)/i.exec(td[1])?.[1] ?? 1);
      const cs = Number(/colspan\s*=\s*"?(\d+)/i.exec(td[1])?.[1] ?? 1);
      for (let i = 0; i < rs; i++) {
        grid[r + i] ??= [];
        for (let j = 0; j < cs; j++) grid[r + i][c + j] = td[2];
      }
      c += cs;
    }
    r++;
  }
  return grid;
}

/** 從一段原始 HTML 抓出連到 /event/simple/ 的事件 id。 */
export function eventLinks(raw) {
  return [...raw.matchAll(/\]\(\/event\/simple\/([^)#?]+)[^)]*\)|href="\/event\/simple\/([^"#?]+)/g)].map((m) =>
    decodeURIComponent(m[1] ?? m[2]).replace(/\.md$/, ''),
  );
}
