import {start} from './legacy-game.mjs';
import {exact,grade} from './grader.mjs';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
const seed=Number(process.argv[2]),target=Number(process.argv[3]);
let state=seed;
Math.random=()=>{state=(state+0x6d2b79f5)>>>0;let t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
const entries=[[],[],[],[]],seen=new Set();
let attempts=0;
while(entries.some(a=>a.length<target)&&attempts<20000){
  const g=start(entries[0].length<target?0:3); attempts++;
  const puzzle=g.clues.join('');
  if(seen.has(puzzle))continue;
  const r=grade(g.clues,{answer:g.answer});
  if(!r.solved||r.peak<0||entries[r.peak].length>=target)continue;
  const x=exact(g.clues);
  if(x.solutions!==1||x.answer.join('')!==g.answer.join(''))throw Error('Invalid puzzle');
  seen.add(puzzle);
  entries[r.peak].push([createHash('sha256').update(puzzle).digest('hex').slice(0,24),puzzle,x.answer.join('')]);
}
if(entries.some(a=>a.length<target))throw Error('Incomplete bank');
writeFileSync(process.argv[4],JSON.stringify(entries));
console.log(seed, attempts, entries.map(a=>a.length));
