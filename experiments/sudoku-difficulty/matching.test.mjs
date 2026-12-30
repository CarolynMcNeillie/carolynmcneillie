import test from 'node:test';
import assert from 'node:assert/strict';
import {matchesSelected,start,move} from '../../sudoku/game.js';
import {readFileSync,existsSync} from 'node:fs';
test('matching notes uses existing cell highlight, optional and disabled in erase mode',()=>{
 const mask=(1<<9)|(1<<3);
 assert.equal(matchesSelected(0,mask,9,'Notes',true),true);
 assert.equal(matchesSelected(0,mask,3,'',true),true);
 assert.equal(matchesSelected(0,mask,8,'',true),false);
 assert.equal(matchesSelected(0,mask,9,'',false),false);
 assert.equal(matchesSelected(9,0,9,'',false),true);
 assert.equal(matchesSelected(8,mask,9,'',true),false);
 assert.equal(matchesSelected(0,mask,9,'Erase',true),false);
 assert.equal(matchesSelected(9,0,9,'Erase',true),false);
});
test('add, remove and undo a note restore correct matching',()=>{
 const g=start(3),i=g.clues.indexOf(0);g.digit=9;g.mode='Notes';
 move(g,i);assert.equal(matchesSelected(g.values[i],g.notes[i],9,g.mode,true),true);
 move(g,i);assert.equal(matchesSelected(g.values[i],g.notes[i],9,g.mode,true),false);
 [g.values,g.notes,g.digit]=g.history.pop();assert.equal(matchesSelected(g.values[i],g.notes[i],9,g.mode,true),true);
 g.mode='Erase';move(g,i);assert.equal(g.notes[i],0);
});
test('all bank modules and entrypoint included in service worker pre-cache',()=>{
 const dir=new URL('../../sudoku/',import.meta.url);
 const sw=readFileSync(new URL('sw.js',dir),'utf8');
 const shell=sw.match(/const APP_SHELL = \[([\s\S]*?)\];/)[1];
 const files=[...shell.matchAll(/'([^']+)'/g)].map(x=>x[1]);
 for(const f of files){assert.ok(existsSync(new URL(f.split('?')[0],dir)),f);}
 for(const f of ['puzzle-bank.js','puzzles-easy.js','puzzles-medium.js','puzzles-hard.js','puzzles-expert.js','score-version.js?v=8','game.js?v=8'])assert.ok(files.includes('./'+f));
 assert.ok(files.includes('./sudoku.js?v=8'));
});
