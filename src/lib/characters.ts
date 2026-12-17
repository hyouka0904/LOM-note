import charactersJson from '../data/characters.json';
import { url } from './url';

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
