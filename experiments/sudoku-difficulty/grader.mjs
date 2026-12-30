// Research-only, original implementation. No third-party solver code.
// All indices are zero-based, row-major. Bits 1..9 represent candidates.
const ALL = 0x3fe;
const cells = Array.from({length:81}, (_,i)=>i);
const numbers = Array.from({length:9}, (_,i)=>i+1);
const rows = numbers.map(d=>cells.filter(i=>Math.floor(i/9)===d-1));
const cols = numbers.map(d=>cells.filter(i=>i%9===d-1));
const boxes = numbers.map(d=>cells.filter(i=>Math.floor(i/27)*3+Math.floor(i%9/3)===d-1));
const units = [...rows,...cols,...boxes];
const memberships = cells.map(i=>units.filter(u=>u.includes(i)));
const peers = cells.map(i=>[...new Set(memberships[i].flat())].filter(j=>i!==j));
const sees = peers.map(p=>new Set(p));
const bit = d=>1<<d;
const count = m=>{let n=0;while(m){m &= m-1;n++;}return n;};
const digit = m=>31-Math.clz32(m);

export function parse(grid) {
  const a=typeof grid==='string'?[...grid].map(c=>c==='.'?0:Number(c)):[...grid];
  if(a.length!==81 || a.some(v=>!Number.isInteger(v)||v<0||v>9)) throw Error('Invalid grid');
  if(units.some(u=>{const d=u.map(i=>a[i]).filter(Boolean);return new Set(d).size!==d.length;})) throw Error('Duplicate givens');
  return a;
}

// Independent exact checker; stops after two completions.
export function exact(grid) {
  const a=parse(grid), used=new Uint16Array(27);
  const ids=cells.map(i=>[Math.floor(i/9),9+i%9,18+Math.floor(i/27)*3+Math.floor(i%9/3)]);
  for(const i of cells) if(a[i]) for(const u of ids[i]) used[u]|=bit(a[i]);
  let solutions=0, answer=null;
  function visit() {
    let best=-1, options=0, min=10;
    for(const i of cells) if(!a[i]) {
      const m=ALL & ~(used[ids[i][0]]|used[ids[i][1]]|used[ids[i][2]]);
      const n=count(m);
      if(!n)return;
      if(n<min){best=i;options=m;min=n;if(n===1)break;}
    }
    if(best===-1){solutions++;if(!answer)answer=[...a];return;}
    for(let m=options;m&&solutions<2;m&=m-1){
      const b=m&-m; a[best]=digit(b);
      for(const u of ids[best])used[u]|=b;
      visit();
      for(const u of ids[best])used[u]&=~b;
      a[best]=0;
    }
  }
  visit();return {solutions,answer};
}

