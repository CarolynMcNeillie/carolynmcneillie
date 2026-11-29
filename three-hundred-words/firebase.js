import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {getAuth,GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signOut,reauthenticateWithPopup,setPersistence,browserLocalPersistence} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {getFirestore,collection,doc,getDocsFromServer,runTransaction} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import {startEditor} from './editor.js';
import {setupDocsBackup} from './docs-backup.js';
const app=initializeApp({
 apiKey:"AIzaSyANlCzgT5cSdL_R8chQ2w0ji-pKOdnGRJU",
 authDomain:"three-hundred-7e2a1.firebaseapp.com",
 projectId:"three-hundred-7e2a1",
 storageBucket:"three-hundred-7e2a1.firebasestorage.app",
 messagingSenderId:"1028380081292",
 appId:"1:1028380081292:web:4f3b813d24616798248fa9"
});
const auth=getAuth(app),db=getFirestore(app),$=id=>document.getElementById(id);
let activeUid=null,editor;
const persistenceReady=setPersistence(auth,browserLocalPersistence).then(()=>true,()=>false);
$('google').onclick=async()=>{
 $('google').disabled=true;$('loginStatus').textContent='Opening Google sign-in…';
 try{if(!await persistenceReady)throw Object.assign(Error('Browser storage unavailable'),{code:'persistent-storage-unavailable'});await signInWithPopup(auth,new GoogleAuthProvider())}
 catch(e){$('loginStatus').textContent='Sign-in could not complete. Please try again ('+(e.code||'unknown error')+').'}
 finally{$('google').disabled=false}
};
persistenceReady.then(persisted=>onAuthStateChanged(auth,user=>{
 if(activeUid&&activeUid!==user?.uid){
  editor?.flushCache();$('app').classList.add('hidden');$('navigation').classList.add('hidden');
  location.reload();return;
 }
 if(!user){$('loginStatus').textContent=persisted?'Your private daily writing space.':'Persistent sign-in storage is unavailable. Check browser privacy settings.';$('google').disabled=false;return}
 if(activeUid)return;
 activeUid=user.uid;
 $('login').classList.add('hidden');$('app').classList.remove('hidden');$('navigation').classList.remove('hidden');
 editor=startEditor({uid:user.uid,auth,db,collection,doc,getDocsFromServer,runTransaction});
 setupDocsBackup({auth,uid:user.uid,db,collection,getDocsFromServer,GoogleAuthProvider,reauthenticateWithPopup,editor});
}));
$('logout').onclick=async()=>{
 editor?.flushCache();
 if(editor?.hasDirty()){alert('Some writing could not be saved on this device. Export a backup before signing out.');return}
 if(editor?.hasPending()&&!confirm('Some writing has not synced. Download a backup before signing out. Sign out anyway?'))return;
 await signOut(auth);
};
