import test from 'node:test';
import assert from 'node:assert/strict';
import {LEGACY_VERSION,GRADED_VERSION,ACTIVE_VERSION,versionOf,scoreUrl,scoreFromGame,bestTimes,recordBest} from '../../sudoku/score-version.js';

const oldGame={id:'old-uuid',level:3,ms:1000};
const newGame={id:'new-uuid',level:3,ms:2000,graderVersion:GRADED_VERSION,puzzleId:'certified-expert-001'};
test('legacy game and previously queued score retain the existing endpoint',()=>{
  const queued=scoreFromGame(oldGame,'Sarah');
  assert.deepEqual(queued,{name:'Sarah',id:'old-uuid',level:3,ms:1000});
  assert.equal(versionOf(queued),LEGACY_VERSION);
  assert.match(scoreUrl(versionOf(queued),queued.level),/\/scores\?level=3$/);
  assert.equal(ACTIVE_VERSION,GRADED_VERSION); // legacy games still use old endpoint
});
test('graded game and offline JSON roundtrip retain separate route and puzzle identity',()=>{
  const queue=JSON.parse(JSON.stringify(scoreFromGame(newGame,'Sarah')));
  assert.equal(versionOf(queue),GRADED_VERSION);
  assert.equal(queue.puzzleId,newGame.puzzleId);
  assert.match(scoreUrl(versionOf(queue),queue.level),/\/scores\/graded-v1\?level=3$/);
  assert.match(scoreUrl(versionOf(queue)),/\/scores\/graded-v1$/);
});
test('unknown version and missing graded identity never fall back to legacy',()=>{
  for(const invalid of [{...newGame,graderVersion:'newer'},{...newGame,puzzleId:undefined}]){
    assert.equal(versionOf(invalid),null);
    assert.throws(()=>scoreFromGame(invalid,'Sarah'));
    assert.throws(()=>scoreUrl(versionOf(invalid)));
  }
});
test('graded personal bests begin empty; existing times and lifetime counters stay intact',()=>{
  const state={best:[1000,2000,3000,4000],played:15,wins:14,total:100000};
  assert.deepEqual(bestTimes(state,GRADED_VERSION),[]);
  recordBest(state,newGame);recordBest(state,{...newGame,ms:3000});
  assert.equal(bestTimes(state,GRADED_VERSION)[3],2000);
  assert.deepEqual(state.best,[1000,2000,3000,4000]);
  recordBest(state,oldGame);
  assert.equal(state.best[3],1000);
  assert.equal(bestTimes(state,GRADED_VERSION)[3],2000);
  assert.deepEqual([state.played,state.wins,state.total],[15,14,100000]);
});
test('invalid difficulty cannot build a scoreboard URL',()=>{
  assert.throws(()=>scoreUrl(GRADED_VERSION,4));
  assert.throws(()=>scoreUrl(GRADED_VERSION,'3'));
});
