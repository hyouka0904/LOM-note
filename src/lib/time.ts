/** 遊戲內時間：年、月、旬（1 上旬、2 中旬、3 下旬）。字串格式與原 wiki 檔名相同：`1-09-2`。 */
export interface GameTime {
  year: number;
  month: number;
  xun: 1 | 2 | 3;
}

const XUN = ['上', '中', '下'] as const;
const NUM = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];

export function parseTime(s: string): GameTime | null {
  const m = /^(\d+)-(\d{1,2})-([123])$/.exec(s.trim());
  if (!m) return null;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return { year: Number(m[1]), month, xun: Number(m[3]) as 1 | 2 | 3 };
}

export function formatTime(t: GameTime): string {
  return `${t.year}-${String(t.month).padStart(2, '0')}-${t.xun}`;
}

/** 可比較大小的數字，越大越晚。 */
export function timeKey(t: GameTime): number {
  return t.year * 100 + t.month * 4 + t.xun;
}

export function timeLabel(t: GameTime): string {
  return `第${NUM[t.year] ?? t.year}年${NUM[t.month]}月${XUN[t.xun - 1]}旬`;
}

/** 遊戲從第一年四月上旬開始。 */
export const GAME_START: GameTime = { year: 1, month: 4, xun: 1 };
