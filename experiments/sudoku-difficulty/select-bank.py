"""Select a disjoint bank from independently solved and SE-rated candidates.
Usage: python select-bank.py candidates_dir rating_files...
Run from repo root. Candidate files are JSON of [id,puzzle,solution] triples
(or groups of four arrays of triples). Ratings are serate %g %r/%p/%d.
"""
import json,sys,random
from pathlib import Path
from collections import Counter
from hashlib import sha256
folder=Path(sys.argv[1]); ratings={}
for p in sys.argv[2:]:
 for line in Path(p).read_text().splitlines():
  try:
   grid,rs=line.split()
   if len(grid)==81: ratings[grid]=float(rs.split('/')[0])
  except ValueError: continue
candidates={}
for p in sorted(folder.glob('*.json')):
 data=json.loads(p.read_text())
 for e in (sum(data,[]) if not isinstance(data[0][0],str) else data):
  i,g,s=e
  if g in ratings: candidates[g]=[i,g,s,ratings[g]]
bands=[(1.0,1.5),(1.7,2.6),(2.8,3.8),(4.0,6.6)]
target=[500,500,400,500]
names=['easy','medium','hard','expert']
rng=random.Random(20261230); bank=[]
for k,(lo,hi) in enumerate(bands):
 pool=[e for e in candidates.values() if lo<=e[3]<=hi]
 rng.shuffle(pool)
 if k==3: pool.sort(key=lambda e:e[3],reverse=True)
 chosen=pool[:target[k]]
 if len(chosen)!=target[k]:raise RuntimeError((k,len(chosen)))
 rng.shuffle(chosen)
 path=Path('sudoku')/('puzzles-'+names[k]+'.js')
 path.write_text('// Generated from independently checked puzzles; tuple: ID, givens, solution, SE ER.\nexport default '+json.dumps(chosen,separators=(',',':'))+';\n')
 bank.append(chosen)
 print(names[k],len(chosen),dict(sorted(Counter(e[3] for e in chosen).items())))
# Matching catalog is generated from the exact bank contents.
catalog={e[0]:k for k,entries in enumerate(bank) for e in entries}
assert len(catalog)==sum(target)
Path('/tmp/sudoku-release-catalog.json').write_text(json.dumps(catalog,separators=(',',':')))
