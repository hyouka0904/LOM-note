// 活俠傳存檔解讀：把 parseNrbf 的結果整理成「事件時間軸」與「人物狀態」。
// 只在瀏覽器裡跑，存檔不會上傳。對照表 db 由 tools/build-save-db.mjs 產生（src/data/save-db.json）。

import { parseNrbf, type NObject, type Value } from './nrbf.ts';

// ---------- 對照表型別 ----------
export interface DbTrigger {
  id: string;
  name: string;
  script?: string; // 開頭劇本（小寫）
  mission?: string;
  missionName?: string;
  type?: string;
  min?: string; // "Y-MM-X"
  max?: string;
  sheet?: string;
}
export interface SaveDb {
  source: { name: string; url: string; repo: string; commit: string | null; gameVersion: string | null };
  triggers: DbTrigger[];
  scripts: Record<string, [string, number]>;
  stats: Record<string, string>;
  statLevels: Record<string, string>;
  sheets: Record<string, string>;
  chars: Record<string, [string, string?]>;
  lovers: Record<string, string>;
  titles: Record<string, string>;
  books: Record<string, [string, string?]>;
  talents: Record<string, string>;
  miscs: Record<string, string>;
  specials: Record<string, string>;
  equips: Record<string, string>;
  options: Record<string, string>;
}

// ---------- 遊戲時間 ----------
/** 旬序號：1 年 4 月上旬 = 1*36 + 3*3 + 0。可比大小、可加減。 */
export type Tick = number;
export const toTick = (y: number, m: number, x: number): Tick => y * 36 + (m - 1) * 3 + (x - 1);
export function parseTime(s: string | undefined | null): Tick | null {
  if (!s) return null;
  const m = /^(\d+)-(\d+)-(\d)$/.exec(s);
  return m ? toTick(+m[1], +m[2], +m[3]) : null;
}
export function fromTick(t: Tick): { year: number; month: number; xun: number } {
  return { year: Math.floor(t / 36), month: Math.floor((t % 36) / 3) + 1, xun: (t % 3) + 1 };
}
const XUN = ['上旬', '中旬', '下旬'];
export function tickLabel(t: Tick): string {
  const { year, month, xun } = fromTick(t);
  return `${year}年${month}月${XUN[xun - 1]}`;
}
export function tickKey(t: Tick): string {
  const { year, month, xun } = fromTick(t);
  return `${year}-${String(month).padStart(2, '0')}-${xun}`;
}

// ---------- 讀檔 ----------
export interface SaveFile {
  name: string;
  slot: number | null;
  game: NObject;
}

/** 讀一個 .dat；自動存檔外面多包一層 AutoGameSave{Slot, GameSave}。 */
export function readSave(name: string, buf: ArrayBuffer | Uint8Array): SaveFile {
  const root = parseNrbf(buf);
  if (!root || typeof root !== 'object' || Array.isArray(root)) throw new Error('不是活俠傳存檔');
  const o = root as NObject;
  if (o.$type.startsWith('Mortal.Core.AutoGameSave') && o.GameSave && typeof o.GameSave === 'object') {
    return { name, slot: typeof o.Slot === 'number' ? o.Slot : null, game: o.GameSave as NObject };
  }
  if (o.$type.startsWith('Mortal.Core.GameSave')) return { name, slot: null, game: o };
  throw new Error(`不是活俠傳存檔（${o.$type}）`);
}

const arr = (v: Value | undefined): NObject[] => (Array.isArray(v) ? (v as NObject[]) : []);
const num = (v: Value | undefined): number => (typeof v === 'number' ? v : typeof v === 'bigint' ? Number(v) : 0);
const str = (v: Value | undefined): string => (typeof v === 'string' ? v : '');
const enumVal = (v: Value | undefined): number => (v && typeof v === 'object' && !Array.isArray(v) ? num((v as NObject).value__) : num(v));

export function gameTick(g: NObject): Tick {
  return toTick(num(g.CurrentYear), num(g.CurrentMonth), enumVal(g.CurrentStage) || 1);
}

