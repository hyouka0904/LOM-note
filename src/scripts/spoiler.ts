import { GAME_START, formatTime, parseTime, timeKey, timeLabel, type GameTime } from '../lib/time';

/**
 * 劇透保護。
 * - `data-spoiler-time="1-09-2"`：遊戲時間晚於玩家進度時遮住。
 * - `data-spoiler`（不帶值）：只要開啟保護就遮住，例如結局。
 * 點擊被遮住的區塊只會顯示那一塊，重新整理後恢復。
 */
const KEY = 'lom-note:spoiler';

export interface SpoilerSettings {
  hide: boolean;
  progress: string;
}

const DEFAULTS: SpoilerSettings = { hide: true, progress: formatTime(GAME_START) };

export function loadSettings(): SpoilerSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const v = JSON.parse(raw) as Partial<SpoilerSettings>;
    return {
      hide: typeof v.hide === 'boolean' ? v.hide : DEFAULTS.hide,
      progress: typeof v.progress === 'string' && parseTime(v.progress) ? v.progress : DEFAULTS.progress,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(s: SpoilerSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* 無痕模式等情況存不了，只影響這次瀏覽 */
  }
  apply(s);
}

export function isHidden(el: HTMLElement, s: SpoilerSettings): boolean {
  if (!s.hide || el.dataset.spoilerRevealed === 'true') return false;
  const t = el.dataset.spoilerTime;
  if (t === undefined || t === '') return true;
  const when = parseTime(t);
  const now = parseTime(s.progress) as GameTime;
  return when !== null && timeKey(when) > timeKey(now);
}

export function apply(s: SpoilerSettings = loadSettings()): void {
  document.querySelectorAll<HTMLElement>('[data-spoiler],[data-spoiler-time]').forEach((el) => {
    const hidden = isHidden(el, s);
    el.toggleAttribute('data-spoiler-hidden', hidden);
    if (hidden) {
      if (!el.hasAttribute('tabindex')) {
        el.setAttribute('tabindex', '0');
        el.dataset.spoilerTabindex = 'added';
      }
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', '劇透內容，按下顯示');
    } else if (el.hasAttribute('role')) {
      el.removeAttribute('role');
      el.removeAttribute('aria-label');
      if (el.dataset.spoilerTabindex === 'added') {
        el.removeAttribute('tabindex');
        delete el.dataset.spoilerTabindex;
      }
    }
  });
  const now = parseTime(s.progress) as GameTime;
  document.querySelectorAll<HTMLElement>('[data-spoiler-status]').forEach((el) => {
    el.textContent = s.hide ? `劇透保護：到${timeLabel(now)}` : '劇透保護：關閉';
  });
  document.documentElement.dataset.spoilerHide = String(s.hide);
}

export function init(): void {
  apply();
  document.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-spoiler-hidden]');
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    el.dataset.spoilerRevealed = 'true';
    el.removeAttribute('data-spoiler-hidden');
  }, true);
  document.addEventListener('keydown', (e) => {
    const el = e.target as HTMLElement;
    if ((e.key === 'Enter' || e.key === ' ') && el.hasAttribute('data-spoiler-hidden')) {
      e.preventDefault();
      el.click();
    }
  });
}
