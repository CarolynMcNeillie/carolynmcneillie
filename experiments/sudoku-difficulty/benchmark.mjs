import {start,levels} from '../../sudoku/game.js';
import {exact,grade} from './grader.mjs';
import {writeFileSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
const source=readFileSync(new URL('../../sudoku/game.js',import.meta.url));
const blob=createHash('sha1').update('blob '+source.length+'\0').update(source).digest('hex');
if(blob!=='78cf96cac66f445895293fcd3148b13c11c78a1d')throw Error('Legacy source changed; use the pinned baseline version');
const n=Number(process.argv[2]??1000), seed=Number(process.argv[3]??20261230);
if(!Number.isInteger(n)||n<1||!Number.isInteger(seed))throw Error('Expected positive sample count and integer seed');
let state=seed>>>0;
// Only controls the legacy generator shuffle, not crypto UUIDs.
Math.random=()=>{state=(state+0x6d2b79f5)>>>0;let t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
const quantiles=a=>{if(!a.length)return null;a=[...a].sort((x,y)=>x-y);return {min:a[0],median:a[Math.floor((a.length-1)*.5)],p95:a[Math.ceil(a.length*.95)-1],max:a.at(-1)};};
const levelsOut=[], fixtures=[], seen=new Set(), fixtureKeys=new Set();
for(let level=0;level<levels.length;level++){
  const buckets={singles:0,lockedOrPair:0,subsets:0,fishOrWing:0,stalled:0}, histogram={}, clues=[], scores=[], genMs=[], gradeMs=[];
  let duplicate=0,unique=0;
  for(let j=0;j<n;j++){
    let t=performance.now();const g=start(level);genMs.push(performance.now()-t);
    const x=exact(g.clues);
    if(x.solutions!==1||x.answer.join('')!==g.answer.join(''))throw Error('Invalid legacy puzzle');
    unique++;
    const p=g.clues.join('');if(seen.has(p))duplicate++;seen.add(p);
    clues.push(g.clues.filter(Boolean).length);
    t=performance.now();const r=grade(g.clues,{answer:x.answer});gradeMs.push(performance.now()-t);
    const bucket=r.solved?['singles','lockedOrPair','subsets','fishOrWing'][r.peak]:'stalled';
    buckets[bucket]++;
    if(r.solved)scores.push(r.score);
    for(const [k,v] of Object.entries(r.histogram)) histogram[k]=(histogram[k]||0)+v;
    const keys=[level+'-'+bucket,...Object.keys(r.histogram).map(t=>'technique-'+t)];
    for(const key of keys)if(!fixtureKeys.has(key)){fixtureKeys.add(key);fixtures.push({id:key,sourceLevel:levels[level],puzzle:p,solution:x.answer.join(''),expected:r});}
  }
  const row={level:levels[level],n,unique,duplicate,clues:quantiles(clues),buckets,solvedScores:quantiles(scores),generationMs:quantiles(genMs),gradingMs:quantiles(gradeMs),histogram};
  levelsOut.push(row);console.log(JSON.stringify(row));
}
writeFileSync(new URL('./baseline.json',import.meta.url),JSON.stringify({schemaVersion:1,seed,n,legacyGameBlob:'78cf96cac66f445895293fcd3148b13c11c78a1d',levels:levelsOut},null,2)+'\n');
writeFileSync(new URL('./fixtures.json',import.meta.url),JSON.stringify({schemaVersion:1,graderVersion:'lab-v1',fixtures},null,2)+'\n');
