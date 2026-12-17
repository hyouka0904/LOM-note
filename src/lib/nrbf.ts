// .NET BinaryFormatter（MS-NRBF）解析器。活俠傳的存檔（Save_*.dat）是這個格式。
// 只讀不寫；在瀏覽器與 Node 都能跑（只用 DataView 與 TextDecoder）。
// 規格：https://learn.microsoft.com/openspecs/windows_protocols/ms-nrbf/

export type Value = null | boolean | number | bigint | string | Value[] | NObject;
export interface NObject {
  $type: string;
  [member: string]: Value;
}

const Rec = {
  Header: 0,
  ClassWithId: 1,
  SystemClassWithMembers: 2,
  ClassWithMembers: 3,
  SystemClassWithMembersAndTypes: 4,
  ClassWithMembersAndTypes: 5,
  ObjectString: 6,
  BinaryArray: 7,
  MemberPrimitiveTyped: 8,
  MemberReference: 9,
  ObjectNull: 10,
  MessageEnd: 11,
  BinaryLibrary: 12,
  ObjectNullMultiple256: 13,
  ObjectNullMultiple: 14,
  ArraySinglePrimitive: 15,
  ArraySingleObject: 16,
  ArraySingleString: 17,
} as const;
type Rec = (typeof Rec)[keyof typeof Rec];

const BT = {
  Primitive: 0,
  String: 1,
  Object: 2,
  SystemClass: 3,
  Class: 4,
  ObjectArray: 5,
  StringArray: 6,
  PrimitiveArray: 7,
} as const;
type BT = (typeof BT)[keyof typeof BT];

interface ClassMeta {
  name: string;
  members: string[];
  types: { bt: BT; extra?: number | string }[] | null; // null：沒有型別資訊（值都是 record）
}

class Ref {
  id: number;
  constructor(id: number) {
    this.id = id;
  }
}
class Nulls {
  count: number;
  constructor(count: number) {
    this.count = count;
  }
}

type Raw = Value | Ref | Nulls | RawObj | RawArr;
interface RawObj {
  kind: 'obj';
  type: string;
  members: string[];
  values: Raw[];
}
interface RawArr {
  kind: 'arr';
  items: Raw[];
}

export class NrbfError extends Error {}

