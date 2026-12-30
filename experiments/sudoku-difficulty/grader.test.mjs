import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {exact,grade,weights} from './grader.mjs';
const {fixtures}=JSON.parse(readFileSync(new URL('./fixtures.json',import.meta.url)));
for(const f of fixtures)test(f.id,()=>{
  const {solutions,answer}=exact(f.puzzle);
  assert.equal(solutions,1);assert.equal(answer.join(''),f.solution);
  const {steps,...r}=grade(f.puzzle,{answer,trace:true});
  assert.deepEqual(r,f.expected);
  assert.equal(steps.length,r.stepCount);
  assert.equal(steps.reduce((sum,s)=>sum+weights[s.technique],0),r.score);
  assert.equal(r.solved,r.remaining===0);
  // Digit relabeling must preserve uniqueness and valid logical deductions;
  // deterministic step ordering and score may legitimately change.
  const relabel=s=>s.replace(/[1-9]/g,d=>String(10-Number(d)));
  const transformed=exact(relabel(f.puzzle));
  assert.equal(transformed.solutions,1);
  assert.equal(transformed.answer.join(''),relabel(f.solution));
  grade(relabel(f.puzzle),{answer:transformed.answer});
});
test('reject duplicate givens and malformed input',()=>{
  assert.throws(()=>exact('11'+'0'.repeat(79)));
  assert.throws(()=>grade('0'.repeat(80)));
  assert.throws(()=>grade('x'+'0'.repeat(80)));
});
test('independent solver finds multiple solutions',()=>assert.equal(exact('0'.repeat(81)).solutions,2));
test('valid complete puzzle has one solution and zero steps',()=>{
  const solution=fixtures[0].solution;
  assert.equal(exact(solution).solutions,1);
  const r=grade(solution);
  assert.equal(r.solved,true);assert.equal(r.stepCount,0);assert.equal(r.score,0);
});
test('all implemented technique families are represented',()=>{
  const covered=new Set(fixtures.flatMap(f=>Object.keys(f.expected.histogram)));
  assert.deepEqual([...covered].sort(),Object.keys(weights).sort());
});
