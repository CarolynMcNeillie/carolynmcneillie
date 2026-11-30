// Optional Google Docs mirror. Tokens are held only in memory.
const title='Three Hundred — Collected Writing';
const scope='https://www.googleapis.com/auth/drive.file';
const drive='https://www.googleapis.com/drive/v3/files';
const docs='https://docs.googleapis.com/v1/documents';
const pause=60000;
export function setupDocsBackup({auth,uid,db,collection,getDocsFromServer,GoogleAuthProvider,reauthenticateWithPopup,editor}){
 const $=id=>document.getElementById(id),key='three-hundred-docs:'+uid;
 const box=document.createElement('section'),heading=document.createElement('h2'),note=document.createElement('p'),connect=document.createElement('button'),now=document.createElement('button'),stop=document.createElement('button'),link=document.createElement('a');
 heading.textContent='Google Docs backup.'; note.className='note';note.setAttribute('role','status');
 for(const button of [connect,now,stop]){button.type='button';button.className='action'}
 connect.textContent='Connect Google Docs';now.textContent='Back up now';stop.textContent='Pause Google Docs backup';
 link.className='back';link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open backup document';link.hidden=true;
 box.append(heading,note,connect,now,stop,link);$('backup').after(box);
 let token=null,busy=false,timer=null,docId=null,generation=0,lastVersion=null;
 function status(t){note.textContent=t}
 function controls(){connect.classList.toggle('hidden',!!token);now.classList.toggle('hidden',!token);stop.classList.toggle('hidden',!token);now.disabled=busy;connect.disabled=busy}
 function reset(message){generation++;token=null;clearInterval(timer);timer=null;status(message);controls()}
 function active(g){if(generation!==g||!token||auth.currentUser?.uid!==uid)throw Error('Backup paused')}
 async function request(url,options={},g=generation){
  active(g);
  const response=await fetch(url,{...options,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...options.headers}});
  active(g);
  if(response.status===401){reset('Google authorization expired. Reconnect to resume backups.');throw Error('Authorization expired')}
  if(!response.ok){
   const error=await response.json().catch(()=>({}));
   const api=url.startsWith(drive)?'Google Drive':'Google Docs';
   const reason=error.error?.details?.find(d=>d.reason)?.reason||error.error?.errors?.[0]?.reason||error.error?.status||'';
   if(response.status===403){
    if(['SERVICE_DISABLED','accessNotConfigured'].includes(reason))throw Error(api+' API is not enabled in your Google Cloud project');
    if(['ACCESS_TOKEN_SCOPE_INSUFFICIENT','insufficientPermissions'].includes(reason)){reset('Google did not grant the requested file permission. Reconnect and allow access to files created by Three Hundred.');throw Error('Missing file permission')}
   }
   throw Error(api+' API '+response.status+(reason?' ('+reason+')':'')+(error.error?.message?' — '+error.error.message:''));
  }
  return response.json();
 }
 function showLink(){if(!docId)return;link.href='https://docs.google.com/document/d/'+encodeURIComponent(docId)+'/edit';link.hidden=false}
 async function findDoc(g){
  const q="trashed = false and mimeType = 'application/vnd.google-apps.document' and appProperties has { key='threeHundred' and value='"+uid+"' }";
  const files=await request(drive+'?'+new URLSearchParams({q,fields:'nextPageToken,files(id,name)',pageSize:'10'}),{},g);
  if(files.nextPageToken||files.files.length>1)throw Error('Multiple backup documents found. No document was changed.');
  if(files.files.length)return files.files[0].id;
  const file=await request(drive+'?fields=id',{method:'POST',body:JSON.stringify({name:title,mimeType:'application/vnd.google-apps.document',appProperties:{threeHundred:uid}})},g);
  return file.id;
 }
 function bodyText(document){
  const content=document.body?.content;
  if(!Array.isArray(content)||!content.length)throw Error('Backup document body unavailable; no changes made.');
  // Google Docs starts the body with a section-break structural element.
  const paragraphs=content.filter((e,i)=>!(i===0&&e.sectionBreak&&e.endIndex===1));
  if(!paragraphs.length||paragraphs.some(e=>!e.paragraph||!Array.isArray(e.paragraph.elements)||e.paragraph.elements.some(x=>typeof x.textRun?.content!=='string')))throw Error('Backup document structure changed; backup paused to protect it.');
  return paragraphs.flatMap(e=>e.paragraph.elements.map(x=>x.textRun.content)).join('');
 }
 async function digest(text){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')}
 async function backup(force=false){
  if(!token||busy||document.hidden||auth.currentUser?.uid!==uid)return;
  if(editor.hasPending()||editor.hasDirty()){status('Waiting for your writing to sync before backing up.');return}
  const version=editor.backupVersion();if(!force&&lastVersion===version)return;
  busy=true;controls();const g=generation;
  try{
   if(!docId){docId=await findDoc(g);showLink()}
   const current=await request(docs+'/'+encodeURIComponent(docId),{},g);
   const old=bodyText(current);
   const remote=await getDocsFromServer(collection(db,'users',uid,'entries'));
   active(g);if(editor.hasPending()||editor.hasDirty())return;
   const entries=remote.docs.map(d=>({date:d.id,...d.data()})).filter(r=>/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&typeof r.text==='string'&&r.text.trim()).sort((a,b)=>a.date.localeCompare(b.date));
   if(!entries.length){status('No synced writing to back up yet.');return}
   const next=title+'\n\n'+entries.map(r=>r.date+'\n\n'+r.text).join('\n\n──────────\n\n')+'\n';
   const hash=await digest(old),nextHash=await digest(next);
   let previous=null;try{previous=JSON.parse(localStorage.getItem(key)||'null')}catch{}
   const metadata=await request(drive+'/'+encodeURIComponent(docId)+'?fields=appProperties',{},g);
   const sharedHash=metadata.appProperties?.threeHundredBackupHash;
   async function remember(verifiedHash){
    await request(drive+'/'+encodeURIComponent(docId)+'?fields=id',{method:'PATCH',body:JSON.stringify({appProperties:{threeHundredBackupHash:verifiedHash}})},g);
    try{localStorage.setItem(key,JSON.stringify({id:docId,hash:verifiedHash}))}catch{}
   }
   if(old===next){if(sharedHash!==nextHash)await remember(nextHash);lastVersion=version;status('Backup up to date.');return}
   const recognized=sharedHash===hash||(!sharedHash&&previous?.id===docId&&previous.hash===hash);
   if(old!=='\n'&&!recognized){
    if(!force){status('Backup paused: an unverified document change was found. Tap Back up now to review recovery options.');return}
    if(!confirm('The existing backup cannot be verified. Three Hundred can preserve a separate copy of it in Google Drive before updating the original from your synced writing. Continue?'))return;
    const copy=await request(drive+'/'+encodeURIComponent(docId)+'/copy?fields=id,appProperties',{method:'POST',body:JSON.stringify({name:title+' — preserved copy '+new Date().toISOString(),appProperties:{threeHundred:null,threeHundredBackupHash:null}})},g);
    if(!copy.id||copy.id===docId)throw Error('Could not verify preserved copy');
    if(copy.appProperties?.threeHundred)await request(drive+'/'+encodeURIComponent(copy.id)+'?fields=id',{method:'PATCH',body:JSON.stringify({appProperties:{threeHundred:null,threeHundredBackupHash:null}})},g);
   }
   const end=current.body.content.at(-1).endIndex-1;
   if(!current.revisionId)throw Error('No document revision available; no changes made.');
   const requests=[];if(end>1)requests.push({deleteContentRange:{range:{startIndex:1,endIndex:end}}});
   requests.push({insertText:{location:{index:1},text:next.slice(0,-1)}});
   active(g);if(editor.hasPending()||editor.hasDirty())return;
   await request(docs+'/'+encodeURIComponent(docId)+':batchUpdate',{method:'POST',body:JSON.stringify({writeControl:{requiredRevisionId:current.revisionId},requests})},g);
   const actual=await request(docs+'/'+encodeURIComponent(docId),{},g);
   if(bodyText(actual)!==next)throw Error('Backup verification differs; automatic updates paused.');
   await remember(nextHash);
   lastVersion=version;status('Backed up '+entries.length+' entries · '+new Date().toLocaleTimeString());
  }catch(e){if(g===generation)status('Backup not completed: '+e.message+'. Your writing is still saved separately in Three Hundred.')}
  finally{busy=false;controls()}
 }
 connect.onclick=async()=>{
  if(busy||auth.currentUser?.uid!==uid)return;
  busy=true;controls();status('Connecting to Google…');
  try{
   const provider=new GoogleAuthProvider();provider.addScope(scope);provider.setCustomParameters({prompt:'consent'});
   const result=await reauthenticateWithPopup(auth.currentUser,provider);
   if(result.user.uid!==uid)throw Error('Use the same Google account as Three Hundred');
   token=GoogleAuthProvider.credentialFromResult(result)?.accessToken;
   if(!token)throw Error('No Google access token returned');
   generation++;lastVersion=null;status('Connected. This dedicated backup document is managed by Three Hundred; make a copy before editing it.');
   clearInterval(timer);timer=setInterval(()=>{if(!document.hidden)backup()},pause);
  }catch(e){reset('Could not connect Google Docs ('+(e.code||e.message)+'). Your writing is unaffected.')}
  finally{busy=false;controls();if(token)backup()}
 };
 now.onclick=()=>backup(true);stop.onclick=()=>reset('Backup paused. The Google document is unchanged.');
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&token)backup()});
 window.addEventListener('online',()=>{if(token)backup()});
 status('Optional: authorize access only to files Three Hundred creates. Backups run while the app is open and Google authorization remains active.');controls();
}