/** .NET DateTime.Ticks（存檔當下的電腦時間）→ Date。遊戲存的是本機時間，這裡直接當成本機時間顯示。 */
export function realTime(g: NObject): Date | null {
  const t = g.TimeTick;
  const n = typeof t === 'bigint' ? t : typeof t === 'string' && /^\d+$/.test(t) ? BigInt(t) : null;
  if (n === null) return null;
  const ms = Number((n - 621355968000000000n) / 10000n);
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? null : new Date(d.getTime() + d.getTimezoneOffset() * 60000);
}

export const storyKeys = (g: NObject): string[] => arr(g.StorySave).map((s) => str(s.Key));

// ---------- 劇本 ID ----------
/**
 * 存檔的劇情紀錄是「劇本 ID + 行號」：S0017_02_003、Ch_1_2_1_005、Meet_Option_F_01_01_001、S0017_04_Break_003。
 * 換成對照表的劇本 ID（小寫）：s0017_02、ch1_2_1、meeting_option_f_01_01、s0017_04。
 */
export function scriptOf(key: string, scripts: Record<string, unknown>): string | null {
  let b = key.replace(/_\d+$/, '').toLowerCase();
  b = b.replace(/^ch_(\d+)_/, 'ch$1_').replace(/^meet_/, 'meeting_');
  const tries = [b, b.replace(/_break(?=_|$)/, '')];
  let x = b;
  while (x.includes('_')) {
    x = x.slice(0, x.lastIndexOf('_'));
    tries.push(x);
  }
  return tries.find((t) => t in scripts) ?? null;
}

// ---------- 事件時間軸 ----------
export interface TimelineScene {
  id: string; // 劇本 ID（小寫）或無法對照時的原始 key
  name: string;
  firstKey: string;
}
export interface TimelineEntry {
  index: number;
  /** 這段第一筆劇情紀錄在存檔清單中的位置（判斷某個存檔當下是否已發生：start < 該存檔的紀錄數） */
  start: number;
  trigger: DbTrigger | null;
  scenes: TimelineScene[];
  /** 這段是否含觸發的開頭劇本（不含的多半是可重複的後續，例如每月例會的選項） */
  anchored: boolean;
  window: [Tick | null, Tick | null]; // 觸發本身的時間窗
  /** 推估的發生時間範圍（含） */
  from: Tick | null;
  to: Tick | null;
  /** 第一次出現在哪個存檔（多存檔時） */
  firstSeen?: string;
  windowIgnored?: boolean;
}

export interface Timeline {
  entries: TimelineEntry[];
  /** 合併時用到的存檔，依遊戲進度排序 */
  saves: { name: string; tick: Tick; count: number }[];
  /** 不是同一條存檔線、沒合併進來的檔 */
  skipped: string[];
}

const isPrefix = (a: string[], b: string[]) => a.length <= b.length && a.every((k, i) => b[i] === k);

