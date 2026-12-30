import {unlock,readText,imageUrl,logout} from './vault.js?v=5';
const $=id=>document.getElementById(id);
const icons={
 panel:'M3 4h18v16H3z M10 4v16 M6 8h1 M6 12h1 M6 16h1',
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 tiles:'M3 3h4v4H3z M10 3h4v4h-4z M17 3h4v4h-4z M3 10h4v4H3z M10 10h4v4h-4z M17 10h4v4h-4z M3 17h4v4H3z M10 17h4v4h-4z M17 17h4v4h-4z',
 rows:'M2 5h7 M2 10h7 M2 15h7 M2 20h7 M15 5h7 M15 10h7 M15 15h7 M15 20h7',
 list:'M3 5h2 M3 12h2 M3 19h2 M9 5h12 M9 12h12 M9 19h12',
 history:'M3 3v6h6 M3 9a9 9 0 1 1 .5 7 M12 7v5l3.5 2',
 page:'M5 3h9l5 5v13H5z M14 3v6h5 M9 13h6 M9 17h5',
 film:'M3 4h18v16H3z M7 4v16 M17 4v16 M3 9h4 M17 9h4 M3 15h4 M17 15h4',
 screen:'M3 4h18v13H3z M12 17v4 M8 21h8',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M15 15l6 6',
 close:'M5 5l14 14 M19 5 5 19',shrink:'M9 3v6H3 M15 3v6h6 M3 15h6v6 M21 15h-6v6',
 left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',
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
const viewer=$('viewer'),work=$('work');
let visit;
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
const shell='play.html?vault=5&'+new URLSearchParams({sdk:location.origin,controls:'1',autoplay:'1'});
const limited=navigator.connection?.saveData||navigator.connection?.effectiveType?.includes('2g');
const sources=new Map();
let warming,hover;
// Cache a few recent documents in this page only. The large decks contain embedded
// images, so retaining just the serialized source also avoids a second object graph.
function sourceFor(row){
 let entry=sources.get(row.file);
 if(entry){
   sources.delete(row.file);sources.set(row.file,entry);
   return entry;
 }
 const controller=new AbortController();
 entry={controller,size:0};
 sources.set(row.file,entry);
 entry.text=readText(row.file,controller.signal).then(source=>{
   entry.size=source.length;
   let total=0;
   for(const [file,recent] of [...sources].reverse()){
     total+=recent.size;
     if(total>16*1024*1024)sources.delete(file);
   }
   return source;
 });
 entry.text.catch(()=>{if(sources.get(row.file)===entry)sources.delete(row.file);});
 while(sources.size>3)sources.delete(sources.keys().next().value);
 return entry;
}
function cancel(entry,row){
 if(entry&&!entry.size){
   entry.controller.abort();
   if(sources.get(row.file)===entry)sources.delete(row.file);
 }
}
function warmShell(){
 if(limited||document.querySelector('#warm-player'))return;
 const bundle=document.createElement('link');
 bundle.id='warm-player';bundle.rel='modulepreload';bundle.crossOrigin='anonymous';
 bundle.integrity='sha256-5vIZvxFmUhQaqnHol2vOyoJ1BXBghk6A5m2UvtCPnek=';
 bundle.href='https://gyubeomim.github.io/gb-ai-note/assets/crimate/player-O2MSP2JI.js';
 document.head.append(bundle);
 for(const url of [shell,'play.js?v=browser5'])fetch(url,{priority:'low'}).catch(()=>{});
}
function connect(link,row){
 link.href=address(row.id);
 link.addEventListener('click',event=>select(event,row));
 if(limited)return;
 const prime=()=>{
   if(viewer.open&&currentId===row.id)return;
   if(row.kind!=='post')warmShell();
   if(warming&&warming.row!==row)cancel(warming.entry,warming.row);
   warming={row,entry:sourceFor(row)};
 };
 link.onpointerenter=event=>{
   if(event.pointerType==='mouse'){
     clearTimeout(hover);hover=setTimeout(prime,160);
   }
 };
 link.onpointerleave=()=>clearTimeout(hover);
 link.onpointerdown=()=>{clearTimeout(hover);prime();};
}
function preview(row,signal){
 if(!row.cover)return;
 const still=new Image();
 still.className='opening';still.alt='';still.setAttribute('aria-hidden','true');
 const cached=document.querySelector('#items a[data-id="'+row.id+'"] img');
 if(cached?.naturalWidth){
   still.src=cached.src;
   frameSize=cached.naturalWidth/cached.naturalHeight;
 }else{
   if(!pictures.has(row.cover))pictures.set(row.cover,imageUrl(row.cover));
   pictures.get(row.cover).then(src=>{if(!signal.aborted)still.src=src;}).catch(()=>still.remove());
 }
 $('stage').append(still);
 $('stage').setAttribute('aria-busy','true');
}
function reveal(){
 $('stage').querySelector('.opening')?.remove();
 $('stage').removeAttribute('aria-busy');
}
const small=matchMedia('(max-width:900px)');
let currentId,sideGroup;
function markCurrent(){
 const active=$('neighbors').querySelector('[aria-current]');
 if(!active||$('siblings').hidden)return;
 const box=active.getBoundingClientRect(),area=$('neighbors').getBoundingClientRect();
 if(box.top<area.top||box.bottom>area.bottom)$('neighbors').scrollTop+=box.top-area.top-(area.height-box.height)/2;
}
function side(visible){
 $('siblings').hidden=!visible;
 $('browse').setAttribute('aria-expanded',String(visible));
 if(visible)markCurrent();
 fit();
}
const defaultSide=()=>!small.matches&&localStorage.getItem('crimate.public.sidebar')!=='off';
$('browse').onclick=()=>{
 const show=$('siblings').hidden;
 if(!small.matches)localStorage.setItem('crimate.public.sidebar',show?'on':'off');
 side(show);
};
small.onchange=()=>{if(viewer.open)side(defaultSide());};
function markMotion(label,row){
 if(row.kind!=='animation'||!row.animated)return;
 const mark=document.createElement('i');
 mark.className='motion-badge';
 mark.title='애니메이션';
 mark.setAttribute('role','img');
 mark.setAttribute('aria-label',mark.title);
 label.prepend(mark);
}
function showGroup(group,row){
 const list=$('neighbors');
 if(!sideGroup){
   sideGroup=group;
   const links=document.createDocumentFragment();
   for(const item of group){
     const link=document.createElement('a');
     link.title=item.title;link.dataset.id=item.id;
     connect(link,item);
     if(item.cover){
       const img=new Image(62,40);img.alt='';img.decoding='async';img.dataset.file=item.cover;
       thumbnails.observe(img);link.append(img);
     }
     const label=document.createElement('span');
     label.textContent=item.title;markMotion(label,item);link.append(label);links.append(link);
   }
   list.replaceChildren(links);
   $('section').textContent=labels[tab];
   side(defaultSide());
 }
 const index=group.indexOf(row);
 $('position').textContent=index<0?String(group.length):(index+1)+' / '+group.length;
 list.querySelector('[aria-current]')?.removeAttribute('aria-current');
 if(index>=0)list.children[index].setAttribute('aria-current','true');
 if(small.matches)side(false);
 markCurrent();
}
function clearGroup(){
 clearTimeout(hover);
 if(warming){cancel(warming.entry,warming.row);warming=null;}
 for(const img of $('neighbors').querySelectorAll('img'))thumbnails.unobserve(img);
 $('neighbors').replaceChildren();
 sideGroup=null;currentId=null;
}
function dismissDrawer(){
 if(!small.matches||$('siblings').hidden)return false;
 side(false);work.focus({preventScroll:true});return true;
}
work.addEventListener('click',event=>{
 if(!event.target.closest('#browse,#siblings')&&dismissDrawer())event.stopPropagation();
},true);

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
   a.dataset.id=item.id;a.title=(item.number?'Hub #'+item.number+' · ':'')+(item.description||item.title);
   if(item.cover){
     const img=new Image(58,40);img.alt='';img.loading='lazy';img.decoding='async';img.dataset.file=item.cover;thumbnails.observe(img);
     a.append(img);
   }else a.append(icon(item.kind==='post'?'page':item.kind==='slides'?'screen':'film'));
   title.textContent=item.title;title.title=item.title;markMotion(title,item);
   const stamp=new Date(item.date);
   date.dateTime=item.date;
   date.textContent=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(stamp).replaceAll('-','.');
   if(item.test){
     const detail=document.createElement('small');
     detail.textContent=labels[item.kind]+' · '+(item.number?'Hub #'+item.number:new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(stamp));
     date.append(detail);
   }
   a.append(title,date);li.append(a);frag.append(li);
   connect(a,item);
 }
 $('items').replaceChildren(frag);
}
function send(type,value={}){
 player?.contentWindow?.postMessage({channel,command:{type,...value}},location.origin);
}
function fit(){
 if(!player||$('stage').classList.contains('article'))return;
 const w=$('stage').clientWidth,h=$('stage').clientHeight;
 if(!viewer.classList.contains('expanded')&&w){
   const fitHeight=Math.ceil(w/frameSize+extra+work.clientHeight-h);
   viewer.style.setProperty('--fit-height',fitHeight+'px');
 }
 const width=Math.min(w,Math.max(0,h-extra)*frameSize);
 player.style.width=width+'px';player.style.height=(width/frameSize+extra)+'px';
 const still=$('stage').querySelector('.opening');
 if(still){still.style.width=player.style.width;still.style.height=player.style.height;}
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
function expand(enabled){
 if(enabled&&small.matches)side(false);
 viewer.classList.toggle('expanded',enabled);
 if(viewer.open){
   work.focus({preventScroll:true});
   fit();
 }
}
document.addEventListener('fullscreenchange',()=>expand(document.fullscreenElement===work));
async function full(){
 if(!viewer.open)return;
 if(document.fullscreenElement){await document.exitFullscreen();return;}
 if(viewer.classList.contains('expanded')){expand(false);return;}
 // Some mobile browsers only support fullscreen for video.
 try{await work.requestFullscreen();}
 catch{expand(true);}
}
function dispose(){
 visit?.abort();reveal();
 $('stage').replaceChildren();
 $('stage').classList.remove('article');
 $('bar').hidden=true;
 viewer.style.removeProperty('--fit-height');
 player=null;state=null;timed=false;extra=0;frameSize=16/9;
 $('notice').hidden=true;
}
function dismiss(){
 if(!viewer.open)return;
 if(document.fullscreenElement===work)document.exitFullscreen().catch(()=>{});
 dispose();
 viewer.classList.remove('expanded');
 clearGroup();viewer.close();
 work.hidden=true;
 document.body.append($('notice'));
 document.title='Crimate Public';
}
function closeViewer(){
 if(dismissDrawer())return;
 if(viewer.classList.contains('expanded')){full();return;}
 if(history.state?.preview)history.back();
 else{history.replaceState(null,'',address());dismiss();}
}
function select(event,row){
 if(event.ctrlKey||event.shiftKey||event.metaKey||event.altKey||event.button!==0)return;
 event.preventDefault();
 if(!row)return;
 if(viewer.open&&currentId===row.id){dismissDrawer();return;}
 if(viewer.open)history.replaceState(history.state,'',address(row.id));
 else history.pushState({preview:true},'',address(row.id));
 open(row);
}
viewer.addEventListener('cancel',event=>{event.preventDefault();closeViewer();});
viewer.onclick=event=>{if(event.target===viewer)closeViewer();};
$('back').onclick=closeViewer;
$('full').onclick=$('shrink').onclick=full;
new ResizeObserver(fit).observe($('stage'));
addEventListener('popstate',()=>{
 const id=new URL(location.href).searchParams.get('id');
 const row=id&&catalog.find(item=>item.id===id);
 if(row)open(row);else dismiss();
});
function key(code){
 if(code==='Space')toggle();
 else if(code==='ArrowLeft'&&state)seek(state.frame-1);
 else if(code==='ArrowRight'&&state)seek(state.frame+1);
 else if(code==='KeyF')full();
 else if(code==='Escape'&&!document.fullscreenElement)closeViewer();
}
async function articleMarkup(row,source,signal,frame){
 let html=await source;
 if(signal.aborted)return '';
 if(!row.illustrated)return html;
 const allowed=new Set(Array.from(html.matchAll(/(?:amp;|\?)id=(inline-[a-f0-9]+)/g),m=>m[1]));
 frame.readInline=id=>{
   if(signal.aborted||!allowed.has(id))throw Error('Missing figure');
   return readText('data/'+id+'.json',signal);
 };
 html=html.replace(/src="\.\.\/(media\/[a-zA-Z0-9_.-]+)"/g,'data-media="$1"');
 return html.replace("img-src 'self' data:;","img-src 'self' data: blob:;")
   .replace("media-src 'self';","media-src 'self' blob:;")
   .replace('href="../article.css"','href="./article.css"')
   .replaceAll('="../play.html?', '="./play.html?vault=5&amp;');
}
function articleImages(doc,signal){
 const images=new IntersectionObserver(entries=>{
   for(const {target,isIntersecting} of entries){
     if(!isIntersecting)continue;
     images.unobserve(target);
     imageUrl(target.dataset.media,signal).then(src=>{
       if(signal.aborted){URL.revokeObjectURL(src);return;}
       signal.addEventListener('abort',()=>URL.revokeObjectURL(src),{once:true});
       target.src=src;
     }).catch(()=>{if(!signal.aborted)notice('이미지를 열지 못했습니다.');});
   }
 },{rootMargin:'480px'});
 signal.addEventListener('abort',()=>images.disconnect(),{once:true});
 for(const item of doc.querySelectorAll('img[data-media],video[data-media]'))images.observe(item);
}
async function open(row){
 clearTimeout(hover);
 if(warming&&warming.row!==row)cancel(warming.entry,warming.row);
 warming=null;
 dispose();
 currentId=row.id;
 visit=new AbortController();
 const {signal}=visit;
 const entry=sourceFor(row);
 signal.addEventListener('abort',()=>cancel(entry,row),{once:true});
 work.hidden=false;
 work.append($('notice'));
 document.title=row.title+' · Crimate Public';
 $('title').textContent=row.title;$('title').title=row.title;
 if(!viewer.open)viewer.showModal();
 work.focus({preventScroll:true});
 const group=sideGroup||rows(),at=group.indexOf(row);
 for(const [id,other] of [['prev',group[at-1]],['next',at>=0&&group[at+1]]]){
   const link=$(id);
   link.onclick=event=>select(event,other);
   if(other){
     link.href=address(other.id);link.title=other.title;link.removeAttribute('aria-disabled');
   }else{
     link.removeAttribute('href');link.removeAttribute('title');link.setAttribute('aria-disabled','true');
   }
 }
 const article=row.kind==='post';
 player=document.createElement('iframe');player.title=row.title;
 $('stage').classList.toggle('article',article);
 showGroup(group,row);
 if(article){
   if(!row.illustrated)player.setAttribute('sandbox','');
   try{
     const html=await articleMarkup(row,entry.text,signal,player);
     if(signal.aborted)return;
     player.srcdoc=html;
     player.onload=()=>{
       const doc=player?.contentDocument;
       if(!doc||signal.aborted)return;
       articleImages(doc,signal);
       doc.addEventListener('keydown',event=>{
         if(['KeyF','Escape'].includes(event.code)&&!event.ctrlKey&&!event.metaKey&&!event.altKey){
           event.preventDefault();key(event.code);
         }
       },{signal});
     };
   }catch{if(!signal.aborted)notice('글을 열지 못했습니다.');return;}
 }else{
   const id=row.playback||row.id;
   player.readLesson=requested=>{
     if(requested!==id||signal.aborted)throw Error('Missing lesson');
     return entry.text;
   };
   player.src=shell+'#id='+encodeURIComponent(id);
   preview(row,signal);
   const fallback=setTimeout(reveal,12000);
   signal.addEventListener('abort',()=>clearTimeout(fallback),{once:true});
   addEventListener('message',e=>{
     if(e.origin!==location.origin||e.source!==player.contentWindow)return;
     const data=e.data||{};
     if(data.channel===channel&&data.state)show(data.state);
     if(data.channel==='public/1'&&data.size>0){
       frameSize=data.size;
       extra=data.pages?46:0;
       if(typeof data.timed==='boolean')timed=data.timed;
       if(state)show(state);
       fit();
     }
     if(data.channel==='public/1'&&data.key)key(data.key);
     if(data.ready||data.error||data.failure){clearTimeout(fallback);reveal();}
     if(data.error||data.failure)notice('이 자료를 불러오지 못했습니다.');
   },{signal});
   document.addEventListener('visibilitychange',()=>{if(document.hidden)send('pause');},{signal});
 }
 $('stage').append(player);
 fit();
}
$('copy').onclick=async()=>{
 const url=new URL(location.pathname,location.origin);
 url.searchParams.set('tab',tab);url.searchParams.set('id',new URL(location.href).searchParams.get('id'));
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
  if(e.code==='Escape'&&viewer.open&&dismissDrawer()){e.preventDefault();return;}
  if(!viewer.open||e.ctrlKey||e.altKey||e.metaKey||e.target.closest('input,select,button,a'))return;
  if(['Space','ArrowLeft','ArrowRight','KeyF'].includes(e.code)){e.preventDefault();key(e.code);}
});
const modes=[...document.querySelectorAll('#views button')];
const viewKey=()=> 'crimate.public.view.'+tab;
function view(mode){
 $('files').dataset.view=mode;
 for(const button of modes)button.setAttribute('aria-pressed',String(button.dataset.mode===mode));
}
for(const button of modes)button.onclick=()=>{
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
 const active=query.get('id');
 const row=active&&catalog.find(it=>it.id===active);
 if(row)tab=section(row);
 let saved=localStorage.getItem(viewKey());
 if(saved==='two'){
   saved='multi-grid';
   localStorage.setItem(viewKey(),saved);
 }
 const initial=innerWidth<650?'list':tab==='post'?'multi-grid':'grid';
 view(modes.some(button=>button.dataset.mode===saved)?saved:initial);
 document.querySelector('[data-tab="'+tab+'"]').setAttribute('aria-current','page');
 search.value=query.get('q')||'';$('order').value=query.get('sort')==='name'?'name':'new';
 $('files').hidden=false;
 if(tab!=='post')warmShell();
 list();search.oninput=list;$('order').onchange=list;
 if(row){
   history.replaceState(history.state,'',address(row.id));
   await open(row);
 }else if(active)notice('공개 목록에 없는 자료입니다.');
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