function* combinations(list,k,start=0,chosen=[]) {
  if(k===0){yield chosen;return;}
  for(let i=start;i<=list.length-k;i++)yield* combinations(list,k-1,i+1,[...chosen,list[i]]);
}
export const weights = {nakedSingle:1,hiddenSingle:2,lockedCandidate:5,nakedPair:8,hiddenPair:10,nakedTriple:14,hiddenTriple:16,xWing:22,xyWing:28,swordfish:35};
export const ranks = {nakedSingle:0,hiddenSingle:0,lockedCandidate:1,nakedPair:1,hiddenPair:2,nakedTriple:2,hiddenTriple:2,xWing:3,xyWing:3,swordfish:3};
export function grade(grid,{answer=null,trace=false}={}) {
  const a=parse(grid);
  const masks=a.map((d,i)=>d?0:peers[i].reduce((m,j)=>m&~bit(a[j]),ALL));
  const steps=[], histogram={}; let score=0,peak=-1, hardest=null,stepCount=0;
  const place=(technique,i,d)=>({technique,place:[i,d],remove:[]});
  const eliminate=(technique,targets,mask)=>({technique,remove:targets.filter(i=>masks[i]&mask).map(i=>[i,masks[i]&mask])});
  function next() {
    for(const i of cells)if(count(masks[i])===1)return place('nakedSingle',i,digit(masks[i]));
    for(const u of units)for(const d of numbers){
      const p=u.filter(i=>masks[i]&bit(d));if(p.length===1)return place('hiddenSingle',p[0],d);
    }
    // Pointing and claiming, via two intersecting Sudoku units.
    for(const u of units)for(const d of numbers){
      const p=u.filter(i=>masks[i]&bit(d));if(p.length<2)continue;
      for(const v of memberships[p[0]])if(v!==u&&p.every(i=>v.includes(i))){
        const s=eliminate('lockedCandidate',v.filter(i=>!u.includes(i)),bit(d));if(s.remove.length)return s;
      }
    }
    for(const size of [2,3]){
      for(const u of units){
        const eligible=u.filter(i=>count(masks[i])>=2&&count(masks[i])<=size);
        for(const p of combinations(eligible,size)){
          const union=p.reduce((m,i)=>m|masks[i],0);
          if(count(union)!==size)continue;
          const s=eliminate(size===2?'nakedPair':'nakedTriple',u.filter(i=>!p.includes(i)),union);if(s.remove.length)return s;
        }
      }
      for(const u of units){
        const eligible=numbers.filter(d=>{const n=u.filter(i=>masks[i]&bit(d)).length;return n>=2&&n<=size;});
        for(const ds of combinations(eligible,size)){
          const union=ds.reduce((m,d)=>m|bit(d),0);
          const p=u.filter(i=>masks[i]&union);
          if(p.length!==size)continue;
          const s=eliminate(size===2?'hiddenPair':'hiddenTriple',p,ALL&~union);if(s.remove.length)return s;
        }
      }
    }
    // Basic fish of order two or three, in both orientations.
    for(const size of [2,3]){
      for(const [base,cover] of [[rows,cols],[cols,rows]])for(const d of numbers){
        const b=bit(d);
        const candidates=base.map(u=>u.filter(i=>masks[i]&b));
        const eligible=numbers.map(n=>n-1).filter(k=>candidates[k].length>=2&&candidates[k].length<=size);
        for(const p of combinations(eligible,size)){
          const cross=cover.filter(u=>p.some(k=>candidates[k].some(i=>u.includes(i))));
          if(cross.length!==size)continue;
          const s=eliminate(size===2?'xWing':'swordfish',cross.flat().filter(i=>!p.some(k=>base[k].includes(i))),b);if(s.remove.length)return s;
        }
      }
      if(size===2){
        // XY-wing: pivot XY, wings XZ and YZ, eliminate Z from common peers.
        const pairs=cells.filter(i=>count(masks[i])===2);
        for(const p of pairs){
          const wings=pairs.filter(i=>sees[p].has(i)&&count(masks[i]&masks[p])===1);
          for(const [x,y] of combinations(wings,2)){
            const z=masks[x]&masks[y];
            if(count(z)!==1||(z&masks[p])||(masks[x]|masks[y])!==(masks[p]|z))continue;
            const s=eliminate('xyWing',peers[x].filter(i=>sees[y].has(i)&&i!==p),z);if(s.remove.length)return s;
          }
        }
      }
    }
    return null;
  }
  while(a.some(v=>!v)){
    if(cells.some(i=>!a[i]&&!masks[i]))throw Error('Candidate contradiction');
    for(const u of units)for(const d of numbers)if(!u.some(i=>a[i]===d||masks[i]&bit(d)))throw Error('Unit contradiction');
    const step=next();if(!step)break;
    if(step.place){
      const [i,d]=step.place;
      if(answer&&answer[i]!==d)throw Error('Incorrect placement');
      a[i]=d;masks[i]=0;for(const j of peers[i])masks[j]&=~bit(d);
    }
    for(const [i,m] of step.remove){
      if(answer&&(m&bit(answer[i])))throw Error('Eliminated solution candidate');
      masks[i]&=~m;
    }
    const t=step.technique;
    histogram[t]=(histogram[t]||0)+1;score+=weights[t];stepCount++;
    if(hardest===null||weights[t]>weights[hardest])hardest=t;
    peak=Math.max(peak,ranks[t]);if(trace)steps.push(step);
  }
  const solved=a.every(Boolean);
  if(solved)parse(a);
  return {solved,peak,hardest,score,stepCount,histogram,remaining:a.filter(v=>!v).length,...(trace?{steps}:{})};
}