/** 把一或多個存檔合併成一條時間軸。存檔之間要是同一路玩下來的（劇情紀錄互為前綴），否則跳過。 */
export function buildTimeline(files: SaveFile[], db: SaveDb): Timeline {
  const list = files
    .map((f) => ({ f, keys: storyKeys(f.game), tick: gameTick(f.game) }))
    .sort((a, b) => a.keys.length - b.keys.length || a.tick - b.tick);
  if (!list.length) return { entries: [], saves: [], skipped: [] };
  const main = list[list.length - 1];
  const used = list.filter((s) => isPrefix(s.keys, main.keys));
  const skipped = list.filter((s) => !used.includes(s)).map((s) => s.f.name);

  // 每個 key 位置的上下界（來自存檔）：在存檔 A 沒有、在 B 有的，發生在 A 的時間之後、B 的時間之前（含）
  const keyLo: (Tick | null)[] = new Array(main.keys.length).fill(null);
  const keyHi: (Tick | null)[] = new Array(main.keys.length).fill(main.tick);
  const keySeen: string[] = new Array(main.keys.length).fill(main.f.name);
  let start = 0;
  let prevTick: Tick | null = null;
  for (const s of used) {
    for (let i = start; i < s.keys.length; i++) {
      keyLo[i] = prevTick;
      keyHi[i] = s.tick;
      keySeen[i] = s.f.name;
    }
    start = Math.max(start, s.keys.length);
    prevTick = s.tick;
  }

  // 依觸發分段：連續同一觸發的劇本歸在一起
  const entries: TimelineEntry[] = [];
  const pos: { lo: Tick | null; hi: Tick | null }[] = [];
  let cur: TimelineEntry | null = null;
  main.keys.forEach((key, i) => {
    const sid = scriptOf(key, db.scripts);
    const info = sid ? db.scripts[sid] : null;
    const trIdx = info ? info[1] : -1;
    const trigger = trIdx >= 0 ? db.triggers[trIdx] : null;
    const sameGroup = cur && (trigger ? cur.trigger === trigger : !cur.trigger && cur.scenes[cur.scenes.length - 1].id === (sid ?? key));
    if (!sameGroup) {
      cur = {
        index: entries.length,
        start: i,
        trigger,
        scenes: [],
        anchored: false,
        window: [parseTime(trigger?.min), parseTime(trigger?.max)],
        from: null,
        to: null,
        firstSeen: keySeen[i],
      };
      entries.push(cur);
      pos.push({ lo: keyLo[i], hi: keyHi[i] });
    }
    const e = cur!;
    const id = sid ?? key;
    if (!e.scenes.some((s) => s.id === id)) e.scenes.push({ id, name: info ? info[0] : key, firstKey: key });
    pos[pos.length - 1].hi = keyHi[i];
  });

  for (const e of entries) {
    const head = e.trigger?.script;
    e.anchored = !!head && e.scenes.some((sc) => sc.id === head);
  }

  // 推估：前向取下界最大值、後向取上界最小值；有矛盾的時間窗（重複事件）就不採用，重算
  const ignored = new Set<number>();
  for (let round = 0; round <= entries.length; round++) {
    const n = entries.length;
    const from: (Tick | null)[] = new Array(n).fill(null);
    const to: (Tick | null)[] = new Array(n).fill(null);
    let lo: Tick | null = null;
    for (let i = 0; i < n; i++) {
      const w = ignored.has(i) ? null : entries[i].window[0];
      lo = maxT(lo, maxT(w, pos[i].lo));
      from[i] = lo;
    }
    let hi: Tick | null = null;
    for (let i = n - 1; i >= 0; i--) {
      const w = ignored.has(i) ? null : entries[i].window[1];
      hi = minT(hi, minT(w, pos[i].hi));
      to[i] = hi;
    }
    const bad = entries.findIndex((_, i) => from[i] !== null && to[i] !== null && from[i]! > to[i]!);
    if (bad < 0) {
      entries.forEach((e, i) => {
        e.from = from[i];
        e.to = to[i];
        e.windowIgnored = ignored.has(i);
      });
      break;
    }
    // 找出造成矛盾的時間窗：優先丟掉非開頭的片段，其次丟掉時間窗較晚開始的那個
    const culprit = pickCulprit(entries, ignored, bad, from, to);
    if (culprit < 0) {
      entries.forEach((e, i) => {
        e.from = from[i];
        e.to = to[i];
      });
      break;
    }
    ignored.add(culprit);
  }

  return {
    entries,
    saves: used.map((s) => ({ name: s.f.name, tick: s.tick, count: s.keys.length })),
    skipped,
  };
}

