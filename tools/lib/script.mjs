// 原 wiki 的「腳本式」事件內容 → 流程圖。
//
// 這種寫法沒有「A → B」，而是照順序寫步驟，用標題加清單表示分歧：
//
//   設置🚩「已聊崆峒派二」。          ← 一般步驟
//
//   檢定🚩拜夏侯蘭為師:               ← 標題 + 「• 條件: 結果」= 檢定節點
//   • 符合: 對話差分。
//   • 不符: 唐陞好感-1。
//
//   對決結果檢定:                     ← 單獨的標題 = 檢定節點，後面接的「X:」段落是它的分支
//
//   落敗:
//   • 修養+2、心相-10。
//   獲勝:
//   • 武學+2。
//   • 處世檢定:                       ← 清單裡的「X檢定:」+「1. 2.」= 巢狀檢定
//   1. 處世≤40: 對話差分。
//   2. 處世＞40: 對話差分。
//
//   觸發對決 🆚戰火閃電:             ← 對決：回合寫在清單裡
//   • 第1回合: 事件對話。
//
//   接「仙鶴迷蹤拳」階段。             ← 接其他階段、事件結束、生死簿：這條路到此為止
//
// 沒到終點的分支會接回下一個步驟。解析不了的寫法不會報錯，頁面一定會附原文。
//
// 同一格裡也可能夾著「A → B」寫法的段落（👉選項 + 「選項」、「X → Y」）：
// 連續的這種段落交給 wiki.mjs 的 buildGraph，再依順序接進來。

import { buildGraph, nodeKind } from './wiki.mjs';

const TERMINAL = [
  [/生死簿|汗青書/u, 'death'],
  [/結局|END/u, 'ending'],
  [/事件結束|結束事件|^結束$/u, 'end'],
  [/(接|回到?|返回|進入)(續)?「[^」]+」(階段|事件|選單)|(^|[，,、。\s])(接|回到?|返回)(續)?「[^」]+」|^接(續)?「[^」]+」/u, 'goto'],
];
const DIALOGUE = /^(僅)?(對話|事件對話|劇情|演出|立繪)(差分|不同)?[。.]?$|^無(效果|影響)[。.]?$/u;
const BATTLE_TITLE = /🆚|觸發(對決|決鬥|戰役|戰鬥)|⚔/u;
const CHECK_TITLE = /檢定|判定|選項|選單|議題|分歧|轉盤|天運|天命|擲骰|🎲/u;
const NON_CASE = /^(解鎖條件|出現條件|條件|我方狀態|敵方狀態|我方|敵方|備註|註)$/u;

const clean = (s) => s.replace(/[:：]\s*$/, '').replace(/[。.]\s*$/, '').trim();

/** 「X: Y」→ [X, Y]；只認第一個冒號，且 X 不能太長（避免把句中冒號當分隔）。 */
function splitCase(text) {
  const m = /^(.{1,60}?)[:：]\s*(.*)$/u.exec(text);
  if (!m) return null;
  // 「生死簿118:《鞭死》」這種冒號是名稱的一部分
  if (/生死簿\d*$|結局\d*$/u.test(m[1])) return null;
  return [m[1].trim(), m[2].trim()];
}

function terminalKind(text) {
  for (const [re, k] of TERMINAL) if (re.test(text)) return k;
  return null;
}

/** 一行的層級：0 一般、1「•」清單、2「1.」編號。 */
function tokenize(lines) {
  const blocks = [];
  let cur = [];
  cur.raw = [];
  for (const l of lines) {
    const raw = l.text.trim();
    if (!raw) {
      if (cur.length) blocks.push(cur);
      cur = [];
      cur.raw = [];
      continue;
    }
    cur.raw.push(l);
    let level = 0;
    let text = raw;
    if (/^[•·・]\s*/u.test(text)) {
      level = 1;
      text = text.replace(/^[•·・]\s*/u, '');
    } else if (/^\d{1,2}[.、)）]\s*/u.test(text)) {
      level = 2;
      text = text.replace(/^\d{1,2}[.、)）]\s*/u, '');
    }
    if (/^(※|註[:：]|\(註|（註)/u.test(text) || /^以下.{0,12}(分類|整理|說明).*(理解|參考)/u.test(text)) continue;
    if (text) cur.push({ level, text, effects: l.effects ?? [] });
  }
  if (cur.length) blocks.push(cur);
  return blocks;
}

