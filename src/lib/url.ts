/** 加上 GitHub Pages 的 base 路徑，例如 `url('events/')` → `/LOM-note/events/`。 */
export function url(path = ''): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}/${path.replace(/^\//, '')}`;
}