function pickCulprit(entries: TimelineEntry[], ignored: Set<number>, bad: number, from: (Tick | null)[], to: (Tick | null)[]): number {
  // 下界來自 bad 之前（含）時間窗開始最晚者；上界來自 bad 之後（含）時間窗結束最早者
  let loSrc = -1;
  for (let i = 0; i <= bad; i++) {
    if (!ignored.has(i) && entries[i].window[0] !== null && entries[i].window[0] === from[bad]) loSrc = i;
  }
  let hiSrc = -1;
  for (let i = entries.length - 1; i >= bad; i--) {
    if (!ignored.has(i) && entries[i].window[1] !== null && entries[i].window[1] === to[bad]) hiSrc = i;
  }
  const cands = [hiSrc, loSrc].filter((i) => i >= 0);
  if (!cands.length) return -1;
  const unanchored = cands.find((i) => !entries[i].anchored);
  return unanchored ?? cands[0];
}

const maxT = (a: Tick | null, b: Tick | null) => (a === null ? b : b === null ? a : Math.max(a, b));
const minT = (a: Tick | null, b: Tick | null) => (a === null ? b : b === null ? a : Math.min(a, b));

// ---------- 人物狀態 ----------
export interface StatRow {
  key: string;
  label: string;
  value: number;
  level?: string;
}
export interface StatGroup {
  title: string;
  rows: StatRow[];
}

/** 遊戲狀態畫面的分組（依遊戲內數值名稱；順序與畫面可能略有不同） */
const GROUPS: { title: string; keys: string[] }[] = [
  { title: '基本', keys: ['fame', 'money', 'contribution', 'martial-point', 'action'] },
  { title: '能力', keys: ['life', 'stamina', 'dexterity', 'literacy', 'talking', 'charisma', 'cook', 'fate'] },
  { title: '武藝', keys: ['m-sword', 'm-fist', 'm-leg', 'm-projectile', 'm-internal', 'm-stick', 'm-soft', 'm-odd'] },
  { title: '學識', keys: ['confucianism', 'taoism', 'buddhism', 'xingyi'] },
  { title: '性格', keys: ['karma', 'training', 'behaviour', 'disposition', 'mental', 'internal'] },
  { title: '抗性', keys: ['poison-resistance', 'paralysis-resistance'] },
  { title: '門派', keys: ['faction', 'people', 'team', 'assets', 'default-battle-hp', 'poison', 'weapon'] },
  { title: '累計', keys: ['total-contribution', 'total-martial-point', 'total-poison-point', 'total-weapon-point'] },
];
/** 有五級稱呼的數值（0–19、20–39…80–100；與「活俠傳事件分岐資料庫」相同） */
const LEVELED = ['karma', 'training', 'behaviour', 'disposition', 'internal'];

export function statLevel(key: string, value: number, db: SaveDb): string | undefined {
  if (LEVELED.includes(key)) {
    const lv = Math.min(5, Math.max(1, Math.floor(value / 20) + 1));
    return db.statLevels[`${key}0${lv}`];
  }
  if (key === 'mental') {
    // 心相只有三級；門檻未確認（< 20 為憂鬱是遊戲資料裡寫明的）
    const lv = value < 20 ? 1 : value >= 80 ? 3 : 2;
    return db.statLevels[`mental0${lv}`];
  }
  return undefined;
}

export function statMap(g: NObject): Map<string, number> {
  return new Map(arr(g.Stats).map((s) => [str(s.Key), num(s.Value)]));
}

export function statGroups(g: NObject, db: SaveDb): StatGroup[] {
  const stats = statMap(g);
  const seen = new Set<string>();
  const groups: StatGroup[] = GROUPS.map(({ title, keys }) => ({
    title,
    rows: keys
      .filter((k) => stats.has(k))
      .map((k) => {
        seen.add(k);
        const value = stats.get(k)!;
        return { key: k, label: db.stats[k] || k, value, level: statLevel(k, value, db) };
      }),
  })).filter((gr) => gr.rows.length);
  const HIDDEN = /^(add-action-|faction-contribution$|girl$|lover$|title$|change-heart$)/;
  const rest = [...stats].filter(([k]) => !seen.has(k) && !HIDDEN.test(k));
  if (rest.length) {
    groups.push({ title: '其他', rows: rest.map(([k, value]) => ({ key: k, label: db.stats[k] || k, value })) });
  }
  return groups;
}