const OPTION = /^[「【]/u;
const REFERENCE = /說明|技能|固有|簡介|介紹|資料|數值/u;
/** 「-----戰前階段-----」「--普通事件--」→ 標題；不是分隔線回傳 null */
function dividerTitle(block) {
  if (block.length !== 1) return null;
  const m = /^[-—=]{2,}\s*(.+?)\s*[-—=]{2,}$/u.exec(block[0].text);
  return m ? m[1] : null;
}
/** 這段是「A → B」寫法嗎：有箭頭，或是「👉選項：X」這類節點後面接「選項」。 */
function isArrowBlock(block) {
  const texts = block.raw.map((l) => l.text.replace(/^[•·・]\s*/u, '').trim());
  if (texts.some((t) => t.includes('→'))) return true;
  const first = texts[0] ?? '';
  return nodeKind(first) !== 'text' && !isHeader(first) && texts.slice(1).some((t) => OPTION.test(t));
}

/** 內容裡有腳本式的寫法（「X:」標題、「• X: Y」清單）嗎。只有「A → B」寫法的格子沿用 buildGraph。 */
export function hasScriptStyle(lines) {
  return tokenize(lines).some((b) => !isArrowBlock(b) && b.some((it) => isHeader(it.text) || (it.level > 0 && splitCase(it.text))));
}

/** 同一段裡依層級切成「這一層的行 + 它底下的行」。 */
function children(items, i) {
  const base = items[i].level;
  const out = [];
  let j = i + 1;
  while (j < items.length && items[j].level > base) out.push(items[j++]);
  return { kids: out, next: j };
}

function topLevel(items) {
  if (!items.length) return [];
  const min = Math.min(...items.map((x) => x.level));
  const out = [];
  for (let i = 0; i < items.length; ) {
    if (items[i].level === min) {
      const { kids, next } = children(items, i);
      out.push({ item: items[i], kids });
      i = next;
    } else {
      // 層級比第一行還深卻沒有標題（例如直接以編號開始）：當成同一層
      out.push({ item: items[i], kids: [] });
      i++;
    }
  }
  return out;
}

const isHeader = (text) => /[:：]\s*$/.test(text);

/**
 * 解析一串同層的行 → 敘述清單。
 * 敘述：act（步驟）、term（終點）、dec（檢定）、battle（對決）、hdr（沒有內容的標題，等後面的分支）、group（標題 + 內容，當作分支）
 */
function parseSeq(items) {
  const out = [];
  for (const { item, kids } of topLevel(items)) {
    if (isHeader(item.text)) {
      const title = clean(item.text);
      if (!kids.length) out.push({ t: 'hdr', title, effects: item.effects });
      else out.push(headerStmt(title, kids, item.effects));
      continue;
    }
    out.push(...actStmt(item.text, item.effects, kids));
  }
  return out;
}

function actStmt(text, effects, kids = []) {
  const stmts = [];
  const kind = terminalKind(text);
  const c = splitCase(text);
  if (kind) stmts.push({ t: 'term', kind, text: clean(text) });
  else if (c && DIALOGUE.test(c[1])) {
    // 「有🚩X: 對話差分。」只影響對話，不畫
  } else if (!DIALOGUE.test(text)) stmts.push({ t: 'act', text: clean(text), effects });
  if (kids.length) stmts.push(...parseSeq(kids));
  return stmts;
}

