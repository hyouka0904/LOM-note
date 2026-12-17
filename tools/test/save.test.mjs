// 存檔解析的測試。不放真實存檔（玩家個人資料），改用手工組出的最小 NRBF 與假資料。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseNrbf } from '../../src/lib/nrbf.ts';
import { readSave, scriptOf, buildTimeline, toTick, tickLabel, statLevel } from '../../src/lib/save.ts';

function lpString(s) {
  const b = Buffer.from(s, 'utf8');
  return Buffer.concat([Buffer.from([b.length]), b]); // 長度 < 128，一個位元組即可
}
const i32 = (n) => {
  const b = Buffer.alloc(4);
  b.writeInt32LE(n);
  return b;
};

/** GameSave{ Version: string, CurrentYear: int } */
function tinySave() {
  return Buffer.concat([
    Buffer.from([0x00]), i32(1), i32(-1), i32(1), i32(0), // SerializationHeader
    Buffer.from([0x0c]), i32(2), lpString('Assembly-CSharp'), // BinaryLibrary
    Buffer.from([0x05]), i32(1), lpString('Mortal.Core.GameSave'), i32(2), // ClassWithMembersAndTypes
    lpString('Version'), lpString('CurrentYear'),
    Buffer.from([1, 0]), // String, Primitive
    Buffer.from([8]), // Int32
    i32(2), // libraryId
    Buffer.from([0x06]), i32(3), lpString('release_test'), // BinaryObjectString
    i32(2),
    Buffer.from([0x0b]), // MessageEnd
  ]);
}

test('parseNrbf 讀出類別成員', () => {
  const v = parseNrbf(tinySave());
  assert.equal(v.$type, 'Mortal.Core.GameSave');
  assert.equal(v.Version, 'release_test');
  assert.equal(v.CurrentYear, 2);
});

test('readSave 認得 GameSave，其他型別報錯', () => {
  const s = readSave('a.dat', tinySave());
  assert.equal(s.game.Version, 'release_test');
  assert.throws(() => readSave('b.dat', Buffer.from([0x00, 1, 2])));
});

test('scriptOf 把劇情紀錄 key 換成劇本 ID', () => {
  const scripts = { s0017_02: 1, ch1_2_1: 1, meeting_option_f_01_01: 1, s0017_04: 1, s0003_02_06_02_02: 1 };
  assert.equal(scriptOf('S0017_02_003', scripts), 's0017_02');
  assert.equal(scriptOf('Ch_1_2_1_005', scripts), 'ch1_2_1');
  assert.equal(scriptOf('Meet_Option_F_01_01_001', scripts), 'meeting_option_f_01_01');
  assert.equal(scriptOf('S0017_04_Break_003', scripts), 's0017_04');
  assert.equal(scriptOf('S0003_02_06_02_02_004', scripts), 's0003_02_06_02_02');
  assert.equal(scriptOf('Unknown_001', scripts), null);
});

test('旬序號與文字', () => {
  assert.equal(toTick(1, 4, 1) + 2, toTick(1, 4, 3));
  assert.equal(tickLabel(toTick(2, 10, 3)), '2年10月下旬');
});

test('性格稱呼每 20 點一級', () => {
  const db = { statLevels: { karma05: '俠客', karma01: '惡棍', mental01: '憂鬱' } };
  assert.equal(statLevel('karma', 95, db), '俠客');
  assert.equal(statLevel('karma', 19, db), '惡棍');
  assert.equal(statLevel('mental', 10, db), '憂鬱');
  assert.equal(statLevel('fame', 50, db), undefined);
});

// ---- 時間軸 ----
const db = {
  triggers: [
    { id: 'A_01', name: '甲', script: 'a_01', min: '1-04-1', max: '1-09-1' },
    { id: 'B_01', name: '乙', script: 'b_01', min: '1-06-2', max: '1-06-2' },
    { id: 'M_01', name: '例會', script: 'm_01', min: '1-07-1', max: '1-07-1' },
    { id: 'C_01', name: '丙', script: 'c_01', min: '1-08-1', max: null },
  ],
  scripts: {
    a_01: ['甲一', 0], a_02: ['甲二', 0], b_01: ['乙一', 1], m_01: ['例會', 2], m_opt: ['例會選項', 2], c_01: ['丙一', 3],
  },
};
const game = (keys, y, m, x) => ({
  $type: 'Mortal.Core.GameSave', CurrentYear: y, CurrentMonth: m, CurrentStage: { $type: 'x', value__: x },
  StorySave: keys.map((Key) => ({ $type: 'Mortal.Core.StorySave', Key })),
});

test('buildTimeline 依順序收窄時間範圍', () => {
  const keys = ['A_01_001', 'A_02_003', 'B_01_001', 'M_01_001', 'C_01_001'];
  const tl = buildTimeline([{ name: 's', slot: null, game: game(keys, 1, 8, 3) }], db);
  assert.deepEqual(tl.entries.map((e) => e.trigger.name), ['甲', '乙', '例會', '丙']);
  const [a, b, m, c] = tl.entries;
  assert.equal(a.scenes.length, 2);
  assert.equal(a.from, toTick(1, 4, 1));
  assert.equal(a.to, toTick(1, 6, 2)); // 甲在乙之前
  assert.equal(b.from, toTick(1, 6, 2));
  assert.equal(m.to, toTick(1, 7, 1));
  assert.equal(c.from, toTick(1, 8, 1));
  assert.equal(c.to, toTick(1, 8, 3)); // 不晚於存檔當下
});

test('buildTimeline 丟掉和順序矛盾的重複片段時間窗', () => {
  const keys = ['A_01_001', 'C_01_001', 'M_Opt_001'];
  const tl = buildTimeline([{ name: 's', slot: null, game: game(keys, 1, 9, 1) }], db);
  const opt = tl.entries[2];
  assert.equal(opt.anchored, false);
  assert.equal(opt.windowIgnored, true);
  assert.equal(opt.from, toTick(1, 8, 1));
});

test('buildTimeline 合併多個存檔並以存檔時間為界', () => {
  const early = game(['A_01_001'], 1, 5, 1);
  const late = game(['A_01_001', 'C_01_001'], 1, 9, 1);
  const other = game(['B_01_001'], 1, 6, 2);
  const tl = buildTimeline([
    { name: 'late', slot: null, game: late },
    { name: 'early', slot: null, game: early },
    { name: 'other', slot: null, game: other },
  ], db);
  assert.deepEqual(tl.skipped, ['other']);
  assert.equal(tl.entries[0].to, toTick(1, 5, 1));
  assert.equal(tl.entries[0].firstSeen, 'early');
  assert.equal(tl.entries[1].firstSeen, 'late');
  assert.equal(tl.entries[1].start, 1);
});
