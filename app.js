import {unlock,readText,imageUrl,logout} from './vault.js?v=3';
const $=id=>document.getElementById(id);
const icons={
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 list:'M3 5h2 M3 12h2 M3 19h2 M9 5h12 M9 12h12 M9 19h12',
 history:'M3 3v6h6 M3 9a9 9 0 1 1 .5 7 M12 7v5l3.5 2',
 page:'M5 3h9l5 5v13H5z M14 3v6h5 M9 13h6 M9 17h5',
 film:'M3 4h18v16H3z M7 4v16 M17 4v16 M3 9h4 M17 9h4 M3 15h4 M17 15h4',
 screen:'M3 4h18v13H3z M12 17v4 M8 21h8',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M15 15l6 6',
 back:'M20 12H4 M11 5l-7 7 7 7',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',
 first:'M5 5v14 M19 5l-10 7 10 7z',last:'M19 5v14 M5 5l10 7-10 7z',
 play:'M7 4l13 8-13 8z',pause:'M6 4h4v16H6z M14 4h4v16h-4z',
 link:'M9 15l6-6 M7 11l-2 2a4 4 0 0 0 6 6l3-3 M17 13l2-2a4 4 0 0 0-6-6l-3 3',
 expand:'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6'
};
function icon(name){
 const i=document.createElement('i');
 i.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="'+(['play','pause'].includes(name)?'currentColor':'none')+'" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.7"><path d="'+icons[name]+'"/></svg>';
 return i;
}
document.querySelectorAll('[data-icon]').forEach(i=>i.replaceWith(icon(i.dataset.icon)));
const labels={animation:'애니메이션',post:'포스팅',slides:'슬라이드',tests:'테스트'};
const search=document.querySelector('input[type=search]');
const query=new URLSearchParams(location.search);
let tab=Object.hasOwn(labels,query.get('tab'))?query.get('tab'):'animation';
const section=row=>row.test?'tests':row.kind;
const active=query.get('id');
let catalog=[],player,frameSize=16/9,state,timed=false,extra=0,noticeTimer;
const channel='crimate-player/1';
function notice(text){
 clearTimeout(noticeTimer);$('notice').textContent=text;$('notice').hidden=false;
 noticeTimer=setTimeout(()=>$('notice').hidden=true,2400);
}
function address(id){
 const url=new URL(location.href);
 url.searchParams.set('tab',tab);
 if(id)url.searchParams.set('id',id);else url.searchParams.delete('id');
 return url;
}
function rows(){
 const words=search.value.trim().toLowerCase().split(/\s+/);
 const number=/^(?:hub\s*)?#(\d+)$|^hub\s*(\d+)$/i.exec(search.value.trim());
 const filtered=catalog.filter(row=>section(row)===tab&&(number?row.number===Number(number[1]||number[2]):words.every(word=>row.search.includes(word))));
 if($('order').value==='name')filtered.sort((a,b)=>a.title.localeCompare(b.title,'ko',{numeric:true}));
 return filtered;
}
const pictures=new Map();
const thumbnails=new IntersectionObserver(entries=>{
 for(const {target,isIntersecting} of entries){
   if(!isIntersecting||!target.isConnected)continue;
   thumbnails.unobserve(target);
   const path=target.dataset.file;
   if(!pictures.has(path))pictures.set(path,imageUrl(path));
   pictures.get(path).then(url=>target.src=url).catch(()=>{pictures.delete(path);target.hidden=true;});
 }
},{rootMargin:'240px'});
function list(){
 thumbnails.disconnect();
 const url=address();
 for(const [key,value] of [['q',search.value.trim()],['sort',$('order').value==='name'?'name':'']]){
   if(value)url.searchParams.set(key,value);else url.searchParams.delete(key);
 }
 history.replaceState(history.state,'',url);
 const filtered=rows();
 $('total').textContent=labels[tab]+' '+filtered.length;
 $('empty').hidden=filtered.length>0;
 $('empty').textContent=search.value.trim()?'검색 결과가 없습니다.':'아직 공개된 '+labels[tab]+(tab==='post'?'이 없습니다.':'가 없습니다.');
 const frag=document.createDocumentFragment();
 for(const item of filtered){
   const li=document.createElement('li'),a=document.createElement('a'),title=document.createElement('b'),date=document.createElement('time');
   a.href=address(item.id);a.dataset.id=item.id;a.title=(item.number?'Hub #'+item.number+' · ':'')+(item.description||item.title);
   if(item.cover){
     const img=new Image(58,40);img.alt='';img.loading='lazy';img.decoding='async';img.dataset.file=item.cover;thumbnails.observe(img);
     a.append(img);
   }else a.append(icon(item.kind==='post'?'page':item.kind==='slides'?'screen':'film'));
   title.textContent=item.title;
   const stamp=new Date(item.date);
   date.dateTime=item.date;
   date.textContent=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(stamp).replaceAll('-','.');
   if(item.test){
     const detail=document.createElement('small');
     detail.textContent=labels[item.kind]+' · '+(item.number?'Hub #'+item.number:new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(stamp));
     date.append(detail);
   }
   a.append(title,date);li.append(a);frag.append(li);
   a.addEventListener('click',()=>history.replaceState({y:scrollY},''));
 }
 $('items').replaceChildren(frag);
}
function send(type,value={}){
 player?.contentWindow?.postMessage({channel,command:{type,...value}},location.origin);
}
function fit(){
 if(!player||$('stage').classList.contains('article'))return;
 const w=$('stage').clientWidth,h=$('stage').clientHeight;
 const width=Math.min(w,Math.max(0,h-extra)*frameSize);
 player.style.width=width+'px';player.style.height=(width/frameSize+extra)+'px';
}
const time=(f,fps)=>{
 const t=Math.max(0,Math.floor(f/fps));
 return Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
};
function show(status){
 if(!Number.isFinite(status.frame)||!Number.isFinite(status.fps)||status.fps<=0)return;
 $('bar').hidden=!timed||status.end<=status.start;
 if(!state||state.playing!==status.playing){
   const b=$('toggle');b.replaceChildren(icon(status.playing?'pause':'play'));
   b.title=(status.playing?'일시정지':'재생')+' (Space)';b.setAttribute('aria-label',b.title);
 }
 state=status;
 const range=$('seek');range.min=status.start;range.max=status.end;
 range.value=status.frame;
 $('time').textContent=time(status.frame-status.start,status.fps)+' / '+time(status.end-status.start,status.fps);
 range.setAttribute('aria-valuetext',$('time').textContent);
 if(Number($('speed').value)!==status.rate)$('speed').value=String(status.rate);
}
function toggle(){
 if(!state)return;
 if(state.playing)send('pause');
 else { if(state.frame>=state.end)send('seek',{frame:state.start});send('play'); }
}
function seek(f){if(state)send('seek',{frame:Math.max(state.start,Math.min(state.end,f))});}
async function full(){
 try{
   if(document.fullscreenElement)await document.exitFullscreen();
   else if($('work').requestFullscreen)await $('work').requestFullscreen();
   else if(player.src)location.href=player.src.replace('play.html?','play.html?solo=1&');
   else notice('이 브라우저에서는 전체 화면을 사용할 수 없습니다.');
 }catch{notice('이 브라우저에서는 전체 화면을 사용할 수 없습니다.');}
}
function key(code){
 if(code==='Space')toggle();
 else if(code==='ArrowLeft'&&state)seek(state.frame-1);
 else if(code==='ArrowRight'&&state)seek(state.frame+1);
 else if(code==='KeyF')full();
 else if(code==='Escape'&&!document.fullscreenElement)location.href=$('back').href;
}
async function articleMarkup(row){
 let html=await readText(row.file);
 if(!row.illustrated)return html;
 const media=new Set(Array.from(html.matchAll(/src="\.\.\/(media\/[a-zA-Z0-9_.-]+)"/g),m=>m[1]));
 await Promise.all([...media].map(async path=>{
   const src=await imageUrl(path);
   html=html.replaceAll('src="../'+path+'"','src="'+src+'"');
 }));
 return html.replace("img-src 'self' data:;","img-src 'self' data: blob:;")
   .replace("media-src 'self';","media-src 'self' blob:;")
   .replace('href="../article.css"','href="./article.css"')
   .replaceAll('="../play.html?', '="./play.html?vault=3&amp;');
}
async function open(row){
 $('files').hidden=true;$('work').hidden=false;
 document.title=row.title+' · Crimate Public';
 $('title').textContent=row.title;$('title').title=row.title;
 $('back').href=address();
 const group=rows(),at=group.indexOf(row);
 for(const [id,other] of [['prev',group[at-1]],['next',at>=0&&group[at+1]]]){
   if(other){$(id).href=address(other.id);$(id).title=other.title;}
   else $(id).setAttribute('aria-disabled','true');
 }
 const article=row.kind==='post';
 player=document.createElement('iframe');player.title=row.title;
 if(article){
   $('stage').classList.add('article');
   if(!row.illustrated)player.setAttribute('sandbox','');
   player.srcdoc=await articleMarkup(row);
 }else{
   const params=new URLSearchParams({id:row.playback||row.id,v:row.version,sdk:location.origin,controls:'1',autoplay:'1'});
   player.src='play.html?vault=3&'+params;
   addEventListener('message',e=>{
     if(e.origin!==location.origin||e.source!==player.contentWindow)return;
     const data=e.data||{};
     if(data.channel===channel&&data.state)show(data.state);
     if(data.channel==='public/1'&&data.size>0){
       frameSize=data.size;
       extra=data.slides>1?46:0;
       if(typeof data.timed==='boolean')timed=data.timed;
       if(state)show(state);
       fit();
     }
     if(data.channel==='public/1'&&data.key)key(data.key);
     if(data.error||data.failure)notice('이 자료를 불러오지 못했습니다.');
   });
   new ResizeObserver(fit).observe($('stage'));
   document.addEventListener('visibilitychange',()=>{if(document.hidden)send('pause');});
 }
 $('stage').append(player);
 $('full').onclick=full;
 $('copy').onclick=async()=>{
   const url=new URL(location.pathname,location.origin);
   url.searchParams.set('tab',section(row));url.searchParams.set('id',row.id);
   try{await navigator.clipboard.writeText(url.href);notice('링크를 복사했습니다.');}
   catch{window.prompt('링크 복사',url.href);}
 };
 $('toggle').onclick=toggle;
 $('before').onclick=()=>state&&seek(state.frame-1);
 $('after').onclick=()=>state&&seek(state.frame+1);
 $('start').onclick=()=>state&&seek(state.start);
 $('end').onclick=()=>state&&seek(state.end);
 $('seek').oninput=e=>seek(+e.target.value);
 $('speed').onchange=e=>send('rate',{rate:Number(e.target.value)});
 addEventListener('keydown',e=>{
   if(e.ctrlKey||e.altKey||e.metaKey||e.target.closest('input,select,button,a'))return;
   if(['Space','ArrowLeft','ArrowRight','KeyF','Escape'].includes(e.code)){e.preventDefault();key(e.code);}
 });
}
const viewKey=()=> 'crimate.public.view.'+tab;
function view(mode){
 $('files').dataset.view=mode;
 for(const button of $('views').children)button.setAttribute('aria-pressed',String(button.dataset.mode===mode));
}
for(const button of $('views').children)button.onclick=()=>{
 const mode=button.dataset.mode;
 if(mode===$('files').dataset.view)return;
 view(mode);
 localStorage.setItem(viewKey(),mode);
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
   $('items').animate([{opacity:.65},{opacity:1}],{duration:145,easing:'ease-out'});
 }
};
$('logout').onclick=logout;
async function start(items){
 catalog=items;
 $('gate').hidden=true;
 const play=query.get('play');
 if(play&&/^[a-z0-9_-]{1,120}$/i.test(play)){
   location.replace('./play.html?solo=1&controls=1&id='+encodeURIComponent(play));return;
 }
 const tests=document.querySelector('[data-tab="tests"]');
 tests.hidden=!catalog.some(row=>row.test);
 if(tab==='tests'&&tests.hidden)tab='animation';
 for(const row of catalog)row.search=[row.title,row.id,row.number?'#'+row.number:'',row.description,labels[row.kind],...row.tags].join(' ').toLowerCase();
 const row=active&&catalog.find(it=>it.id===active);
 if(row)tab=section(row);
 const saved=localStorage.getItem(viewKey());
 view(['grid','list'].includes(saved)?saved:innerWidth<650?'list':'grid');
 document.querySelector('[data-tab="'+tab+'"]').setAttribute('aria-current','page');
 search.value=query.get('q')||'';$('order').value=query.get('sort')==='name'?'name':'new';
 if(row)await open(row);
 else{
   $('files').hidden=false;
   if(active)notice('공개 목록에 없는 자료입니다.');
   list();search.oninput=list;$('order').onchange=list;
   if(history.state?.y)requestAnimationFrame(()=>scrollTo(0,history.state.y));
 }
}
const rememberedId='gb-crimate-public:user';
$('user').value=localStorage.getItem(rememberedId)||'';
$('remember-id').checked=!!$('user').value;
$('remember-id').onchange=()=>{
 if(!$('remember-id').checked)localStorage.removeItem(rememberedId);
};
async function enter(submit){
 const button=$('login').querySelector('button');
 button.disabled=true;$('login-error').textContent='';
 try{
   const user=$('user').value.trim();
   const items=submit?await unlock(user,$('pin').value,$('keep-login').checked):await unlock();
   if(items){
     if(submit&&$('remember-id').checked)localStorage.setItem(rememberedId,user);
     $('login').reset();await start(items);
   }
   else if(submit){
     $('login-error').textContent='아이디와 PIN을 확인해 주세요.';
     $('pin').select();
   }
 }catch(error){
   if(error.message==='remember')$('login-error').textContent='이 브라우저에서는 로그인 유지를 끄고 다시 시도해 주세요.';
   else if(!$('work').hidden)notice('자료를 열지 못했습니다. 새로고침해 주세요.');
   else $('login-error').textContent='목록을 불러오지 못했습니다. 다시 시도해 주세요.';
 }finally{
   button.disabled=false;
   if($('work').hidden&&$('files').hidden)$('gate').hidden=false;
 }
}
$('login').onsubmit=e=>{e.preventDefault();enter(true);};
enter(false);