function headerStmt(title, kids, effects) {
  const rows = topLevel(kids);
  if (BATTLE_TITLE.test(title) && !/檢定/u.test(title)) {
    // 依原文順序：回合、其他步驟（例如「戰鬥初始血量: 檢定…」）
    const info = [];
    const steps = [];
    for (const { item, kids: sub } of rows) {
      const c = splitCase(item.text);
      if (c && /回合/u.test(c[0]) && !sub.length) steps.push({ round: { label: c[0], text: c[1] } });
      else if (/回合/u.test(item.text) && !c && !sub.length) steps.push({ round: { label: item.text, text: '' } });
      else if (c && NON_CASE.test(c[0])) info.push(`${c[0]}：${clean(c[1])}`);
      else if (isHeader(item.text) && sub.length) steps.push({ stmts: [headerStmt(clean(item.text), sub, item.effects)] });
      else steps.push({ stmts: actStmt(item.text, item.effects, sub) });
    }
    return { t: 'battle', title, info, steps };
  }

  // 每一行都是「X: Y」或「X:」+ 子項（X 本身不是另一個檢定）→ 分支
  const caseRows = rows.map(({ item, kids: sub }) => {
    const c = splitCase(item.text);
    if (!c) return null;
    const [label, rest] = c;
    if (NON_CASE.test(label)) return { meta: label, text: rest };
    if (!rest && !sub.length) return null;
    if (!rest && CHECK_TITLE.test(label)) return null; // 巢狀檢定，不是分支
    return { label, rest, sub, effects: item.effects };
  });
  const cases = caseRows.filter((c) => c && c.label);
  const allCases = caseRows.every((c) => c);
  if (allCases && cases.length && (CHECK_TITLE.test(title) || cases.length >= 2)) {
    const meta = caseRows.filter((c) => c.meta).map((c) => `${c.meta}：${clean(c.text)}`);
    return {
      t: 'dec',
      title,
      note: meta.join('；'),
      cases: cases.map((c) => caseOf(c.label, c.rest, c.sub, c.effects)),
    };
  }

  // 其他：標題 + 內容 → 分支（交給上一層組成檢定）
  const cond = [];
  const body = [];
  for (const { item, kids: sub } of rows) {
    const c = splitCase(item.text);
    if (c && NON_CASE.test(c[0]) && /條件/u.test(c[0])) cond.push(clean(c[1]));
    else body.push(item, ...sub);
  }
  return { t: 'group', title, cond: cond.join('；'), body: parseSeq(body), effects };
}

/** 一個分支：「X: Y」的 Y 或底下的子項。 */
function caseOf(label, rest, sub, effects) {
  const body = [];
  const eff = [...(effects ?? [])];
  if (rest) {
    // 「武學+5，虞小梅好感+5，接續以下。」→ 效果放在線上；「接「X」階段」→ 終點
    const r = rest.replace(/[，,]?\s*接續以下[。.]?$/u, '').trim();
    const kind = terminalKind(r);
    if (kind) {
      const m = /^(.*?)[，,]\s*((?:接|回|返回|進入|事件結束|結束).*)$/u.exec(r);
      if (m && !terminalKind(m[1])) {
        if (!DIALOGUE.test(m[1])) eff.push(clean(m[1]));
        body.push({ t: 'term', kind, text: clean(m[2]) });
      } else body.push({ t: 'term', kind, text: clean(r) });
    } else if (r && !DIALOGUE.test(r)) {
      eff.push(clean(r));
    }
  }
  if (sub?.length) body.push(...parseSeq(sub));
  return { label, effects: eff, body };
}

/** 把頂層敘述裡的 hdr／group 組成檢定。 */
function assemble(stmts) {
  const out = [];
  let open = null; // 還在收分支的檢定
  for (const s of stmts) {
    if (s.t === 'brk') {
      out.push(s); // 段落分隔：不打斷正在收分支的檢定
    } else if (s.t === 'sub') {
      out.push(s);
      open = null;
    } else if (s.t === 'seq') {
      out.push(...assemble(s.stmts));
      open = null;
    } else if (open && s.t === 'dec' && splitCase(s.title)) {
      // 「獲勝或平手: 再次檢定對決結果:」→ 上一個檢定的分支「獲勝或平手」，裡面是另一個檢定
      const [label, rest] = splitCase(s.title);
      s.title = rest;
      s.cases.forEach((c) => (c.body = assemble(c.body)));
      open.cases.push({ label, effects: [], body: [s] });
    } else if (s.t === 'hdr') {
      open = { t: 'dec', title: s.title, cases: [], implicit: false, effects: s.effects };
      out.push(open);
    } else if (s.t === 'group') {
      const c = { label: s.title, cond: s.cond, effects: s.effects ?? [], body: assemble(s.body) };
      if (!open) {
        open = { t: 'dec', title: null, cases: [], implicit: true };
        out.push(open);
      }
      open.cases.push(c);
    } else {
      if (s.t === 'dec') s.cases.forEach((c) => (c.body = assemble(c.body)));
      if (s.t === 'battle') s.steps.forEach((st) => st.stmts && (st.stmts = assemble(st.stmts)));
      out.push(s);
      open = null;
    }
  }
  // 沒收到分支的標題當成一般步驟
  return out.map((s) => (s.t === 'dec' && !s.cases.length ? { t: 'act', text: s.title, effects: s.effects ?? [] } : s));
}

/**
 * 腳本式內容 → { nodes, edges }。
 * @param lines toRich 的 lines
 * @param links toRich 的 links（用來讓「接「X」階段」節點連過去）
 */
