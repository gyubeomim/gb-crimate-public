import {unlock,readText} from './vault.js?v=2';
const params=new URLSearchParams(location.search);
const id=params.get('id');
if(params.get('solo')==='1')document.documentElement.classList.add('solo');
const send=data=>parent.postMessage({channel:'public/1',...data},location.origin);
try{
  if(!/^[a-z0-9_-]{1,120}$/i.test(id||'')) throw Error();
  if(!await unlock()){
    if(top===window)location.replace('./?play='+encodeURIComponent(id));
    throw Error('locked');
  }
  const data=JSON.parse(await readText('data/'+id+'.json')), slide=data.document.slides[0];
  document.getElementById('lesson-data').textContent=JSON.stringify(data);
  const {width,height}=slide.appearance?.canvasSize||{width:1280,height:720};
  send({size:width/height,slides:data.document.slides.length});
  const player=document.createElement('script');
  player.type='module';
  player.src='https://gyubeomim.github.io/gb-ai-note/assets/crimate/player-O2MSP2JI.js';
  player.integrity='sha256-5vIZvxFmUhQaqnHol2vOyoJ1BXBghk6A5m2UvtCPnek=';
  player.crossOrigin='anonymous';
  player.onerror=()=>send({failure:true});
  // The public player decides which sequences are timed, including interactive worlds.
  let previous='';
  const update=()=>{
    const stage=document.querySelector('.stage');
    if(!stage)return;
    const size=Number(stage.style.aspectRatio)||width/height;
    const timed=!!document.querySelector('.animation-bar');
    const key=size+'/'+timed;
    if(previous!==key){previous=key;send({size,timed,slides:data.document.slides.length});}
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
