import charactersJson from '../data/characters.json';
import gatesJson from '../data/gates.json';
import { url } from './url';
import type { GameTime } from './time';

export interface Person {
  id: string;
  name: string;
  nameEn: string;
  title: string;
  alias: string;
  tags: string[];
  factions: string[];
  intro: string;
  info: { k: string; v: string }[];
  groups: { k: string; items: string[] }[];
  sections: { title: string; level: number; html: string }[];
  notes: { id: string; html: string; ref: boolean }[];
  pursuit: string | null;
  events: string[];
}

const data = charactersJson as unknown as { groups: { name: string; tags: string[] }[]; people: Person[] };

export const people = data.people;
export const factionGroups = data.groups;
export const personById = new Map(people.map((p) => [p.id, p]));
export const personUrl = (id: string) => url(`characters/${id}/`);

/** 顯示用的勢力：拿掉「可結緣女角」「無立繪」這類分類標記 */
export const shownFactions = (p: Person) =>
  p.factions.filter((f) => !/^可結緣女角|^無立繪$/.test(f));

/** 勢力是否屬於某個標籤，例如「崆峒派 - 飛天門」屬於「崆峒派」也屬於「飛天門」 */
export const factionMatches = (f: string, tag: string) =>
  f === tag || f.split(/\s*-\s*/).includes(tag);

/** 簡介第一段的純文字（卡片摘要） */
export const summary = (p: Person, n = 60) => {
  const t = (p.intro || p.sections.find((s) => s.html)?.html || '')
    .replace(/<span class="spo"[^>]*>[\s\S]*?<\/span>/g, '…')
    .replace(/<br>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  return t.length > n ? t.slice(0, n) + '…' : t;
};

export interface Gate {
  event: string;
  title: string;
  time: GameTime | null;
  stage: string | null;
  anchor: string | null;
  kind: 'trigger' | 'story' | 'dice' | 'effect' | 'dialog';
  where: 'condition' | 'content' | 'notes' | 'section';
  chain: string[];
  text: string;
  html: string;
  after: string | null;
}

/** 人物 id → 事件裡以這個人好感為條件的地方（依時間排列） */
export const gatesById = new Map(Object.entries(gatesJson as unknown as Record<string, Gate[]>));

export const GATE_KIND: Record<Gate['kind'], string> = {
  trigger: '觸發條件',
  story: '劇情分歧',
  dice: '天命加值',
  effect: '數值變化',
  dialog: '對話差分',
};
