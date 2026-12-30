const params=new URLSearchParams(location.search);
const id=params.get('id')||new URLSearchParams(location.hash.slice(1)).get('id');
if(params.get('solo')==='1')document.documentElement.classList.add('solo');
const send=data=>parent.postMessage({channel:'public/1',...data},location.origin);
try{
  if(!/^[a-z0-9_-]{1,120}$/i.test(id||'')) throw Error();
  // The modal starts one authenticated read in parallel with the player. Standalone
  // links still need to establish their own session before accessing any bytes.
  let source;
  const host=window.frameElement;
  if(host?.readLesson)source=await host.readLesson(id);
  else if(host&&parent.frameElement?.readInline)source=await parent.frameElement.readInline(id);
  else{
    const {unlock,readText}=await import('./vault.js?v=5');
    if(!await unlock()){
      if(top===window)location.replace('./?play='+encodeURIComponent(id));
      throw Error('locked');
    }
    source=await readText('data/'+id+'.json');
  }
  document.getElementById('lesson-data').textContent=source;
  if(host?.readLesson)document.getElementById('lesson').textContent='';
  const player=document.createElement('script');
  player.type='module';
  const bundle=document.querySelector('link[rel=modulepreload]');
  player.src=bundle.href;
  player.integrity=bundle.integrity;
  player.crossOrigin='anonymous';
  player.onerror=()=>send({failure:true});
  // The public player decides which sequences are timed, including interactive worlds.
  let previous='',ready=false;
  const update=()=>{
    const stage=document.querySelector('.stage');
    if(!stage)return;
    const [width,height=1]=stage.style.aspectRatio.split('/').map(Number);
    const size=width/height||16/9;
    const timed=!!document.querySelector('.animation-bar');
    const pages=!!document.querySelector('nav output');
    const key=size+'/'+timed+'/'+pages;
    if(previous!==key){previous=key;send({size,timed,pages});}
    if(!ready&&stage.querySelector('canvas,svg')){
      ready=true;
      requestAnimationFrame(()=>send({ready:true}));
    }
  };
  new MutationObserver(update).observe(document.getElementById('lesson'),{childList:true,subtree:true});
  document.body.append(player);
  addEventListener('keydown',e=>{
    if(e.target.closest('input,button,select,textarea')||e.ctrlKey||e.metaKey||e.altKey)return;
    if(['Space','Escape','KeyF','ArrowLeft','ArrowRight'].includes(e.code)){
      e.preventDefault();send({key:e.code});
    }
  });
}catch{
  document.getElementById('lesson').textContent='이 자료를 열 수 없습니다.';
  send({failure:true});
}
