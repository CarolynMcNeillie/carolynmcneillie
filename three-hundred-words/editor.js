export function startEditor({uid,auth,db,collection,doc,getDocsFromServer,runTransaction}){
const $=id=>document.getElementById(id),account=uid,key='three-hundred-firebase-v1:'+account,goal=300;let entries={},selected=today(),view='write',month=new Date(),timers={},saving={},connected=false;
function today(){let d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function dateObj(s){return new Date(s+'T12:00:00')}function fmt(d,opts){return dateObj(d).toLocaleDateString('en-CA',opts)}
function words(t){return (t.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)||[]).length}
function flat(r){const {kind,...entry}=r;return entry}
function record(d){return entries[d]||{text:'',updated:0}}
const prefix=key+':',dirty=new Set();
function showWarning(t){$('warning').textContent=t;$('warning').classList.toggle('hidden',!t)}
function cache(d){try{localStorage.setItem(prefix+d,JSON.stringify(entries[d]));dirty.delete(d);return true}catch{dirty.add(d);showWarning('Device backup unavailable. Export your writing regularly.');return false}}
function restoreCache(){
 const read=(p)=>{try{for(let i=0;i<localStorage.length;i++){let k=localStorage.key(i);if(!k?.startsWith(p))continue;try{let d=k.slice(p.length),r=JSON.parse(localStorage.getItem(k));if(/^\d{4}-\d{2}-\d{2}$/.test(d)&&typeof r?.text==='string')entries[d]=flat(r)}catch{}}}catch{}};
 read(prefix);
 for(let d of Object.keys(entries)){if(entries[d]&&typeof entries[d].text==='string')entries[d]=flat(entries[d])}
}
restoreCache();
const editor=$('editor');let updateTimer=0,cacheTimer=0,lastCount=-1,deferredLoad=false,loading=false;
function queueCache(d){dirty.add(d);if(!cacheTimer)cacheTimer=setTimeout(flushCache,350)}
function flushCache(){clearTimeout(cacheTimer);cacheTimer=0;for(let d of dirty)cache(d);if(record(selected).pending&&!dirty.has(selected)&&$('status').textContent==='Saving…')setStatus('Saved on device')}
function queueUpdate(){if(!updateTimer)updateTimer=setTimeout(()=>{updateTimer=0;update()},180)}
function setStatus(t){if($('status').textContent!==t)$('status').textContent=t}
let lastBadge=null,badgeEnabled=false;
const badgeKey='three-hundred-home-badge';
try{badgeEnabled=localStorage.getItem(badgeKey)==='yes'}catch{}
const badgeButton=document.createElement('button'),badgeNote=document.createElement('p');
badgeButton.type='button';badgeButton.className='action';badgeNote.className='note';
$('backup').before(badgeButton,badgeNote);
const badgeSupported=typeof navigator.setAppBadge==='function'&&typeof navigator.clearAppBadge==='function'&&typeof Notification!=='undefined';
function badgeControls(){
 badgeButton.hidden=!badgeSupported;
 badgeButton.textContent=badgeEnabled?'Disable Home Screen badge':'Enable Home Screen badge';
 badgeNote.textContent=!badgeSupported?'Home Screen badges are available on supported installed web apps.':badgeEnabled?'A red 1 means today’s 300 words are due. The badge updates while the app is open.':'Optional: show a red 1 on your app icon until you reach 300 words.';
}
function updateBadge(force=false){
 if(!badgeSupported||!badgeEnabled||Notification.permission!=='granted')return;
 const due=words(record(today()).text)<goal;
 if(!force&&due===lastBadge)return;
 lastBadge=due;
 try{Promise.resolve(due?navigator.setAppBadge(1):navigator.clearAppBadge()).catch(()=>{lastBadge=null})}catch{lastBadge=null}
}
badgeButton.onclick=async()=>{
 if(!badgeSupported)return;
 if(badgeEnabled){
  badgeEnabled=false;lastBadge=null;
  try{localStorage.removeItem(badgeKey)}catch{}
  try{await navigator.clearAppBadge()}catch{}
  badgeControls();return;
 }
 try{
  const permission=await Notification.requestPermission();
  if(permission!=='granted'){badgeNote.textContent='Badge permission was not granted. You can enable notifications and badges in your device settings.';return}
  badgeEnabled=true;try{localStorage.setItem(badgeKey,'yes')}catch{}
  badgeControls();updateBadge(true);
 }catch{badgeNote.textContent='Could not enable the badge. Open Three Hundred from your Home Screen and try again.'}
};
badgeControls();
function update(){updateBadge();let n=words(record(selected).text);if(n===lastCount)return;lastCount=n;$('count').textContent=n.toLocaleString();$('message').textContent=n>=goal?'You showed up. Keep going, if you like.':n===0?'A little every day.':(goal-n)+' more to your daily minimum.';$('orb').style.setProperty('--p',Math.min(n/goal,1));$('orb').classList.toggle('done',n>=goal)}
function applyLock(){const locked=selected!==today();editor.readOnly=locked;editor.classList.toggle('hidden',locked);$('reading').classList.toggle('hidden',!locked);$('locked').classList.toggle('hidden',!locked);$('back').classList.toggle('hidden',!locked);if(locked)$('reading').textContent=record(selected).text}
function openDay(d){if(cacheTimer)flushCache();selected=d;setView('write');$('weekday').textContent=fmt(d,{weekday:'long',year:'numeric'});$('date').textContent=fmt(d,{month:'long',day:'numeric'});$('back').classList.toggle('hidden',d===today());editor.value=record(d).text;editor.scrollTop=0;applyLock();$('status').textContent=record(d).pending?(dirty.has(d)?'Saving…':'Saved on device'):connected?'Synced':'On this device';update()}
function changed(){if(!verified||auth.currentUser?.uid!==account)return;if(selected!==today()){editor.value=record(selected).text;applyLock();return}let old=record(selected);entries[selected]={...old,text:editor.value,updated:Math.max(Date.now(),(old.updated||0)+1),pending:true};queueCache(selected);setStatus('Saving…');queueUpdate();schedule(selected)}
function schedule(d){clearTimeout(timers[d]);timers[d]=setTimeout(()=>sync(d),550)}
const collectionRef=collection(db,'users',account,'entries');
const entryRef=d=>doc(collectionRef,d);
let archiveState='loading';
let verified=false;try{verified=localStorage.getItem(key+':verified')==='yes'}catch{}
async function sync(d){
 if(!verified||auth.currentUser?.uid!==account||saving[d]||!entries[d]?.pending)return;
 const sent={...entries[d]};saving[d]=true;let success=false;
 try {
  const revision=await runTransaction(db,async tx=>{
   const snap=await tx.get(entryRef(d)),remote=snap.exists()?snap.data():null;
   if((remote?.revision||0)!==(sent.revision||0)){
    if(remote?.text===sent.text)return remote.revision;
    throw Error('conflict');
   }
   const revision=(remote?.revision||0)+1;
   tx.set(entryRef(d),{text:sent.text,updated:sent.updated,revision});return revision;
  });
  connected=true;success=true;
  if(entries[d].updated===sent.updated){entries[d]={...entries[d],pending:false,revision}}else{entries[d].revision=revision}
  cache(d);if(selected===d)setStatus(entries[d].pending?'Saved on device':'Synced');
 }catch(e){connected=false;if(e.message==='conflict'){showWarning('Another device has a newer version. Your local words are preserved. Export a backup before resolving the conflict.');if(selected===d)setStatus('Conflict · saved on device')}else if(selected===d)setStatus(dirty.has(d)?'Not backed up · offline':'Saved on device · sync unavailable')}
 finally{saving[d]=false;if(success&&entries[d]?.pending)schedule(d)}
}
async function load(){
 if(loading||auth.currentUser?.uid!==account)return;loading=true;archiveState='loading';if(view==='archive')render();
 try{
  const before={...entries},snap=await getDocsFromServer(collectionRef),remote=Object.fromEntries(snap.docs.map(x=>[x.id,x.data()]));
  connected=true;archiveState='ready';verified=true;try{localStorage.setItem(key+':verified','yes')}catch{}editor.disabled=false;$('restore').disabled=false;
  for(let [d,r] of Object.entries(remote)){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||typeof r?.text!=='string')continue;
   if(!entries[d]?.pending){
    if(entries[d]!==before[d])continue;
    if(d===selected&&view==='write'&&document.activeElement===editor&&editor.value!==r.text){deferredLoad=true;continue}
    if(entries[d]?.revision!==r.revision){entries[d]=flat(r);cache(d)}
   }else if((entries[d].revision||0)!==r.revision)showWarning('Unsynced writing on this device. Export a backup if there is a conflict.');
  }
  if(view==='write'){if(document.activeElement!==editor&&editor.value!==record(selected).text){editor.value=record(selected).text;applyLock();update()}if(!record(selected).pending)setStatus('Synced')}else render();
  updateBadge();for(let d in entries)if(entries[d].pending)schedule(d);
 }catch(e){connected=false;archiveState='unavailable';if(!verified){editor.disabled=true;$('restore').disabled=true;showWarning('Could not verify your cloud archive. Reconnect or check Firebase permissions before writing.')}if(view==='write')setStatus(dirty.has(selected)?'Not backed up · offline':'Sync unavailable')}
 finally{loading=false;if(view==='archive')render()}
}
let copyTimer;
$('copyEntry').onclick=async()=>{const button=$('copyEntry'),text=record(selected).text;clearTimeout(copyTimer);try{await navigator.clipboard.writeText(text);button.textContent='Copied!'}catch{button.textContent='Copy failed'}copyTimer=setTimeout(()=>button.textContent='Copy entry',1800)};
editor.addEventListener('beforeinput',e=>{if(selected!==today()){e.preventDefault();applyLock()}});editor.addEventListener('input',changed);$('home').onclick=()=>openDay(today());$('back').onclick=()=>openDay(today());
function dates(){return Object.keys(entries).filter(d=>words(entries[d].text)>0).sort()}
function complete(d){return words(record(d).text)>=goal}
function shift(d,n){let x=dateObj(d);x.setDate(x.getDate()+n);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')}
function setView(v){if(cacheTimer)flushCache();view=v;for(let n of ['write','rhythm','archive','total'])$(n).classList.toggle('hidden',n!==v);document.querySelectorAll('nav button').forEach(b=>{b.classList.toggle('active',b.dataset.view===v);b.setAttribute('aria-current',b.dataset.view===v?'page':'false')});window.scrollTo(0,0);render()}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>b.dataset.view==='write'?openDay(today()):setView(b.dataset.view))
function renderPageEstimate(total){
 const wordsPerPage=300;
 const pages=total/wordsPerPage;
 const roundedPages=Math.round(pages*10)/10;
 const formattedPages=roundedPages.toLocaleString(undefined,{maximumFractionDigits:1});
 let estimate=$('pageEstimate');
 if(!estimate){
  estimate=document.createElement('p');
  estimate.id='pageEstimate';
  estimate.className='note';
  $('yearWords').before(estimate);
 }
 const pageCount=pages>0&&pages<0.1?'<'+(0.1).toLocaleString():formattedPages;
 estimate.textContent=pageCount+' estimated '+(roundedPages===1?'page':'pages')+' · '+wordsPerPage+' words per page';
}
function render(){if(view==='write')return;let ds=dates();if(view==='rhythm'){let c=0,d=complete(today())?today():shift(today(),-1);while(complete(d)){c++;d=shift(d,-1)}$('streak').textContent=c;let best=0,run=0,last='';for(let k of ds.filter(complete)){run=shift(k,-1)===last?run+1:1;best=Math.max(best,run);last=k}$('best').textContent=best;$('completed').textContent=ds.filter(complete).length;calendar()}if(view==='archive'){let q=$('search').value.toLowerCase();$('entries').replaceChildren();for(let d of ds.reverse().filter(d=>[d,entries[d].text].join(' ').toLowerCase().includes(q))){let r=entries[d],b=document.createElement('button');b.className='row';let t=document.createElement('div');t.className='title';t.textContent=fmt(d,{month:'long',day:'numeric',year:'numeric'});let n=document.createElement('span');n.className='label';n.textContent=words(r.text)+' words';t.append(n);let p=document.createElement('p');p.textContent=r.text;b.append(t,p);b.onclick=()=>openDay(d);$('entries').append(b)}if(!$('entries').children.length){let notice=document.createElement('p');notice.className='archive-empty';notice.textContent=archiveState==='loading'?'Loading your archive…':archiveState==='unavailable'?'Cloud archive unavailable. Your writing may still be syncing. Try again when connected.':q?'No matching entries.':'Your first page is waiting to be written.';$('entries').append(notice)}if(archiveState!=='ready'&&$('entries').children.length&&ds.length){let status=document.createElement('p');status.className='note';status.textContent=archiveState==='loading'?'Checking cloud archive…':'Showing saved device entries; cloud archive unavailable.';$('entries').prepend(status)}if(archiveState==='unavailable'){let retry=document.createElement('button');retry.className='action';retry.textContent='Retry cloud sync';retry.onclick=load;$('entries').prepend(retry)}}if(view==='total'){let total=ds.reduce((s,d)=>s+words(entries[d].text),0),yr=today().slice(0,4),yw=ds.filter(d=>d.startsWith(yr)).reduce((s,d)=>s+words(entries[d].text),0),annual=300*((new Date(+yr+1,0,1)-new Date(+yr,0,1))/86400000);$('allCount').textContent=total.toLocaleString();renderPageEstimate(total);$('yearWords').textContent=yr+' · '+yw.toLocaleString()+' / '+annual.toLocaleString()+' words';$('yearBar').style.width=Math.min(100,yw/annual*100)+'%';$('milestones').replaceChildren();for(let m of [10000,25000,50000,100000]){let line=document.createElement('div');line.className='milestone';line.textContent=m.toLocaleString()+' words';let s=document.createElement('span');s.textContent=total>=m?'Achieved':Math.floor(total/m*100)+'%';line.append(s);$('milestones').append(line)}}}
function calendar(){let y=month.getFullYear(),m=month.getMonth(),first=new Date(y,m,1),last=new Date(y,m+1,0).getDate(),el=$('calendar');$('monthName').textContent=month.toLocaleDateString('en-CA',{month:'long',year:'numeric'});el.replaceChildren();for(let w of ['S','M','T','W','T','F','S']){let a=document.createElement('span');a.className='weekday';a.textContent=w;el.append(a)}for(let i=0;i<first.getDay();i++)el.append(document.createElement('span'));for(let i=1;i<=last;i++){let d=y+'-'+String(m+1).padStart(2,'0')+'-'+String(i).padStart(2,'0'),b=document.createElement('button');b.className='day '+(complete(d)?'complete':words(record(d).text)?'partial':'')+(d===today()?' now':'');b.textContent=i;b.disabled=d>today()||(!words(record(d).text)&&d!==today());b.setAttribute('aria-label',d+', '+words(record(d).text)+' words');b.onclick=()=>openDay(d);el.append(b)}}
$('prev').onclick=()=>{month=new Date(month.getFullYear(),month.getMonth()-1,1);calendar()};$('next').onclick=()=>{month=new Date(month.getFullYear(),month.getMonth()+1,1);calendar()};$('search').oninput=render;
function download(name,text,type){let a=document.createElement('a'),u=URL.createObjectURL(new Blob([text],{type}));a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),5000)}
function exportTxt(prefix=''){let ds=dates().filter(d=>d.startsWith(prefix));download('three-hundred-'+(prefix||'all')+'.txt',ds.map(d=>d+'\n\n'+entries[d].text).join('\n\n──────────\n\n'),'text/plain')}
$('exportAll').onclick=()=>exportTxt();$('exportMonth').onclick=()=>exportTxt(today().slice(0,7));$('backup').onclick=()=>download('three-hundred-backup.json',JSON.stringify(entries,null,2),'application/json');$('restore').onclick=()=>$('file').click();$('file').onchange=async e=>{try{if(!verified||auth.currentUser?.uid!==account||!connected)throw Error('Connect before importing');let data=JSON.parse(await e.target.files[0].text()),n=0,conflicts=0,same=0,invalid=0;if(!data||typeof data!=='object'||Array.isArray(data))throw Error();for(let [d,r] of Object.entries(data)){if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||typeof r?.text!=='string'){invalid++;continue}if(entries[d]){if(entries[d].text===r.text)same++;else conflicts++;continue}entries[d]={text:r.text,updated:Number.isFinite(r.updated)?r.updated:Date.now(),pending:true};n++;cache(d);schedule(d)}if(view==='write')openDay(selected);else render();alert(n+' entries imported; '+same+' identical; '+conflicts+' conflicts kept unchanged; '+invalid+' invalid. Keep your original backup.')}catch{alert('Could not import this backup. Check your connection and choose a valid JSON file.')}e.target.value=''}
function theme(t){document.documentElement.classList.toggle('night',t==='night');document.querySelector('meta[name=theme-color]').content=t==='night'?'#181a20':'#f5f2e9';try{localStorage.setItem('three-theme',t)}catch{};$('theme').setAttribute('aria-pressed',t==='night')};let storedTheme;try{storedTheme=localStorage.getItem('three-theme')}catch{}theme(storedTheme||(matchMedia('(prefers-color-scheme: dark)').matches?'night':'day'));$('theme').onclick=()=>theme(document.documentElement.classList.contains('night')?'day':'night')
document.addEventListener('focusout',()=>{if(cacheTimer)flushCache();if(deferredLoad){deferredLoad=false;load()}});
window.addEventListener('pagehide',flushCache);window.addEventListener('online',load);window.addEventListener('focus',()=>{if(document.activeElement!==editor&&!document.hidden)load()});let day=today(),midnightTimer;
function checkDay(){let now=today();if(now!==day){day=now;flushCache();if(view==='write'){if(selected!==now){editor.blur();applyLock()}update()}else render();updateBadge()}clearTimeout(midnightTimer);let next=new Date();next.setHours(24,0,0,0);midnightTimer=setTimeout(checkDay,Math.max(50,next-Date.now()+50))}
window.addEventListener('focus',()=>{checkDay();updateBadge(true)});checkDay();document.addEventListener('visibilitychange',()=>{if(document.hidden){flushCache();for(let d in entries)if(entries[d].pending)sync(d)}else{checkDay();load();updateBadge(true)}});$('restore').disabled=!verified;editor.disabled=!verified;openDay(today());load();

return {flushCache,backupVersion:()=>JSON.stringify(Object.keys(entries).sort().map(d=>[d,entries[d].revision||0,entries[d].updated||0])),hasPending:()=>Object.values(entries).some(r=>r.pending),hasDirty:()=>dirty.size>0};
}
