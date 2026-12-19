// 站內連結的錨點檢查：匯入完成後，所有輸出檔裡「/LOM-note/(events|wiki)/路徑/#錨點」
// 都要對得到目標頁上真的存在的 id。原 wiki 的錨點常是它自己頁面的標題或表格列，
// 本站頁面不一定有，這裡依序嘗試：原樣 → 去掉編號前導零 → 頁面上某個錨點包含在其中 →
// 錨點剛好是某個事件標題（改連到那個事件）→ 都不行就拿掉錨點，連到頁面開頭。

/** 錨點字串正規化：解碼、去掉尾端的反斜線與空白 */
export function cleanHash(h) {
  let s = h;
  try {
    s = decodeURIComponent(h);
  } catch {}
  return s.replace(/[\\\s]+$/, '').trim();
}

const NEG = /無法|不能|未|沒有|沒/;

/**
 * 找出要用的錨點。
 * @param {string} hash 已 cleanHash
 * @param {Set<string>} ids 目標頁的 id
 * @returns {string | null} 可用的錨點，或 null（拿掉錨點）
 */
export function pickAnchor(hash, ids) {
  if (!hash) return null;
  if (ids.has(hash)) return hash;
  const noZero = hash.replace(/(\D)0+(\d)/g, '$1$2');
  if (ids.has(noZero)) return noZero;
  // 錨點（至少三個字）出現在原錨點裡，例如「２－１、成立西武林盟的決策」→「成立西武林盟」；
  // 原錨點是否定說法（無法成立…）時不採用，免得連到相反的段落
  if (!NEG.test(hash)) {
    const hit = [...ids].filter((id) => id.length >= 3 && hash.includes(id)).sort((a, b) => b.length - a.length)[0];
    if (hit) return hit;
  }
  return null;
}

/**
 * 修正一段字串（HTML 或 JSON 字串化後的內容）裡的站內錨點連結。
 * @param {string} text
 * @param {string} base 例如 '/LOM-note/'
 * @param {(path: string) => Set<string> | null} idsOf 依路徑（events/xxx 或 wiki/a/b）取得 id 集合；不認得的路徑回傳 null
 * @param {Map<string, string>} eventByTitle 事件標題 → 事件 id
 * @param {{ fixed: number, dropped: number, retarget: number }} stats
 */
export function fixAnchors(text, base, idsOf, eventByTitle, stats) {
  const esc = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // HTML 屬性 href="…"（JSON 裡是 href=\"…\"），以及流程圖節點的 "href":"…"
  const re = new RegExp(`(href=\\\\?"|"href":\\s*")${esc}((?:events|wiki)/[^"#\\\\]*?)/?#([^"]*?)(\\\\?")`, 'g');
  return text.replace(re, (all, open, path, rawHash, close) => {
    let p = path;
    try {
      p = decodeURIComponent(path);
    } catch {}
    const ids = idsOf(p);
    if (!ids) return all;
    const hash = cleanHash(rawHash);
    const pick = pickAnchor(hash, ids);
    const url = `${base}${path}/`;
    let decoded = rawHash;
    try {
      decoded = decodeURIComponent(rawHash);
    } catch {}
    if (pick === hash && decoded === hash) return all;
    if (pick) {
      stats.fixed++;
      return `${open}${url}#${encodeURIComponent(pick)}${close}`;
    }
    const ev = eventByTitle.get(hash);
    if (ev) {
      stats.retarget++;
      return `${open}${base}events/${encodeURIComponent(ev)}/${close}`;
    }
    stats.dropped++;
    stats.droppedList?.push(`${p}#${hash}`);
    return `${open}${url}${close}`;
  });
}