export function parseNrbf(buf: ArrayBuffer | Uint8Array): Value {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const utf8 = new TextDecoder('utf-8');
  let p = 0;
  const metas = new Map<number, ClassMeta>();
  const objects = new Map<number, Raw>();

  const need = (n: number) => {
    if (p + n > bytes.length) throw new NrbfError(`檔案在位置 ${p} 意外結束`);
  };
  const u8 = () => (need(1), bytes[p++]);
  const i32 = () => (need(4), (p += 4), dv.getInt32(p - 4, true));
  const str = () => {
    let len = 0;
    let shift = 0;
    for (;;) {
      const b = u8();
      len |= (b & 0x7f) << shift;
      if (!(b & 0x80)) break;
      shift += 7;
      if (shift > 28) throw new NrbfError('字串長度格式錯誤');
    }
    need(len);
    const s = utf8.decode(bytes.subarray(p, p + len));
    p += len;
    return s;
  };

  const prim = (t: number): Value => {
    switch (t) {
      case 1: return u8() !== 0;
      case 2: return u8();
      case 3: {
        // Char：一個 UTF-8 字元
        const b = bytes[p];
        const n = b < 0x80 ? 1 : b < 0xe0 ? 2 : b < 0xf0 ? 3 : 4;
        need(n);
        const s = utf8.decode(bytes.subarray(p, p + n));
        p += n;
        return s;
      }
      case 5: return str(); // Decimal 以字串儲存
      case 6: need(8); p += 8; return dv.getFloat64(p - 8, true);
      case 7: need(2); p += 2; return dv.getInt16(p - 2, true);
      case 8: return i32();
      case 9: { need(8); p += 8; const v = dv.getBigInt64(p - 8, true); return Number.isSafeInteger(Number(v)) ? Number(v) : v; }
      case 10: need(1); p += 1; return dv.getInt8(p - 1);
      case 11: need(4); p += 4; return dv.getFloat32(p - 4, true);
      case 12: // TimeSpan（tick）
      case 13: { need(8); p += 8; const v = dv.getBigInt64(p - 8, true); return t === 13 ? v & 0x3fffffffffffffffn : v; } // DateTime 去掉 Kind 位元
      case 14: need(2); p += 2; return dv.getUint16(p - 2, true);
      case 15: need(4); p += 4; return dv.getUint32(p - 4, true);
      case 16: { need(8); p += 8; const v = dv.getBigUint64(p - 8, true); return Number.isSafeInteger(Number(v)) ? Number(v) : v; }
      case 17: return null;
      case 18: return str();
      default: throw new NrbfError(`未知的基本型別 ${t}（位置 ${p}）`);
    }
  };

  const classInfo = () => {
    const id = i32();
    const name = str();
    const n = i32();
    const members: string[] = [];
    for (let i = 0; i < n; i++) members.push(str());
    return { id, name, members };
  };
  const memberTypes = (n: number) => {
    const bts: BT[] = [];
    for (let i = 0; i < n; i++) bts.push(u8() as BT);
    return bts.map((bt) => {
      switch (bt) {
        case BT.Primitive:
        case BT.PrimitiveArray: return { bt, extra: u8() };
        case BT.SystemClass: return { bt, extra: str() };
        case BT.Class: { const name = str(); i32(); return { bt, extra: name }; }
        default: return { bt };
      }
    });
  };

  const readValues = (meta: ClassMeta): Raw[] => {
    const out: Raw[] = [];
    for (let i = 0; i < meta.members.length; i++) {
      const t = meta.types?.[i];
      if (t && t.bt === BT.Primitive) out.push(prim(t.extra as number));
      else {
        const r = record();
        if (r instanceof Nulls) {
          for (let k = 0; k < r.count; k++) out.push(null);
          i += r.count - 1;
        } else out.push(r);
      }
    }
    return out;
  };

  const obj = (id: number, meta: ClassMeta): RawObj => {
    const o: RawObj = { kind: 'obj', type: meta.name, members: meta.members, values: [] };
    objects.set(id, o);
    o.values = readValues(meta);
    return o;
  };

  const arrayItems = (len: number, readOne: () => Raw): Raw[] => {
    const items: Raw[] = [];
    while (items.length < len) {
      const r = readOne();
      if (r instanceof Nulls) for (let k = 0; k < r.count; k++) items.push(null);
      else items.push(r);
    }
    return items;
  };

  function record(): Raw {
    const type = u8();
    switch (type) {
      case Rec.ClassWithId: {
        const id = i32();
        const meta = metas.get(i32());
        if (!meta) throw new NrbfError(`找不到類別定義（位置 ${p}）`);
        return obj(id, meta);
      }
      case Rec.SystemClassWithMembers:
      case Rec.ClassWithMembers: {
        const ci = classInfo();
        if (type === Rec.ClassWithMembers) i32();
        const meta = { name: ci.name, members: ci.members, types: null };
        metas.set(ci.id, meta);
        return obj(ci.id, meta);
      }
      case Rec.SystemClassWithMembersAndTypes:
      case Rec.ClassWithMembersAndTypes: {
        const ci = classInfo();
        const types = memberTypes(ci.members.length);
        if (type === Rec.ClassWithMembersAndTypes) i32();
        const meta = { name: ci.name, members: ci.members, types };
        metas.set(ci.id, meta);
        return obj(ci.id, meta);
      }
      case Rec.ObjectString: {
        const id = i32();
        const s = str();
        objects.set(id, s);
        return s;
      }
      case Rec.BinaryArray: {
        const id = i32();
        const kind = u8();
        const rank = i32();
        const lens: number[] = [];
        for (let i = 0; i < rank; i++) lens.push(i32());
        if (kind >= 3) for (let i = 0; i < rank; i++) i32(); // lower bounds
        const bt = u8() as BT;
        let ptype = 0;
        if (bt === BT.Primitive || bt === BT.PrimitiveArray) ptype = u8();
        else if (bt === BT.SystemClass) str();
        else if (bt === BT.Class) { str(); i32(); }
        const total = lens.reduce((a, b) => a * b, 1);
        const arr: RawArr = { kind: 'arr', items: [] };
        objects.set(id, arr);
        arr.items = bt === BT.Primitive ? Array.from({ length: total }, () => prim(ptype)) : arrayItems(total, record);
        return arr;
      }
      case Rec.MemberPrimitiveTyped: return prim(u8());
      case Rec.MemberReference: return new Ref(i32());
      case Rec.ObjectNull: return null;
      case Rec.BinaryLibrary: i32(); str(); return record();
      case Rec.ObjectNullMultiple256: return new Nulls(u8());
      case Rec.ObjectNullMultiple: return new Nulls(i32());
      case Rec.ArraySinglePrimitive: {
        const id = i32();
        const len = i32();
        const t = u8();
        const arr: RawArr = { kind: 'arr', items: [] };
        objects.set(id, arr);
        if (t === 2) {
          // byte[]：直接切
          need(len);
          arr.items = Array.from(bytes.subarray(p, p + len));
          p += len;
        } else arr.items = Array.from({ length: len }, () => prim(t));
        return arr;
      }
      case Rec.ArraySingleObject:
      case Rec.ArraySingleString: {
        const id = i32();
        const len = i32();
        const arr: RawArr = { kind: 'arr', items: [] };
        objects.set(id, arr);
        arr.items = arrayItems(len, record);
        return arr;
      }
      default:
        throw new NrbfError(`未知的 record 類型 ${type}（位置 ${p - 1}）`);
    }
  }

  // 標頭
  if (u8() !== Rec.Header) throw new NrbfError('不是 .NET BinaryFormatter 檔案');
  const rootId = i32();
  i32(); i32(); i32();
  let root: Raw = null;
  for (;;) {
    const r = record();
    if (p > bytes.length) break;
    if (bytes[p - 1] === undefined) break;
    if (r === null && bytes[p - 1] === Rec.MessageEnd) break;
    if (root === null && r && typeof r === 'object' && !(r instanceof Ref) && !(r instanceof Nulls)) root = r;
    if (p < bytes.length && bytes[p] === Rec.MessageEnd) break;
  }
  root = objects.get(rootId) ?? root;

  // 解開參照、整理常見集合型別
  const done = new Map<Raw, Value>();
  const resolve = (r: Raw): Value => {
    if (r instanceof Ref) {
      const target = objects.get(r.id);
      if (target === undefined) return null;
      return resolve(target);
    }
    if (r === null || typeof r !== 'object' || r instanceof Nulls) return r as Value;
    if (done.has(r)) return done.get(r)!;
    if ((r as RawArr).kind === 'arr') {
      const out: Value[] = [];
      done.set(r, out);
      for (const it of (r as RawArr).items) out.push(resolve(it));
      return out;
    }
    const o = r as RawObj;
    const out: NObject = { $type: o.type };
    done.set(r, out);
    o.members.forEach((m, i) => (out[m] = resolve(o.values[i])));
    return simplify(out, done, r);
  };
  return resolve(root);
}

/** List`1 → 陣列；Dictionary`2 → { $type, entries: [[k, v]] }；HashSet`1 → 陣列。 */
function simplify(o: NObject, done: Map<Raw, Value>, key: Raw): Value {
  const t = o.$type;
  if (t.startsWith('System.Collections.Generic.List`1') && Array.isArray(o._items)) {
    const arr = (o._items as Value[]).slice(0, o._size as number);
    done.set(key, arr);
    return arr;
  }
  if (t.startsWith('System.Collections.Generic.HashSet`1') && 'Elements' in o) {
    const arr = (o.Elements as Value[] | null) ?? [];
    done.set(key, arr);
    return arr;
  }
  if (t.startsWith('System.Collections.Generic.Dictionary`2')) {
    const pairs = (o.KeyValuePairs as NObject[] | null) ?? [];
    const d: NObject = { $type: 'Dictionary', entries: pairs.map((kv) => [kv.key, kv.value]) };
    done.set(key, d);
    return d;
  }
  if (t.startsWith('System.Collections.Generic.KeyValuePair`2')) return o;
  return o;
}
