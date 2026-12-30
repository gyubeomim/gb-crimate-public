// Only authenticated bytes are handed to the viewer. No credentials are sent to a server.
const utf8=new TextEncoder(),text=new TextDecoder();
const session='gb-crimate-public:v1';
const signal=typeof BroadcastChannel==='function'?new BroadcastChannel(session):null;
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const encode=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes)));
let key,files,header;
async function decrypt(secret,bytes,path){
 return crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12),additionalData:utf8.encode(path)},secret,bytes.subarray(12));
}
// A persistent login uses a non-exportable CryptoKey. The marker also invalidates
// restored pages if the user signed out in another tab.
const loginMarker=session+':remember';
function savedKey(method,value){
 return new Promise((resolve,reject)=>{
   const request=indexedDB.open(session,1);
   request.onupgradeneeded=()=>request.result.createObjectStore('vault');
   request.onerror=()=>reject(request.error);
   request.onsuccess=()=>{
     const db=request.result;
     try{
       const tx=db.transaction('vault',method==='get'?'readonly':'readwrite');
       const store=tx.objectStore('vault');
       const action=method==='put'?store.put(value,'login'):store[method]('login');
       tx.oncomplete=()=>resolve(action.result);
       tx.onabort=()=>reject(tx.error);
     }catch(error){reject(error);}
     finally{db.close();}
   };
 });
}
async function forget(){
 localStorage.removeItem(loginMarker);
 await savedKey('delete').catch(()=>{});
}
export async function unlock(user,pin,keep=false){
 const previous=sessionStorage.getItem(session);
 const remembered=localStorage.getItem(loginMarker);
 let raw,candidate;
 if(user===undefined&&!previous){
   if(!remembered)return null;
   const record=await savedKey('get').catch(()=>null);
   if(!record||record.id!==remembered)return null;
   candidate=record.key;
 }
 if(!header){
   const response=await fetch('catalog.json',{cache:'no-cache'});
   if(!response.ok)throw Error('catalog');
   header=await response.json();
   if(!header.box||header.rounds!==1200000)throw Error('catalog');
 }
 if(!candidate){
   if(user===undefined)raw=decode(previous);
   else{
     const input=await crypto.subtle.importKey('raw',utf8.encode(user+'\0'+pin),'PBKDF2',false,['deriveBits']);
     raw=await crypto.subtle.deriveBits({name:'PBKDF2',salt:decode(header.salt),iterations:header.rounds,hash:'SHA-256'},input,256);
   }
   candidate=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
 }
 let catalog;
 try{
   catalog=JSON.parse(text.decode(await decrypt(candidate,decode(header.box),'catalog-v1')));
 }catch(error){
   if(error.name!=='OperationError')throw error;
   if(user===undefined){
     sessionStorage.removeItem(session);
     if(!previous&&remembered)await forget();
   }
   return null;
 }
 if(user!==undefined&&keep){
   const id=crypto.randomUUID();
   try{
     await savedKey('put',{id,key:candidate});
     localStorage.setItem(loginMarker,id);
   }catch{throw Error('remember');}
   sessionStorage.removeItem(session);
 }else if(user!==undefined){
   if(remembered)await forget();
   sessionStorage.setItem(session,encode(raw));
 }else if(!previous&&localStorage.getItem(loginMarker)!==remembered)return null;
 key=candidate;files=new Map(Object.entries(catalog.files));
 return catalog.rows;
}
export async function read(path,signal){
 const entry=files?.get(path);
 if(!entry||!/^[a-f0-9]{64}$/.test(entry.id))throw Error('asset');
 const response=await fetch('library/'+entry.id+'.bin',{cache:'force-cache',signal});
 if(!response.ok)throw Error('unavailable');
 const bytes=await decrypt(key,new Uint8Array(await response.arrayBuffer()),path);
 if(!entry.gzip)return bytes;
 return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export async function readText(path,signal){return text.decode(await read(path,signal));}
export async function imageUrl(path,signal){
 const type={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',mp4:'video/mp4',webm:'video/webm',svg:'image/svg+xml',avif:'image/avif'}[path.split('.').pop().toLowerCase()];
 if(!type)throw Error('media');
 return URL.createObjectURL(new Blob([await read(path,signal)],{type}));
}
function lock(){
 sessionStorage.removeItem(session);
 if(window===top)location.replace('./');
}
export async function logout(){
 if(localStorage.getItem(loginMarker))await forget();
 signal?.postMessage('logout');lock();
}
if(signal)signal.onmessage=e=>{if(e.data==='logout')lock();};
addEventListener('pageshow',event=>{
 if(event.persisted&&key&&!sessionStorage.getItem(session)&&!localStorage.getItem(loginMarker))lock();
});
