// 劇情攻略（原 wiki「劇情攻略彙總」）：月份攻略放在事件列表各月，重點攻略在路線總覽之下。
import guidesJson from '../data/guides.json';
import { url } from './url';

export interface KeyGuide {
  slug: string;
  title: string;
  description: string;
  html: string;
  headings: { level: number; text: string; id: string }[];
}
const g = guidesJson as unknown as { months: Record<string, { title: string; html: string }>; pages: KeyGuide[] };

/** 月份攻略（key 為「年-兩位數月」），標題降兩級、拿掉 id，避免和頁面上的其他標題衝突。 */
export function monthGuide(year: number, month: number): string | null {
  const m = g.months[`${year}-${String(month).padStart(2, '0')}`];
  if (!m) return null;
  return m.html
    .replace(/<h([2-4])( id="[^"]*")?>/g, (_, n) => `<h${Number(n) + 2}>`)
    .replace(/<\/h([2-4])>/g, (_, n) => `</h${Number(n) + 2}>`);
}
/** 有月份攻略的 [年, 月] */
export const guideMonths = Object.keys(g.months).map((k) => k.split('-').map(Number) as [number, number]);
export const keyGuides = g.pages;
export const keyGuideBySlug = new Map(g.pages.map((p) => [p.slug, p]));
export const guideUrl = (slug: string) => url(`routes/guides/${slug}/`);
