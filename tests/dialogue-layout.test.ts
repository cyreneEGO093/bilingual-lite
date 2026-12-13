// SPDX-License-Identifier: GPL-3.0-only
import { expect, it } from 'vitest';
import { groupDialogue, separateBoxes } from '../lib/dialogue-layout';
import type { Bubble } from '../lib/image-api';
import { scaledBox, type BubbleBox } from '../lib/overlay-style';

function part(original:string,bbox:Bubble['bbox'],translated=original):Bubble{
  return {original,translated,bbox};
}
// Approximate geometry of the reported 1420x918 page, normalized to thousandths.
const page=[
  part('A',[233,265,326,363]),part('B',[263,265,354,361]),
  part('C',[263,825,399,972]),part('D',[286,820,486,984]),
  part('I',[565,696,614,719]),part('E',[573,685,718,842]),part('F',[717,702,864,851]),
  part('G',[781,101,874,188]),part('H',[801,95,892,195])
];
function disjoint(boxes:BubbleBox[]){
  for(const [i,b] of boxes.entries()){
    expect(b.left>=0&&b.top>=0&&b.left+b.width<=100.001&&b.top+b.height<=100.001).toBe(true);
    expect(b.width>0&&b.height>0).toBe(true);
    for(const a of boxes.slice(0,i))expect(a.left+a.width<=b.left||b.left+b.width<=a.left||
      a.top+a.height<=b.top||b.top+b.height<=a.top).toBe(true);
  }
}
it('maps nine overlapping fragments to four bubbles, preserving input and covering every piece',()=>{
  const before=structuredClone(page);
  const result=groupDialogue(page);
  expect(result.map(g=>g.joined.translated)).toEqual(['A\nB','C\nD','I\nE\nF','G\nH']);
  expect(result[2]!.joined.bbox).toEqual([565,685,864,851]);
  expect(result.flatMap(g=>g.parts)).toEqual(before);
  expect(page).toEqual(before);
  disjoint(result.map(g=>scaledBox(g.joined.bbox,100)));
});
it('bridges aligned fragments even when the middle fragment arrives last, without reordering the service response',()=>{
  const a=part('A',[100,100,200,200]),b=part('B',[202,100,303,200]),c=part('C',[300,100,400,200]);
  expect(groupDialogue([a,c,b]).map(g=>g.joined.original)).toEqual(['A\nC\nB']);
  expect(groupDialogue([a,part('Next',[211,100,319,200])])).toHaveLength(2);
});
it('suppresses only a duplicate of the same translation in the same place',()=>{
  const a=part('Yes',[10,10,130,210],'好');
  const parts=[a,{...a},{...a,translated:'行'},part('Yes',[121,10,200,201],'好')];
  const [group]=groupDialogue(parts);
  expect(group!.joined.translated).toBe('好\n行\n好');
  expect(group!.parts).toEqual(parts);
});
it('does not pull an unrelated piece into the empty corner of an existing union',()=>{
  const groups=groupDialogue([part('A',[10,10,110,110]),part('B',[72,40,162,140]),part('C',[15,116,46,134])]);
  expect(groups.map(g=>g.joined.original)).toEqual(['A\nB','C']);
  const boxes=groups.map(g=>scaledBox(g.joined.bbox,100));
  disjoint(separateBoxes(boxes,[false,false],800,500));
});
it('rejects diagonal chains, edge contacts with poor alignment and crossed strips',()=>{
  expect(groupDialogue([part('A',[10,10,110,110]),part('B',[45,45,145,145]),
    part('C',[80,80,180,180])])).toHaveLength(2);
  expect(groupDialogue([part('A',[100,100,200,200]),part('B',[195,189,295,289])])).toHaveLength(2);
  expect(groupDialogue([part('A',[100,10,120,400]),part('B',[10,100,400,120])])).toHaveLength(2);
});
it.each([390,710,1420])('separates unmerged and 200%% boxes without modifying a manual box at width %i',w=>{
  const boxes=page.map(p=>scaledBox(p.bbox,100));
  disjoint(separateBoxes(boxes,boxes.map(()=>false),w,w*.65));
  const enlarged=groupDialogue(page).map(g=>scaledBox(g.joined.bbox,200));
  const placed=separateBoxes(enlarged,[false,true,false,false],w,w*.65);
  expect(placed[1]).toEqual(enlarged[1]);
  disjoint(placed);
});
