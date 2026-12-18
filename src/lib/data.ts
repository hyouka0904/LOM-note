import routesJson from '../data/routes.json';
import eventsJson from '../data/events.json';
import { formatTime, parseTime, timeKey, type GameTime } from './time';
import { url } from './url';

export interface Segment {
  id: string;
  name: string;
  from: string;
  to: string;
  summary: string;
  keyEvents: string[];
  track: string;
  /** 原 wiki 只列名字、沒有事件頁的事件 */
  otherEvents?: { time: string; names: string[] }[];
}
export interface BranchOption {
  label: string;
  to?: string;
  note?: string;
}
export interface Branch {
  id: string;
  at: string;
  event?: string;
  from: string | string[];
  options: BranchOption[];
  condition?: string;
  note?: string;
}
export interface Part {
  id: string;
  name: string;
  segments: string[];
}
export interface EventMeta {
  id: string;
  title: string;
  time: GameTime | null;
  segments: string[];
  stages: number;
  hasGraph: boolean;
  /** 可觸發時間：遊戲解包資料優先，沒有就用原 wiki「事件時間」 */
  window?: { from: GameTime; to: GameTime; source: 'game' | 'wiki' };
  /** 原 wiki「事件時間」段落的文字 */
  timeNote?: string;
}

export const routes = routesJson as unknown as {
  status: string;
  verifiedAt?: string;
  unverified?: string[];
  note?: string;
  sources: string[];
  parts: Part[];
  segments: Segment[];
  branches: Branch[];
  tracks: { id: string; name: string }[];
};
export const events = eventsJson as unknown as EventMeta[];

export const segmentById = new Map(routes.segments.map((s) => [s.id, s]));
export const eventById = new Map(events.map((e) => [e.id, e]));

export const eventUrl = (id: string) => url(`events/${encodeURIComponent(id)}/`);

export const eventTime = (e: EventMeta) => (e.time ? formatTime(e.time) : null);

/** 依時間排序（不限時間的排最後），同時間依標題。 */
export function byTime(a: EventMeta, b: EventMeta): number {
  const ka = a.time ? timeKey(a.time) : Infinity;
  const kb = b.time ? timeKey(b.time) : Infinity;
  return ka - kb || a.title.localeCompare(b.title, 'zh-Hant');
}

export function eventsOfSegment(id: string): EventMeta[] {
  return events.filter((e) => e.segments.includes(id)).sort(byTime);
}

export const t = (s: string) => parseTime(s) as GameTime;

/** 短的時間標籤：`1年4月上`。 */
/** 「可觸發 1年8月上～2年1月下」；沒有時間範圍就回傳 null */
export function windowText(e: Pick<EventMeta, 'window'>): string | null {
  return e.window ? `${shortTime(e.window.from)}～${shortTime(e.window.to)}` : null;
}

export function shortTime(s: string | GameTime): string {
  const g = typeof s === 'string' ? t(s) : s;
  return `${g.year}年${g.month}月${'上中下'[g.xun - 1]}`;
}
