// Feasibility study: select 20 independently checked puzzles per tier.
// Provisional local groupings only; no SE rating or production catalog.
import {start,levels} from '../../sudoku/game.js';
import {exact,grade} from './grader.mjs';
import {writeFileSync} from 'node:fs';
let state=20261231;
Math.random=()=>{state=(state+0x6d2b79f5)>>>0;let t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
const target=20, limit=10000, ids=new Set(), entries=[];
const counts=[0,0,0,0];let attempts=0;
while(counts.some(c=>c<target)&&attempts<limit){
  const sourceLevel=counts[0]<target?0:3;
  const game=start(sourceLevel);attempts++;
  const check=exact(game.clues);
  if(check.solutions!==1||check.answer.join('')!==game.answer.join(''))throw Error('Invalid candidate');
  const r=grade(game.clues,{answer:check.answer});
  if(!r.solved||r.peak<0||counts[r.peak]>=target)continue;
  const puzzle=game.clues.join('');
  if(ids.has(puzzle))continue;
  ids.add(puzzle);counts[r.peak]++;
  entries.push({id:'pilot-'+levels[r.peak].toLowerCase()+'-'+counts[r.peak],level:levels[r.peak],puzzle,solution:check.answer.join(''),rating:r});
}
if(counts.some(c=>c!==target))throw Error('Pilot failed to reach targets within limit');
writeFileSync(new URL('./pilot.json',import.meta.url),JSON.stringify({schemaVersion:1,graderVersion:'lab-v1',seed:20261231,attempts,counts,entries},null,2)+'\n');
console.log({attempts,counts});
