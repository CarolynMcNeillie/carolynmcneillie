import {start} from './legacy-game.mjs';
import {exact} from './grader.mjs';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
let state=Number(process.argv[2]);const n=Number(process.argv[3]);
Math.random=()=>{state=(state+0x6d2b79f5)>>>0;let t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
const entries=[];
for(let i=0;i<n;i++){
 const g=start(3),x=exact(g.clues),p=g.clues.join('');
 if(x.solutions!==1||x.answer.join('')!==g.answer.join(''))throw Error('Invalid puzzle');
 entries.push([createHash('sha256').update(p).digest('hex').slice(0,24),p,x.answer.join('')]);
}
writeFileSync(process.argv[4],JSON.stringify(entries));
