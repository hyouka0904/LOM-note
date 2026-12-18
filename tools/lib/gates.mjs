// 好感門檻：從事件內容找出「某人好感 ≧ N」這類條件，連同同一句與上層的其他條件。
// 來源是本站事件（轉換自原 wiki 的事件頁），每筆都連回事件的那一段。

const CMP = '[≧≥>＞<＜≦≤]';
const HIT = new RegExp(`好感(?:度|總和)?\\s*(?:${CMP}|[（(]?(?:正向|負向)補正|\\d+(?:\\.\\d+)?\\s*星?\\s*(?:以上|以下))`);
const BONUS = /加值[：:][^。；;\n]*?好感/;
const DELIM = /[，,；;：:（()）→「」\s且或若、\]【】•]/;

const decode = (s) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
export const plain = (html) => decode(String(html ?? '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

/**
 * 一行文字裡，好感條件指到的人名。
 * 「處世<80且唐布衣好感≧40」→ 唐布衣；「李富貴+樊嘯天好感≧40」→ 李富貴、樊嘯天；
 * 「🎲天命（加值：唐布衣好感度）」→ 唐布衣。
 * @param {string} text 純文字
 * @param {string[]} names 人名（長的優先）
 * @returns {Set<string>}
 */
export function gatedNames(text, names) {
  const out = new Set();
  const take = (chunk) => {
    let rest = chunk;
    for (const n of names) {
      if (rest.includes(n)) {
        out.add(n);
        rest = rest.split(n).join('');
      }
    }
  };
  for (const m of text.matchAll(/好感/g)) {
    const after = text.slice(m.index);
    const before = text.slice(0, m.index);
    const bonus = BONUS.test(text.slice(Math.max(0, m.index - 40), m.index + 4));
    if (!HIT.test(after.slice(0, 12)) && !bonus) continue;
    // 往前找到斷句的地方；「+」連起來的名字一起算
    let i = before.length;
    while (i > 0 && !DELIM.test(before[i - 1])) i--;
    take(before.slice(i));
  }
  return out;
}

const STORY = /☯|🚩|結局|👉|🆚|觸發|成立|加入|離開|獲得|事件：|進入/;
const kindOf = (text, where, ctx = []) => {
  if (where === 'condition') return 'trigger';
  if (/加值[：:]|補正/.test(text)) return 'dice';
  if (ctx.some((c) => /對話差分/.test(c))) return 'dialog';
  // 看好感條件「之後」接的是什麼：劇情、數值還是對話
  const i = text.search(/好感/);
  const after = i >= 0 ? text.slice(i) : text;
  if (STORY.test(after)) return 'story';
  if (/[+\-－]\d/.test(after)) return 'effect';
  if (/對話差分|演出|僅對話|台詞/.test(after)) return 'dialog';
  if (/^☯/.test(text)) return 'story';
  return 'effect';
};

const HEAD = /^☯\s*事件[：:]\s*([^\s(（<：:]+)/;
const refRe = /☯\s*事件[：:]\s*([^\s(（<：:，,]+)/g;

/** 事件內容（以 <br> 分行、空行分段）拆成段落 */
function blocksOf(html) {
  const blocks = [[]];
  for (const raw of String(html ?? '').split(/<br\s*\/?>/)) {
    const text = plain(raw);
    if (!text) {
      if (blocks.at(-1).length) blocks.push([]);
      continue;
    }
    blocks.at(-1).push({ html: raw.trim(), text });
  }
  if (!blocks.at(-1).length) blocks.pop();
  return blocks.map((lines) => ({ lines, name: HEAD.exec(lines[0].text)?.[1] ?? null }));
}

/** 去掉行首箭頭與「：☯事件：X」，留下條件 */
const condText = (text, target) =>
  text
    .replace(/^[→•\-\s]+/, '')
    .replace(new RegExp(`[：:]?\\s*☯\\s*事件[：:]\\s*${target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}.*$`), '')
    .trim();

/**
 * 一列（階段）的事件內容裡，每一段是怎麼走到的。
 * @returns {(blockIndex: number) => string[]} 由上往下的條件鏈
 */
function chainer(blocks) {
  const refs = new Map();
  blocks.forEach((b, bi) =>
    b.lines.forEach((l, li) => {
      for (const m of l.text.matchAll(refRe)) {
        if (li === 0 && b.name === m[1]) continue;
        if (!refs.has(m[1])) refs.set(m[1], { bi, text: l.text });
      }
    }),
  );
  const chain = (bi, seen = new Set()) => {
    const b = blocks[bi];
    if (!b?.name || seen.has(bi)) return b?.name ? [b.name] : [];
    seen.add(bi);
    const r = refs.get(b.name);
    if (!r || r.bi === bi) return [b.name];
    const cond = condText(r.text, b.name);
    return [...chain(r.bi, seen), cond ? `${cond} → ${b.name}` : b.name];
  };
  return { chain, refs };
}

/** 同一段裡，這行上面最近的「XX：」小標題（例如「心上人非虞小梅:」） */
function labelsAbove(lines, li, limit = 2) {
  const out = [];
  for (let i = li - 1; i >= 0 && out.length < limit; i--) {
    const t = lines[i].text;
    if (/[:：]$/.test(t) && !HEAD.test(t)) out.unshift(t.replace(/^[•\-\d.\s]+/, '').replace(/[:：]$/, ''));
  }
  return out;
}

/** 這行指到的子事件與它們之後的段落 */
function afterOf(blocks, text, self = null) {
  const byName = new Map(blocks.map((b, i) => [b.name, i]).filter(([n]) => n));
  const queue = [...text.matchAll(refRe)].map((m) => m[1]).filter((n) => byName.has(n) && n !== self);
  const seen = new Set();
  const out = [];
  while (queue.length && out.length < 6) {
    const n = queue.shift();
    if (seen.has(n)) continue;
    seen.add(n);
    const b = blocks[byName.get(n)];
    out.push(b.lines.map((l) => l.html).join('<br>'));
    for (const l of b.lines.slice(1)) for (const m of l.text.matchAll(refRe)) if (byName.has(m[1])) queue.push(m[1]);
  }
  return out.length ? out.join('<br><br>') : null;
}

/** 長篇說明（劇情攻略）：依標題分段，每個清單項目一行 */
function sectionLines(html) {
  const out = [];
  let heading = null;
  const parts = String(html ?? '')
    .replace(/<(h[2-4])[^>]*>([\s\S]*?)<\/\1>/g, (_, __, t) => `\n@@H${plain(t)}\n`)
    .replace(/<\/?(li|p|ul|ol|tr|div|blockquote|br)[^>]*>/g, '\n')
    .split('\n');
  const lines = [];
  for (const raw of parts) {
    if (raw.startsWith('@@H')) {
      heading = raw.slice(3);
      lines.length = 0;
      continue;
    }
    const text = plain(raw);
    if (!text) continue;
    lines.push({ html: raw.trim(), text });
    out.push({ heading, lines: [...lines], li: lines.length - 1 });
  }
  return out;
}

/**
 * @param {{ id: string, title: string, time: object|null, rows: any[], sections: any[] }[]} events
 * @param {{ id: string, name: string }[]} people
 * @returns {Record<string, any[]>} 人物 id → 好感門檻
 */
/** 原 wiki 常用稱呼 */
const ALIASES = { 大師兄: '唐布衣', 二師兄: '唐錚', 三師兄: '唐陞', 四師兄: '唐惟元', 小師妹: '唐默鈴' };

export function collectGates(events, people) {
  const nameToId = new Map();
  for (const p of people) {
    if (p.id === 'player') continue;
    for (const n of p.name.split('/')) if (n.length >= 2 && !nameToId.has(n)) nameToId.set(n, p.id);
  }
  for (const [alias, name] of Object.entries(ALIASES)) if (nameToId.has(name) && !nameToId.has(alias)) nameToId.set(alias, nameToId.get(name));
  const names = [...nameToId.keys()].sort((a, b) => b.length - a.length);
  const out = {};
  const add = (ids, entry) => {
    for (const id of ids) {
      const list = (out[id] ??= []);
      if (!list.some((e) => e.event === entry.event && e.text === entry.text && e.anchor === entry.anchor)) list.push(entry);
    }
  };
  const idsOf = (text) => [...new Set([...gatedNames(text, names)].map((n) => nameToId.get(n)))];

  for (const ev of events) {
    const base = { event: ev.id, title: ev.title, time: ev.time ?? null };
    for (const r of ev.rows ?? []) {
      const stage = r.name ?? null;
      const anchor = r.anchor ?? null;
      const trig = plain(r.condition);
      const top = trig && trig !== '-' ? [`觸發：${trig}`] : [];
      // 觸發條件本身就有好感門檻：整個階段都受影響
      const ti = trig ? idsOf(trig) : [];
      if (ti.length) add(ti, { ...base, stage, anchor, kind: 'trigger', where: 'condition', chain: [], text: trig, html: r.condition, after: null });

      const blocks = blocksOf(r.content);
      const { chain } = chainer(blocks);
      blocks.forEach((b, bi) =>
        b.lines.forEach((l, li) => {
          const ids = idsOf(l.text);
          if (!ids.length) return;
          const ctx = [...top, ...chain(bi), ...labelsAbove(b.lines, li)];
          if (li === 0 && b.name && ctx.at(-1)?.endsWith(b.name)) ctx.pop();
          add(ids, { ...base, stage, anchor, kind: kindOf(l.text, 'content', ctx), where: 'content', chain: ctx, text: l.text, html: l.html, after: afterOf(blocks, l.text, li === 0 ? b.name : null) });
        }),
      );
      for (const raw of String(r.notes ?? '').split(/<br\s*\/?>/)) {
        const text = plain(raw);
        const ids = text ? idsOf(text) : [];
        if (ids.length) add(ids, { ...base, stage, anchor, kind: kindOf(text, 'notes'), where: 'notes', chain: top, text, html: raw.trim(), after: null });
      }
    }
    for (const s of ev.sections ?? []) {
      if (s.rows) continue;
      for (const { heading, lines, li } of sectionLines(s.html)) {
        const l = lines[li];
        const ids = idsOf(l.text);
        if (!ids.length) continue;
        const ctx = [heading ?? s.heading, ...labelsAbove(lines, li)].filter(Boolean);
        add(ids, { ...base, stage: null, anchor: null, kind: kindOf(l.text, 'section', ctx), where: 'section', chain: ctx, text: l.text, html: l.html, after: null });
      }
    }
  }
  return out;
}
