import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {banks} from '../../sudoku/puzzle-bank.js';
import {start,move} from '../../sudoku/game.js';
import {exact} from './grader.mjs';
const bands=[[1,1.5],[1.7,2.6],[2.8,3.8],[4,6.6]];
test('every bank board is unique, independently solved, in tier and stable ID',()=>{
 const ids=new Set(), grids=new Set();
 for(const [level,bank] of banks.entries()){
  assert.ok(bank.length>=400);
  for(const [id,puzzle,solution,rating] of bank){
   assert.equal(id,createHash('sha256').update(puzzle).digest('hex').slice(0,24));
   assert.ok(!ids.has(id)&&!grids.has(puzzle));ids.add(id);grids.add(puzzle);
   assert.ok(rating>=bands[level][0]&&rating<=bands[level][1]);
   const result=exact(puzzle);assert.equal(result.solutions,1);assert.equal(result.answer.join(''),solution);
  }
 }
});
test('new game includes certified identity and avoids immediate repetition',()=>{
 for(let level=0;level<4;level++){
  const g=start(level), next=start(level,g.puzzleId);
  assert.equal(g.graderVersion,'graded-v1');assert.notEqual(g.puzzleId,next.puzzleId);
  const e=banks[level].find(e=>e[0]===g.puzzleId);
  assert.equal(g.clues.join(''),e[1]);assert.equal(g.answer.join(''),e[2]);
  const cell=g.clues.indexOf(0);g.mode='Notes';
  assert.equal(move(g,cell),'note');assert.ok(g.notes[cell]&(1<<g.digit));
 }
});