export function buildScriptGraph(lines, links = []) {
  const nodes = [];
  const edges = [];
  const linkByText = new Map();
  for (const l of links) linkByText.set(l.text.replace(/[「」]/g, '').trim(), l.href);
  const node = (label, kind, extra = {}) => {
    const id = `s${nodes.length}`;
    nodes.push({ id, label, kind, ...extra });
    return id;
  };
  const connect = (opens, to) => {
    for (const o of opens) {
      if (o.from === to) continue;
      edges.push({ from: o.from, to, ...(o.label ? { label: o.label } : {}), ...(o.effects?.length ? { effects: o.effects } : {}) });
    }
  };

  const emitSeq = (stmts, opens) => {
    let cur = opens;
    let acts = []; // 連續的一般步驟合成一個節點
    const flush = () => {
      if (!acts.length) return;
      const kind = kindOf(acts[0].text);
      let label = acts.map((a) => a.text).join('\n');
      if (kind === 'battle') label = label.replace(/^觸發(對決|決鬥|戰役|戰鬥)\s*/u, '');
      const id = node(label, kind);
      connect(cur, id);
      cur = [{ from: id }];
      acts = [];
    };
    for (const s of stmts) {
      if (s.t === 'act' && s.kind) {
        flush();
        const id = node(s.text, s.kind);
        connect(cur, id);
        cur = [{ from: id }];
        continue;
      }
      if (s.t === 'act') {
        acts.push(s);
        continue;
      }
      if (s.t === 'brk') {
        flush(); // 不同段落的步驟不合併
        continue;
      }
      flush();
      cur = emit(s, cur);
    }
    flush();
    return cur;
  };

  const emit = (s, opens) => {
    if (s.t === 'term') {
      const m = /「([^」]+)」/u.exec(s.text);
      const href = m ? linkByText.get(m[1].trim()) : undefined;
      const id = node(s.text, s.kind, href ? { href } : {});
      connect(opens, id);
      return [];
    }
    if (s.t === 'battle') {
      const label = [s.title.replace(/^觸發(對決|決鬥|戰役|戰鬥)\s*/u, ''), ...s.info].join('\n');
      const id = node(label, 'battle');
      connect(opens, id);
      let cur = [{ from: id }];
      for (const st of s.steps) {
        if (st.stmts) {
          cur = emitSeq(st.stmts, cur);
          continue;
        }
        const r = st.round;
        const text = clean(r.text);
        if (!text || DIALOGUE.test(text)) continue; // 只有對話的回合不畫
        const rid = node(`${r.label}：${text.replace(/^事件對話[，,]\s*/u, '')}`, terminalKind(text) ?? 'round');
        connect(cur, rid);
        cur = [{ from: rid }];
      }
      return cur;
    }
    if (s.t === 'sub') return emitArrow(s.lines, opens);
    if (s.t === 'dec') {
      const title = s.title ? s.title : '條件';
      if (s.cases.every((c) => !c.body.length && !c.effects.length)) {
        // 每個分支都只有對話不同：縮成一個步驟
        const id = node(`${title}（只影響對話）`, 'check');
        connect(opens, id);
        return [{ from: id }];
      }
      const label = s.note ? `${title}\n${s.note}` : title;
      const id = node(label, 'check');
      connect(opens, id);
      let out = [];
      const many = s.cases.length > 6;
      for (const c of s.cases) {
        const edgeLabel = c.cond ? `${c.label}（${c.cond}）` : c.label;
        if (many && c.body.length === 1 && c.body[0].t === 'term' && !c.effects.length) {
          // 選單類（很多分支、每支直接接到別的階段）：分支名稱放進節點，線上不放字
          const t = c.body[0];
          const m = /「([^」]+)」/u.exec(t.text);
          const href = m ? linkByText.get(m[1].trim()) : undefined;
          connect([{ from: id }], node(`${clean(edgeLabel)}\n→ ${t.text}`, t.kind, href ? { href } : {}));
          continue;
        }
        out = out.concat(emitSeq(c.body, [{ from: id, label: clean(edgeLabel), effects: c.effects }]));
      }
      if (s.implicit && s.cases.length === 1) out.push({ from: id, label: '否則' });
      return out;
    }
    return opens;
  };

  // 「A → B」段落：整串交給 buildGraph（段落之間靠同名節點相連），再把各個連通塊依序串起來
  const emitArrow = (allLines, opens) => {
    // 「→ 接「X」階段」這種只有去處的行 buildGraph 不收：拿出來，等其他段落接完再接上
    const tails = [];
    const subLines = allLines.filter((l) => {
      const m = /^[•·・]?\s*→\s*(.+)$/u.exec(l.text.trim());
      if (m) tails.push(m[1].trim());
      return !m;
    });
    const withTails = (cur) => {
      for (const t of tails) {
        const kind = terminalKind(t);
        const id = node(clean(t), kind ?? kindOf(t));
        connect(cur, id);
        cur = kind ? [] : [{ from: id }];
      }
      return cur;
    };
    const g = buildGraph(subLines);
    if (!g.nodes.length) return withTails(opens);
    if (!g.nodes.length) return opens;
    const map = new Map();
    for (const n of g.nodes) {
      const kind = n.kind === 'text' ? kindOf(n.label) : n.kind;
      map.set(n.id, node(n.label, terminalKind(n.label) === 'goto' ? 'goto' : kind, n.effects ? { effects: n.effects } : {}));
    }
    for (const e of g.edges) edges.push({ ...e, from: map.get(e.from), to: map.get(e.to) });
    // 連通塊
    const parent = new Map(g.nodes.map((n) => [n.id, n.id]));
    const find = (x) => (parent.get(x) === x ? x : find(parent.get(x)));
    for (const e of g.edges) parent.set(find(e.from), find(e.to));
    const comps = [];
    const seen = new Map();
    for (const n of g.nodes) {
      const r = find(n.id);
      if (!seen.has(r)) {
        seen.set(r, comps.length);
        comps.push([]);
      }
      comps[seen.get(r)].push(n);
    }
    const hasIn = new Set(g.edges.map((e) => e.to));
    const hasOut = new Set(g.edges.map((e) => e.from));
    const END = new Set(['end', 'death', 'ending']);
    let cur = opens;
    for (const comp of comps) {
      const entry = comp.find((n) => !hasIn.has(n.id)) ?? comp[0];
      connect(cur, map.get(entry.id));
      cur = comp
        .filter((n) => !hasOut.has(n.id) && !END.has(n.kind) && !terminalKind(n.label))
        .map((n) => ({ from: map.get(n.id) }));
    }
    return withTails(cur);
  };

  const blocks = tokenize(lines);
  const stmts = [];
  for (let i = 0; i < blocks.length; i++) {
    if (i) stmts.push({ t: 'brk' });
    const div = dividerTitle(blocks[i]);
    if (div !== null) {
      // 「-----敵方固有技能及狀態-----」這類說明區塊：整區縮成一個節點；其他分隔線當成段落標記
      if (REFERENCE.test(div)) {
        const text = [];
        while (i + 1 < blocks.length && dividerTitle(blocks[i + 1]) === null) text.push(...blocks[++i].map((it) => clean(it.text)));
        stmts.push({ t: 'act', text: [div, ...text].join('\n'), kind: 'note' });
      } else stmts.push({ t: 'act', text: div, kind: 'section' });
      continue;
    }
    if (isArrowBlock(blocks[i])) {
      const sub = [...blocks[i].raw];
      while (i + 1 < blocks.length && isArrowBlock(blocks[i + 1])) sub.push({ text: '', effects: [] }, ...blocks[++i].raw);
      // 「→ 接「X」階段」只有去處的行：在原位置切開，當成一個步驟
      let part = [];
      for (const l of sub) {
        const m = /^[•·・]?\s*→\s*(.+)$/u.exec(l.text.trim());
        if (!m) {
          part.push(l);
          continue;
        }
        if (part.some((x) => x.text.trim())) stmts.push({ t: 'sub', lines: part });
        part = [];
        stmts.push(...actStmt(m[1].trim(), l.effects ?? []));
      }
      if (part.some((x) => x.text.trim())) stmts.push({ t: 'sub', lines: part });
    } else stmts.push(...parseSeq(blocks[i]));
  }
  const parsed = assemble(stmts);
  const stmtsFinal = parsed;
  const rest = emitSeq(stmtsFinal, []);
  // 最後還有沒接到東西的分支（例如「不符: 對話差分」）：接到一個共同的結尾
  if (rest.some((o) => o.label || o.effects?.length) && nodes.length) {
    connect(rest, node('（本階段結束）', 'end'));
  }
  return { nodes, edges };
}

function kindOf(text) {
  if (BATTLE_TITLE.test(text)) return 'battle';
  if (/^設置🚩|^🚩/u.test(text)) return 'flag';
  if (/^👉/u.test(text)) return 'choice';
  if (/^🎲/u.test(text)) return 'dice';
  if (/^💬/u.test(text)) return 'chat';
  if (/^☯/u.test(text)) return 'event';
  return 'text';
}
