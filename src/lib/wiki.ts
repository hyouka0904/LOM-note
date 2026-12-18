import indexJson from '../data/wiki/index.json';
import { url } from './url';

export interface HubEntry {
  title: string;
  desc: string;
  path?: string;
  local?: string;
  children?: string | string[];
}
export interface WikiPage {
  path: string;
  title: string;
  description: string;
  html: string;
  headings: { level: number; text: string; id: string }[];
  books?: BookList;
}
export interface BookRow {
  id: string;
  title: string;
  href: string | null;
  kind: string;
  points: number | null;
  price: number | null;
  bonus: [string, number | string][];
  talents: string[];
  requires: string;
  source: string;
}
export interface BookList {
  kinds: string[];
  stats: string[];
  talents: string[];
  rows: BookRow[];
}
export interface WikiMeta {
  path: string;
  title: string;
  description: string;
}

const data = indexJson as unknown as { hub: { name: string; entries: HubEntry[] }[]; pages: WikiMeta[] };
export const hub = data.hub;
export const wikiPages = data.pages;
export const wikiMetaByPath = new Map(wikiPages.map((p) => [p.path, p]));
export const wikiUrl = (path: string) => url(`wiki/${path}/`);
export const entryUrl = (e: HubEntry) => (e.local ? url(e.local) : wikiUrl(e.path!));

/** 某頁屬於哪個入口（主條目或其子頁） */
export function entryOf(path: string): { group: string; entry: HubEntry } | null {
  for (const g of hub) {
    for (const e of g.entries) {
      const dirs = [e.children ?? []].flat();
      if (e.path === path || dirs.some((d) => path === d || path.startsWith(`${d}/`))) return { group: g.name, entry: e };
    }
  }
  return null;
}

/** 入口底下的子頁（不含主條目本身） */
export function childrenOf(e: HubEntry): WikiMeta[] {
  const dirs = [e.children ?? []].flat();
  return wikiPages.filter((p) => p.path !== e.path && dirs.some((d) => p.path === d || p.path.startsWith(`${d}/`)));
}

const modules = import.meta.glob<{ default: WikiPage }>('../data/wiki/pages/*.json', { eager: true });
export const pageByPath = new Map(Object.values(modules).map((m) => [m.default.path, m.default]));
