// 建置時用 dagre 排版流程圖，輸出 SVG 用的座標。瀏覽器端不跑排版。
import dagre from '@dagrejs/dagre';

export interface FlowNode {
  id: string;
  label: string;
  kind?: string;
  href?: string;
}
export interface FlowEdge {
  from: string;
  to: string;
  label?: string;
  effects?: string[];
}
export interface Placed {
  nodes: (FlowNode & { x: number; y: number; w: number; h: number; lines: string[] })[];
  edges: (FlowEdge & { points: { x: number; y: number }[]; lx?: number; ly?: number; lw: number; lines: string[]; eff: string[] })[];
  width: number;
  height: number;
}

const FONT = 14;
const SMALL = 12;
const LINE = 20;
const SMALL_LINE = 17;

/** 中文字元寬度約等於字級，英數約一半。 */
function textWidth(s: string, size: number) {
  let w = 0;
  for (const ch of s) w += /[\x20-\x7e]/.test(ch) ? size * 0.55 : size;
  return w;
}

/** 依最大寬度換行。 */
export function wrap(s: string, max: number, size = FONT): string[] {
  if (s.includes('\n')) return s.split('\n').flatMap((part) => wrap(part, max, size));
  const out: string[] = [];
  let cur = '';
  for (const ch of s) {
    if (textWidth(cur + ch, size) > max && cur) {
      out.push(cur);
      cur = ch;
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

/** 去掉節點標籤的類型前綴，例如「👉選擇：甲」→「甲」。類型改用顏色與小標表示。 */
export function stripKind(label: string): string {
  return label.replace(/^(👉選[擇項]|☯事件|⚔️?戰役|🆚|🎲天[運命]|💬閒聊|設置)\s*[:：]?\s*/u, '').trim() || label;
}

export const KIND_LABEL: Record<string, string> = {
  choice: '選擇', event: '事件', battle: '戰役', dice: '天運', chat: '閒聊',
  end: '結束', flag: '旗標', death: '死亡', ending: '結局', text: '', stage: '階段',
  check: '檢定', goto: '接續', round: '回合', note: '說明', section: '',
};

/** 超過行數就截斷並加「…」（完整內容在文字版） */
function clip(lines: string[], max: number): string[] {
  if (lines.length <= max) return lines;
  const out = lines.slice(0, max);
  out[max - 1] = out[max - 1].slice(0, -1) + '…';
  return out;
}

export function layout(nodes: FlowNode[], edges: FlowEdge[], opts: { rankdir?: 'TB' | 'LR' } = {}): Placed {
  // 一個節點分出很多支（例如議題選單）時改成左到右，避免整排擠成超寬一列
  const fanOut = Math.max(0, ...Object.values(edges.reduce<Record<string, number>>((m, e) => ((m[e.from] = (m[e.from] ?? 0) + 1), m), {})));
  const rankdir = opts.rankdir ?? (fanOut > 8 ? 'LR' : 'TB');
  const g = new dagre.graphlib.Graph({ multigraph: true });
  g.setGraph({ rankdir, nodesep: 28, ranksep: 44, edgesep: 16, marginx: 8, marginy: 8 });
  g.setDefaultEdgeLabel(() => ({}));

  const NODE_MAX = 168;
  for (const n of nodes) {
    const text = n.kind === 'end' ? n.label : stripKind(n.label);
    const lines = clip(wrap(text, NODE_MAX), 6);
    const kindLine = KIND_LABEL[n.kind ?? 'text'] ? 1 : 0;
    const w = Math.max(64, Math.max(...lines.map((l) => textWidth(l, FONT)), 28) + 28);
    const h = lines.length * LINE + kindLine * SMALL_LINE + 18;
    g.setNode(n.id, { width: w, height: h, lines });
  }
  edges.forEach((e, i) => {
    const lines = e.label ? clip(wrap(e.label, 140), 3) : [];
    const eff = clip((e.effects ?? []).flatMap((x) => wrap(x, 150, SMALL)), 4);
    const lw = Math.max(0, ...lines.map((l) => textWidth(l, FONT)), ...eff.map((l) => textWidth(l, SMALL)));
    const lh = lines.length * LINE + eff.length * SMALL_LINE;
    g.setEdge(e.from, e.to, lw ? { width: lw + 12, height: lh + 6, labelpos: 'c', lines, eff } : { lines, eff }, `e${i}`);
  });

  dagre.layout(g);

  const placed: Placed = { nodes: [], edges: [], width: g.graph().width ?? 0, height: g.graph().height ?? 0 };
  for (const n of nodes) {
    const v = g.node(n.id);
    placed.nodes.push({ ...n, x: v.x, y: v.y, w: v.width, h: v.height, lines: (v as any).lines });
  }
  edges.forEach((e, i) => {
    const v = g.edge({ v: e.from, w: e.to, name: `e${i}` }) as any;
    placed.edges.push({ ...e, points: v.points, lx: v.x, ly: v.y, lw: v.width ?? 0, lines: v.lines, eff: v.eff });
  });
  return placed;
}