export interface Person {
  key: string;
  name: string;
  title?: string;
  value: number;
  active: boolean;
}
export function relationships(g: NObject, db: SaveDb): Person[] {
  return arr(g.Relationships)
    .map((r) => {
      const key = str(r.Key);
      const c = db.chars[key];
      return { key, name: c?.[0] || key, title: c?.[1], value: num(r.Value), active: r.Active === true };
    })
    .filter((p) => p.key !== 'player');
}

export interface Owned {
  id: string;
  name: string;
  sub?: string;
  count?: number;
  level?: number;
}
export function inventory(g: NObject, db: SaveDb) {
  const named = (table: Record<string, string>, id: string) => table[id] || id;
  const BOOK_TYPE: Record<string, string> = { Fist: '拳掌', Sword: '刀劍', Internal: '內功', Weapon: '暗器', Etc: '雜學' };
  return {
    books: arr(g.Books).map((b) => {
      const id = str(b.Id);
      const info = db.books[id];
      return { id, name: info?.[0] || id, sub: info?.[1] ? BOOK_TYPE[info[1]] ?? info[1] : undefined, level: num(b.MartialLevel), count: num(b.CurrentLevelPoints) } as Owned;
    }),
    talents: arr(g.Talents).map((t) => ({ id: str(t.Id), name: named(db.talents, str(t.Id)), level: num(t.Level) }) as Owned),
    miscs: arr(g.Miscs).map((m) => ({ id: str(m.Id), name: named(db.miscs, str(m.Id)), count: num(m.Count) }) as Owned),
    specials: arr(g.SpecialItems).map((m) => ({ id: str(m.Id), name: named(db.specials, str(m.Id)), count: num(m.Count) }) as Owned),
    battleSkills: arr(g.BattleSkills)
      .filter((b) => b.Active === true)
      .map((b) => ({ id: str(b.Key), name: db.chars[str(b.Key).replace(/_\d+$/, '')]?.[0] || str(b.Key), level: num(b.Level) }) as Owned),
  };
}

export function summary(g: NObject, db: SaveDb) {
  const stats = statMap(g);
  const main = g.MainMission && typeof g.MainMission === 'object' ? str((g.MainMission as NObject).Key) : '';
  const mainTrigger = db.triggers.find((t) => t.id === main);
  return {
    tick: gameTick(g),
    version: str(g.Version),
    newGamePlus: g.NewGamePlus === true,
    title: db.titles[String(stats.get('title') ?? 0)],
    lover: stats.get('lover') ? db.lovers[String(stats.get('lover'))] : undefined,
    mainMission: mainTrigger ? mainTrigger.name : main || undefined,
    saved: realTime(g),
  };
}

// ---------- 最近的劇情紀錄（遊戲只留最後 300 行）----------
export interface LogStep {
  script: string | null;
  scriptName: string | null;
  choice?: string;
  stat?: { label: string; delta: number };
  rel?: { name: string; delta: number };
}
export function recentLog(g: NObject, db: SaveDb): LogStep[] {
  const out: LogStep[] = [];
  let script: string | null = null;
  for (const l of arr(g.StoryLogs)) {
    const type = enumVal(l.Type);
    const key = str(l.Key);
    const args = arr(l.Args).map((a) => str(a.Value));
    if (type === 0 && key.startsWith('D_')) {
      script = scriptOf(key.slice(2), db.scripts);
      continue;
    }
    const scriptName = script ? db.scripts[script][0] : null;
    if (type === 7) out.push({ script, scriptName, choice: db.options[key] || key });
    else if (type === 4) out.push({ script, scriptName, stat: { label: db.stats[key] || key, delta: Number(args[0]) || 0 } });
    else if (type === 3) out.push({ script, scriptName, rel: { name: db.chars[key]?.[0] || key, delta: Number(args[0]) || 0 } });
  }
  return out;
}
