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
export async function unlock(user,pin){
 const previous=sessionStorage.getItem(session);
 if(user===undefined&&!previous)return null;
 if(!header){
   const response=await fetch('catalog.json',{cache:'no-cache'});
   if(!response.ok)throw Error('catalog');
   header=await response.json();
   if(!header.box||header.rounds!==1200000)throw Error('catalog');
 }
 let raw;
 if(user===undefined)raw=decode(previous);
 else{
   const input=await crypto.subtle.importKey('raw',utf8.encode(user+'\0'+pin),'PBKDF2',false,['deriveBits']);
   raw=await crypto.subtle.deriveBits({name:'PBKDF2',salt:decode(header.salt),iterations:header.rounds,hash:'SHA-256'},input,256);
 }
 const candidate=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
 try{
   const catalog=JSON.parse(text.decode(await decrypt(candidate,decode(header.box),'catalog-v1')));
   key=candidate;files=new Map(Object.entries(catalog.files));
   sessionStorage.setItem(session,encode(raw));
   return catalog.rows;
 }catch(error){
   sessionStorage.removeItem(session);
   if(error.name==='OperationError')return null;
   throw error;
 }
}
export async function read(path){
 const entry=files?.get(path);
 if(!entry||!/^[a-f0-9]{64}$/.test(entry.id))throw Error('asset');
 const response=await fetch('library/'+entry.id+'.bin');
 if(!response.ok)throw Error('unavailable');
 const bytes=await decrypt(key,new Uint8Array(await response.arrayBuffer()),path);
 if(!entry.gzip)return bytes;
 return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export async function readText(path){return text.decode(await read(path));}
export async function imageUrl(path){
 const type={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',mp4:'video/mp4',webm:'video/webm',svg:'image/svg+xml',avif:'image/avif'}[path.split('.').pop().toLowerCase()];
 if(!type)throw Error('media');
 return URL.createObjectURL(new Blob([await read(path)],{type}));
}
function lock(){
 sessionStorage.removeItem(session);
 if(window===top)location.replace('./');
}
export function logout(){signal?.postMessage('logout');lock();}
if(signal)signal.onmessage=e=>{if(e.data==='logout')lock();};
addEventListener('pageshow',event=>{
 if(event.persisted&&key&&!sessionStorage.getItem(session))lock();
});
