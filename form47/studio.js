'use strict';
const $=q=>document.querySelector(q), $$=q=>Array.from(document.querySelectorAll(q));
const press=(el,on)=>el.setAttribute('aria-pressed',String(on));

const portrait=matchMedia('(max-width:680px) and (orientation:portrait)');
const frame=$('.frame'),title=$('h1');
function fitTitle(){
 const w=frame.clientWidth, mobile=portrait.matches;
 title.style.setProperty('--sx',Math.min(1.33,Math.min(document.documentElement.clientWidth*(mobile?.917:.854),w*.92)/title.offsetWidth));
 title.style.setProperty('--sy',mobile?'1.11':'.99');
}
fitTitle();document.fonts.ready.then(fitTitle);
new ResizeObserver(fitTitle).observe(frame);
const menu=$('#menu'),burger=$('.burger');
function navOpen(yes){burger.setAttribute('aria-expanded',yes);menu.classList.toggle('open',yes)}
burger.onclick=()=>navOpen(!menu.matches('.open'));
document.addEventListener('click',e=>{if(!burger.contains(e.target))navOpen(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.matches('.open')){navOpen(false);burger.focus()}});
const offers=$$('.offer');
function showOffer(id){
 offers.forEach((item,i)=>{
  const active=item.dataset.id===id;
  item.classList.toggle('active',active);
  item.querySelector('button').setAttribute('aria-expanded',active);
  item.querySelector('.offer-content').inert=!active;
  $$('.gallery .photo')[i].classList.toggle('show',active);
 });
}
offers.forEach(item=>item.querySelector('button').onclick=()=>{
 const id=item.dataset.id,top=$('.offer-list').getBoundingClientRect().top;
 showOffer(item.classList.contains('active')?'':id);
 if(!$('.offer.active'))$('.gallery .pic-'+id).classList.add('show');
 if(innerWidth<=760&&top<0) $('.offer-list').scrollIntoView({block:'start'});
});
$$('[data-go]').forEach(a=>a.onclick=()=>showOffer(a.dataset.go));
$$('[data-zoom]').forEach(b=>b.onclick=()=>{
 $('.comparison').dataset.mode=b.dataset.zoom;
 $$('[data-zoom]').forEach(t=>press(t,t===b));
});
const photoError=()=>{$('.unavailable').hidden=false;$('.zoom').hidden=true};
$$('.crop img').forEach(img=>{img.onerror=photoError;if(img.complete&&!img.naturalWidth)photoError()});
const zones={front:55000,sides:65000,roof:26000,rear:35000};
const packages={
 ppf:{label:'Оклейка плёнкой',price:55000,time:'2–3 дня'},
 ceramic:{label:'Полировка и керамика',price:29000,time:'1–2 дня',desc:'Замер толщины лака, пробная полировка, коррекция и керамическое покрытие кузова.'},
 interior:{label:'Химчистка салона',price:16000,time:'1–2 дня',desc:'Чистка сидений, пластика, дверных карт и ковров с полной сушкой салона.'}
};
const fmt=new Intl.NumberFormat('ru-RU'),rub=n=>fmt.format(n)+' ₽';
const adds=$$('[data-add]'), classes=$$('[data-class]'),parts=$$('[data-zone]');
let services=new Set(['ppf']);
let car=1,pkg='ppf',selected=new Set(['front']),summaryText='',estimateURL='';
const viewer=$('#viewer'),studio=$('#studio'),estimate=$('#estimate');
let modelLoaded=false,viewerAPI,modelModule;
function getModelModule(){return modelModule||(modelModule=import('./model.js?v=10.2').catch(err=>{modelModule=null;throw err}));}
function warm3D(){getModelModule().then(m=>m.warmup()).catch(()=>{});}
function start3D(){
 if(modelLoaded)return;
 modelLoaded=true;
 getModelModule().then(({init})=>{viewerAPI=init({flip,onReady:refreshViewer});refreshViewer()}).catch(err=>{
  modelLoaded=false;$('#model-message').textContent='3D недоступно. Расчёт работает без модели.';
  $('#model-retry').hidden=false;$('#model-retry').onclick=start3D;
  console.warn(err);
 });
}
function refreshViewer(){
 const inspect=studio.open;
 $('#turnnote').textContent=inspect?'Потяните в сторону, чтобы повернуть автомобиль':pkg==='ppf'?'Поверните автомобиль и выберите детали кузова':'Потяните, чтобы рассмотреть покрытие';
 viewerAPI?.mode(inspect?'studio':pkg,[...selected]);
}
function flip(id){
 if(studio.open||pkg!=='ppf'||!(id in zones))return;
 selected.has(id)?selected.delete(id):selected.add(id);update();
}
function choosePackage(id){
 services.add(id);pkg=services.has('ppf')?'ppf':services.has('ceramic')?'ceramic':'interior';if(id==='ppf'&&!selected.size) selected.add('front');
 update();
 if(id!=='interior')start3D();
}
function setZones(all){
 selected=new Set(all?Object.keys(zones):['front']);update()
}
function restore(){
 const args=new URLSearchParams(location.search);
 car=Number(classes.find(x=>x.dataset.class===args.get('class'))?.dataset.class||1);
 pkg=Object.hasOwn(packages,args.get('service'))?args.get('service'):'ppf';
 services=new Set(args.has('services')?args.get('services').split(',').filter(id=>Object.hasOwn(packages,id)):[pkg]);
 pkg=services.has('ppf')?'ppf':services.has('ceramic')?'ceramic':'interior';
 selected=new Set((args.get('areas')||'front').split(',').filter(id=>Object.hasOwn(zones,id)));
 if(!selected.size)selected.add('front');
 adds.forEach((a,i)=>a.checked=(args.get('plus')||'').split(',').includes(String(i)));
 if(adds.some(a=>a.checked))$('.extras').open=true;
}
function update(){
 const ppf=pkg==='ppf',full=ppf&&selected.size===4,front=ppf&&selected.size===1&&selected.has('front'),valid=services.size>0&&(!ppf||selected.size>0);
 const set=packages[pkg];
 let price=set.price, time=set.time;
 if(ppf){
  price=full?175000:[...selected].reduce((n,k)=>n+zones[k],0);
  time=full?'5–7 дней':front?'2–3 дня':selected.size>1?'3–5 дней':'1–2 дня';
 }
 const other=[...services].filter(id=>id!=='ppf');
 if(!ppf)price=0;
 price+=other.reduce((n,id)=>n+packages[id].price,0);
 const durations=ppf?(full?[5,7]:front?[2,3]:selected.size>1?[3,5]:[1,2]):[0,0];
 time='Ориентир: '+(durations[0]+other.length)+'–'+(durations[1]+other.length*2)+' дн.';
 const extra=adds.filter(b=>b.checked);
 const cost=Math.round(price*car)+extra.reduce((n,b)=>n+Number(b.value),0);
 const total=valid?'от '+rub(cost):services.size?'Выберите зону':'Выберите услуги';
 $('.live-total').textContent=total;$('#total').textContent=total;$('#time').textContent=valid?time:'';
 $('#saving').hidden=!full&&other.length===0;
 $('#saving').textContent=[full?'Полная оклейка дешевле на '+rub(6000*car):'',...other.map(id=>packages[id].label+' · '+rub(packages[id].price*car))].filter(Boolean).join(' / ');
 $('#save').disabled=!valid;
 classes.forEach(b=>press(b,Number(b.dataset.class)===car));
 $$('[data-pkg]').forEach(b=>press(b,services.has(b.dataset.pkg)));
 $('#zones').hidden=!ppf;
 $('.package-info').hidden=ppf||!services.size;
 $('.package-info h3').textContent=other.map(id=>packages[id].label).join(' + ');
 $('.package-info p').textContent=other.map(id=>packages[id].desc).join(' ');
 $('#dock').hidden=pkg==='interior';
 $('#interior-preview').hidden=pkg!=='interior';
 $('.expand').hidden=pkg==='interior';
 press($('[data-set="front"]'),front);press($('[data-set="all"]'),full);
 parts.forEach(b=>{press(b,selected.has(b.dataset.zone));b.querySelector('b').textContent=rub(zones[b.dataset.zone]*car)});
 let carName=$('[data-class][aria-pressed=true]').textContent;
 let rows=['FORM 47  /  '+carName,ppf?(full?'Полная оклейка кузова':set.label):'Выбранные услуги',''];
 if(ppf){
  parts.filter(b=>selected.has(b.dataset.zone)).forEach(b=>rows.push(b.querySelector('span').firstChild.textContent+'  ·  '+b.querySelector('b').textContent));
  if(full)rows.push('Скидка за комплекс  ·  −'+rub(6000*car))
 }
 other.forEach(id=>rows.push(packages[id].label+'  ·  '+rub(packages[id].price*car)));
 extra.forEach(b=>rows.push(b.dataset.add+'  ·  '+rub(Number(b.value))));
 summaryText=[...rows,'','Итого '+total,'Срок работ  ·  '+time,'','Демонстрационный расчёт. Точную цену уточняют после осмотра.'].join('\n');
 const url=new URL(location.href);
 url.search='';url.searchParams.set('v','10.2');url.searchParams.set('class',String(car));url.searchParams.set('service',pkg);url.searchParams.set('services',[...services].join(','));
 if(ppf)url.searchParams.set('areas',[...selected].join(','));
 if(extra.length)url.searchParams.set('plus',extra.map(n=>adds.indexOf(n)).join(','));
 url.hash='calc';estimateURL=url.href;
 refreshViewer();
}
classes.forEach(b=>b.onclick=()=>{car=Number(b.dataset.class);update()});
$$('[data-pkg]').forEach(b=>b.onclick=()=>{const id=b.dataset.pkg;if(services.has(id)){services.delete(id);pkg=services.has('ppf')?'ppf':services.has('ceramic')?'ceramic':'interior';update()}else choosePackage(id)});
$$('[data-set]').forEach(b=>b.onclick=()=>setZones(b.dataset.set==='all'));
parts.forEach(b=>b.onclick=()=>flip(b.dataset.zone));
adds.forEach(b=>b.onchange=update);
$$('[data-buy]').forEach(a=>a.onclick=()=>choosePackage(a.dataset.buy));
$('#save').onclick=()=>{$('#notice').textContent='';$('#summary').textContent=summaryText;estimate.showModal()};
async function copyText(value,notice){
 try{await navigator.clipboard.writeText(value);$('#notice').textContent=notice}
 catch{const area=document.createElement('textarea');area.value=value;area.readOnly=true;area.style.width='100%';$('#notice').replaceChildren('Выделено для копирования',area);area.select()}
}
$('#copy').onclick=()=>copyText(summaryText,'Расчёт скопирован');
$('#link').onclick=()=>copyText(estimateURL,'Ссылка на ваш расчёт скопирована');
$('#download').onclick=()=>{
 const a=document.createElement('a');a.download='FORM47.txt';
 a.href=URL.createObjectURL(new Blob(['\uFEFF',summaryText,'\n\n',estimateURL],{type:'text/plain;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
};
$$('dialog .close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
estimate.addEventListener('click',e=>{if(e.target===estimate)estimate.close()});
$$('[data-studio]').forEach(b=>b.onclick=()=>{
 $('#screen').append(viewer);studio.showModal();start3D();refreshViewer();
});
studio.addEventListener('close',()=>{$('#dock').append(viewer);refreshViewer()});
$('#configure').onclick=()=>{
 const ceramic=$('[data-finish="ceramic"]').getAttribute('aria-pressed')==='true';
 studio.close();choosePackage(ceramic?'ceramic':'ppf');location.hash='calc';$('#calc').scrollIntoView();
};
restore();update();
const sceneObserver=new IntersectionObserver(entries=>{
 if(entries.some(e=>e.isIntersecting)&&pkg!=='interior'){start3D();sceneObserver.disconnect()}
},{rootMargin:'900px'});
sceneObserver.observe($('#calc'));
// Warm the 3D dependencies after the hero completes on sufficiently fast connections.
// Data-saving/mobile visitors still get the normal on-demand loading path.
const connection=navigator.connection;
const canWarm=()=>!connection?.saveData&&!['slow-2g','2g','3g'].includes(connection?.effectiveType)&&matchMedia('(pointer:fine)').matches;
function scheduleWarm(){if(!canWarm()||modelLoaded)return;const run=()=>{if(!document.hidden&&!modelLoaded&&canWarm())warm3D()};if(window.requestIdleCallback)requestIdleCallback(run,{timeout:2500});else setTimeout(run,1200);}
if(document.readyState==='complete')scheduleWarm();else window.addEventListener('load',scheduleWarm,{once:true});
$('[data-studio]').forEach(b=>{b.addEventListener('pointerenter',()=>{if(canWarm()&&!modelLoaded)warm3D()},{once:true});b.addEventListener('focus',()=>{if(canWarm()&&!modelLoaded)warm3D()},{once:true})});
