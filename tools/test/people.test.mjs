import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePerson, parsePeopleIndex } from '../lib/people.mjs';
import { toRich, parseFrontmatter } from '../lib/wiki.mjs';

const link = (h) => (h === 'wiki:唐中翎' ? '/c/master/' : h.startsWith('wiki:') ? null : h);

test('parseFrontmatter：清單欄位', () => {
  const { data } = parseFrontmatter('---\ntitle: 甲\ntags:\n    - 人物\n    - 唐門\n---\n本文');
  assert.deepEqual(data.tags, ['人物', '唐門']);
  assert.equal(data.title, '甲');
});

test('toRich：[[標題]] 找得到才連結，||劇透|| 遮住', () => {
  const r = toRich('[[唐中翎|掌門]]與[[無頁面]]，||秘密||', link);
  assert.equal(r.html, '<a href="/c/master/">掌門</a>與無頁面，<span class="spo" data-spoiler>秘密</span>');
  assert.equal(r.lines[0].text, '掌門與無頁面，秘密');
});

test('parsePerson：資料表、關係、段落，略過畫廊', () => {
  const src = `---
title: 唐小樓
tags:
    - 人物
    - 唐門
---

# {{ $frontmatter.title }}

<ChTabs position="bottom">
    <ChTab title="唐小樓">
        <ChName nameZh='唐小樓' nameEn='Tang Xiao Lou' position='right' />
        <ChTable>
            <ChTr><ChTd isTitle=true>性別</ChTd><ChTd>女</ChTd></ChTr>
            <ChTr><ChTd isTitle=true position='center'>關係</ChTd></ChTr>
            <ChTr><ChTd position='center'>[[唐中翎]] (掌門)</ChTd></ChTr>
        </ChTable>
    </ChTab>
    <ChTab title="生氣"><ChName nameZh='生氣' nameEn='Angry' /></ChTab>
</ChTabs>

> 「區區一個外姓弟子」

唐門大師姑。[^1]

## 畫廊
![](/a.webp)
## 備註
- 眉山鎮人。
### 小節
內容
[^1]: 出自劇情。
`;
  const p = parsePerson(src, link, 'aunt2');
  assert.equal(p.name, '唐小樓');
  assert.equal(p.nameEn, 'Tang Xiao Lou');
  assert.deepEqual(p.info, [{ k: '性別', v: '女' }]);
  assert.deepEqual(p.groups, [{ k: '關係', items: ['<a href="/c/master/">唐中翎</a> (掌門)'] }]);
  assert.ok(p.intro.startsWith('「區區一個外姓弟子」'));
  assert.ok(p.intro.includes('<sup class="fn-ref"><a href="#fn-1" id="fnref-1">[1]</a></sup>'));
  assert.deepEqual(p.sections.map((s) => [s.level, s.title]), [[2, '備註'], [3, '小節']]);
  assert.ok(!p.sections[1].html.includes('出自劇情'));
  assert.deepEqual(p.notes, [{ id: '1', html: '出自劇情。', ref: true }]);
});

test('parsePeopleIndex：名字、別名、勢力、分組', () => {
  const src = `<ChList :groups="[
    { name: '結緣', tags: [{ text: '可攻略', query: 'x' }] },
    { name: '三大世家', tags: ['蜀中唐門', '廣州唐門'] }
  ]">
<tr><td>姓名</td><td>歸屬</td><td>頭像</td></tr>
<tr><td>[[趙活]]</td><td>蜀中唐門</td><td></td></tr>
<tr><td><MarkdownWrapper>[[段智秀]]</MarkdownWrapper><br>南宮秀</td><td>大理<br>南宮世家</td><td></td></tr>`;
  const r = parsePeopleIndex(src);
  assert.deepEqual(r.rows, [
    { name: '趙活', alias: '', factions: ['蜀中唐門'] },
    { name: '段智秀', alias: '南宮秀', factions: ['大理', '南宮世家'] },
  ]);
  assert.deepEqual(r.groups, [{ name: '三大世家', tags: ['蜀中唐門', '廣州唐門'] }]);
});

test('parsePerson：註腳的連結文字可以有跳脫的方括號', () => {
  const src = `---
title: 測試
tags:
    - 人物
---

說明。[^2]

[^2]: PTT－[\\[活俠\\] 小知識](https://example.com/a)
`;
  const p = parsePerson(src, (h) => h, 'x');
  assert.equal(p.notes[0].html, 'PTT－<a href="https://example.com/a" target="_blank" rel="noopener">[活俠] 小知識</a>');
  assert.ok(p.intro.includes('href="#fn-2"'));
});
