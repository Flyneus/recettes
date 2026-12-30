/* Caméra (test) : écrans du mode. Tout reste sur l'appareil ; rien n'est lu ni écrit dans les jeux et statistiques. */
(function(){
'use strict';
const C=window.PinouCore,KEY='pinou-cam-1',GOAL=30;
let app=null,root=null,video=null,stream=null,timer=null,lock=null,step='';
let grav=null,sensors=false,sess,cal=null,play=null,pos=null,openId=0;
const cv=()=>document.createElement('canvas'),full=cv(),mid=cv(),low=cv();
const $=id=>root.querySelector('#'+id);
const load=()=>{let s={};try{s=JSON.parse(localStorage.getItem(KEY))||{}}catch{}return{records:[],volley:[],angle:null,keep:false,...s}};
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(sess))}catch{}};
const lab=z=>!z?'À placer':!z.m?'Raté':z.n===25?(z.m===2?'Bull':'25'):['','','D','T'][z.m]+z.n;
const val=z=>z?z.m*z.n:0;
const esc=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');

const CSS=`
#cam{position:fixed;inset:0;z-index:50;background:var(--bg);color:var(--ink);display:flex;flex-direction:column;gap:8px;overflow:hidden;
 padding:max(8px,env(safe-area-inset-top,0px)) max(10px,env(safe-area-inset-right,0px)) max(8px,env(safe-area-inset-bottom,0px)) max(10px,env(safe-area-inset-left,0px))}
#cam *{box-sizing:border-box}#cam button{min-height:44px;padding:0 14px;background:var(--deep);color:var(--ink);box-shadow:0 3px 0 #03323a}
#cam button.go{background:var(--carrot);color:var(--dark);width:100%;min-height:52px;font-size:21px;box-shadow:0 4px 0 #a85a06}
#cam button:disabled{opacity:.45}
#chead{display:flex;align-items:center;gap:10px}#chead h2{flex:1;font-size:21px}
#cbody{flex:1;min-height:0;display:flex;flex-direction:column;gap:8px}
#cstage{flex:1;min-height:0;position:relative;background:#02282e;border-radius:18px;overflow:hidden;box-shadow:inset 0 0 0 3px #43230f}
#cview{width:100%;height:100%;object-fit:contain;display:block;touch-action:none}
#cpanel{flex:none;max-height:52%;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding-bottom:4px}
@media(orientation:landscape){#cbody{flex-direction:row}#cstage{flex:1.5}#cpanel{flex:1;max-height:none}}
.ctip{background:var(--cream);color:var(--dark);border-radius:16px;padding:10px 14px;font-weight:800;font-size:18px;text-align:center}
.ctip.bad{background:#b3202f;color:var(--cream)}
.chk{display:flex;align-items:center;gap:10px;font-weight:700;font-size:15px}
.chk i{width:14px;height:14px;border-radius:50%;flex:none;background:#8aa}.chk i.vert{background:#46d36b}.chk i.orange{background:#ffae1c}.chk i.rouge{background:#ef4056}
.crow{display:flex;gap:8px}.crow>*{flex:1}
.dart{background:var(--deep);border-radius:14px;padding:6px 8px;display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.dart.sel{box-shadow:inset 0 0 0 3px var(--carrot)}.dart b{font:400 24px/1 "Lilita One",Figtree,sans-serif;min-width:3.2em}
.dart small{flex:1;color:var(--soft)}.dart button{min-height:40px!important}
#cboard{width:100%;max-width:330px;margin:auto;display:block;touch-action:none;flex:none}
#ctext{width:100%;min-height:200px;border:0;border-radius:14px;background:var(--deep);color:var(--ink);padding:12px;font:14px/1.4 ui-monospace,monospace}
.cnote{font-size:13px;color:var(--soft);margin:0;text-align:center}`;

/* ---------- ouverture, caméra, fermeture ---------- */
async function open(opts){
  if(root)return;app=opts;sess=load();cal=play=pos=null;openId++;
  const st=document.createElement('style');st.id='camcss';st.textContent=CSS;document.head.appendChild(st);
  root=document.createElement('div');root.id='cam';
  root.innerHTML=`<div id="chead"><button id="cx" aria-label="Fermer le mode caméra">✕</button><h2 id="ctitle">Caméra (test)</h2><button id="crep">Bilan</button></div>
  <div id="cbody"><div id="cstage"><canvas id="cview" aria-label="Image de la caméra"></canvas></div><div id="cpanel"></div></div>`;
  document.body.appendChild(root);document.body.style.overflow='hidden';
  $('cx').onclick=close;$('crep').onclick=report;
  const v=$('cview');v.onpointerdown=down;v.onpointermove=move;v.onpointerup=up;v.onpointercancel=()=>{if(cal)cal.drag=null;drawCalib()};
  document.addEventListener('visibilitychange',onShow);
  await startCamera();
}
async function startCamera(){
  const id=openId;step='start';panel('<div class="ctip">Ouverture de la caméra...</div>');
  try{
    if(!navigator.mediaDevices?.getUserMedia)throw{name:'NoApi'};
    const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1440}}});
    if(id!==openId||!root){s.getTracks().forEach(t=>t.stop());return}
    stream=s;video=document.createElement('video');video.playsInline=true;video.muted=true;video.srcObject=s;await video.play();
    if(id!==openId||!root)return;
    awake();clearInterval(timer);timer=setInterval(tick,200);placing();
  }catch(e){if(id!==openId||!root)return;denied(e)}
}
function denied(e){
  const why=e.name==='NotAllowedError'||e.name==='SecurityError'?'L\'accès à la caméra est refusé.':e.name==='NotFoundError'?'Aucune caméra trouvée.':e.name==='NotReadableError'?'La caméra est utilisée par une autre application.':'La caméra n\'est pas disponible ici.';
  step='denied';
  panel(`<div class="ctip bad">${why}</div><div class="dart"><div>Pour l'autoriser sur iPhone :<br>1. Ferme complètement Pinou puis rouvre-le, et touche « Autoriser ».<br>2. Sinon : Réglages, Apps, Safari, Appareil photo, puis « Demander » ou « Autoriser ».<br>3. Vérifie aussi Réglages, Temps d'écran, Restrictions.</div></div><button class="go" id="retry">Réessayer</button>`);
  $('retry').onclick=startCamera;
}
function close(){
  openId++;clearInterval(timer);timer=null;stream?.getTracks().forEach(t=>t.stop());stream=video=null;
  removeEventListener('devicemotion',onMotion);document.removeEventListener('visibilitychange',onShow);sensors=false;grav=null;
  lock?.release().catch(()=>{});lock=null;root?.remove();root=null;document.getElementById('camcss')?.remove();document.body.style.overflow='';
}
const awake=async()=>{try{if(!lock||lock.released)lock=await navigator.wakeLock.request('screen')}catch{}};
function onShow(){if(document.hidden||!root)return;awake();
  if(stream&&stream.getVideoTracks()[0]?.readyState==='ended'){clearInterval(timer);stream=null;cal=null;startCamera()}else video?.play().catch(()=>{})}

/* ---------- images ---------- */
function grab(canvas,long){
  const vw=video.videoWidth,vh=video.videoHeight,k=Math.min(1,long/Math.max(vw,vh)),w=Math.round(vw*k),h=Math.round(vh*k);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const g=canvas.getContext('2d',{willReadFrequently:true});g.drawImage(video,0,0,w,h);return g.getImageData(0,0,w,h)}
const img=d=>({w:d.width,h:d.height,data:d.data});
const shot=()=>img(grab(full,1920));
function show(source,draw){const v=$('cview'),sw=source.videoWidth||source.width,sh=source.videoHeight||source.height;if(v.width!==sw||v.height!==sh){v.width=sw;v.height=sh}
  const g=v.getContext('2d');g.drawImage(source,0,0,v.width,v.height);draw?.(g,v.width/Math.max(1,v.clientWidth))}
function panel(html){$('cpanel').innerHTML=html}
function title(t){$('ctitle').textContent=t}

/* ---------- capteurs ---------- */
function onMotion(e){const a=e.accelerationIncludingGravity;if(!a||a.x==null)return;
  grav=grav?[grav[0]*.8+a.x*.2,grav[1]*.8+a.y*.2,grav[2]*.8+a.z*.2]:[a.x,a.y,a.z]}
async function askSensors(){
  try{if(typeof DeviceMotionEvent==='undefined')throw 0;
    if(DeviceMotionEvent.requestPermission&&await DeviceMotionEvent.requestPermission()!=='granted')throw 0;
    addEventListener('devicemotion',onMotion);sensors=true}catch{sensors=false}
  const b=$('csens');if(b){b.disabled=true;b.textContent=sensors?'Capteurs activés':'Capteurs refusés : contrôle par l\'image seulement'}
}
/* écart au niveau (roulis) et à la verticale, quelle que soit l'orientation du téléphone */
function level(){if(!grav)return null;const[x,y,z]=grav,g=Math.hypot(x,y,z)||1;
  let roll=Math.atan2(x,y)*180/Math.PI;roll-=90*Math.round(roll/90);
  return{roll:Math.hypot(x,y)>g*.35?roll:null,pitch:Math.asin(Math.min(1,Math.abs(z)/g))*180/Math.PI}}

/* ---------- 1. positionnement ---------- */
function placing(){
  step='place';cal=play=null;pos={prev:null,still:0,n:0};title('1. Positionnement');
  panel(`<div class="ctip" id="cmsg">Vise la cible</div>
   <div class="chk"><i id="l1"></i><span id="t1">Téléphone droit</span></div>
   <div class="chk"><i id="l2"></i><span id="t2">Cible entière et centrée</span></div>
   <div class="chk"><i id="l5"></i><span id="t5">Angle</span></div>
   <div class="chk"><i id="l3"></i><span id="t3">Téléphone immobile</span></div>
   <div class="chk"><i id="l4"></i><span id="t4">Lumière</span></div>
   <button id="csens">${sensors?'Capteurs activés':'Activer les capteurs de mouvement'}</button>
   <button class="go" id="ccal">Calibrer quand même</button>`);
  $('csens').disabled=sensors;$('csens').onclick=()=>{app.wake?.(1);askSensors()};
  $('ccal').onclick=()=>{app.wake?.(1);calibrate()};
}
function placeTick(){
  const d=grab(low,320),s=img(d),b=C.findBoard(s),li=C.light(s,b),lv=level();
  const moving=pos.prev?C.moved(pos.prev,s)>.01:true;pos.prev=s;pos.still=moving?0:pos.still+1;
  const msgs=[];const set=(i,color,text,msg)=>{$('l'+i).className=color;$('t'+i).textContent=text;if(msg&&color!=='vert')msgs.push(msg)};
  if(!lv||lv.roll==null)set(1,'',sensors?'Niveau : tiens le téléphone debout':'Niveau : capteurs non activés');
  else{const r=Math.abs(lv.roll),ok=r<3&&lv.pitch<10;
    set(1,ok?'vert':r<8?'orange':'rouge',`Niveau : ${r.toFixed(0)}° de côté, ${lv.pitch.toFixed(0)}° vers le haut ou le bas`,r>=3?(lv.roll<0?'Penche à gauche':'Penche à droite'):'Redresse le téléphone à la verticale')}
  if(!b){set(2,'rouge','Cible non repérée','Vise la cible');set(5,'','Angle : inconnu')}
  else{const{w,h}=s,out=b.cx-1.25*b.ex<0||b.cx+1.25*b.ex>w||b.cy-1.25*b.ey<0||b.cy+1.25*b.ey>h,ox=(b.cx-w/2)/w,oy=(b.cy-h/2)/h,small=2*b.major<.45*Math.min(w,h);
    const msg=out?'Recule un peu':ox<-.12?'Tourne le téléphone vers la gauche':ox>.12?'Tourne le téléphone vers la droite':oy<-.12?'Vise un peu plus haut':oy>.12?'Vise un peu plus bas':small?'Avance un peu':'';
    set(2,msg?(out?'rouge':'orange'):'vert',msg?'Cadrage à ajuster':'Cible entière et centrée',msg);
    const col=C.zoneColor(b.angle);
    set(5,col,`Angle estimé : environ ${b.angle.toFixed(0)}°`,b.angle<20?'Décale-toi sur le côté':'Reviens un peu face à la cible')}
  set(3,pos.still>=10?'vert':pos.still>=3?'orange':'rouge',pos.still>=10?'Immobile':'Téléphone immobile pendant 2 secondes',pos.still?'Ne bouge plus':'Pose le téléphone, sans le toucher');
  const dark=li.mean<60,glare=li.glare>.03;set(4,dark?'rouge':glare?'orange':'vert',dark?'Trop sombre':glare?'Reflet sur la cible':'Lumière suffisante',dark?'Allume plus de lumière':'Déplace la lampe : gros reflet');
  const ready=!msgs.length;$('cmsg').textContent=ready?'Parfait, ne bouge plus':msgs[0];
  $('ccal').textContent=ready?'Calibrer':'Calibrer quand même';
  show(low,g=>{if(b){g.strokeStyle=ready?'#46d36b':'#ffae1c';g.lineWidth=2;g.beginPath();g.ellipse(b.cx,b.cy,b.ex,b.ey,0,0,7);g.stroke()}});
}

/* ---------- 3. calibration ---------- */
const NAMES=['secteur 20 (en haut)','secteur 6 (à droite)','secteur 3 (en bas)','secteur 11 (à gauche)'];
function calibrate(){
  step='calib';play=null;title('2. Calibration');
  const image=shot(),photo=cv();photo.width=image.w;photo.height=image.h;photo.getContext('2d').drawImage(full,0,0);
  cal={image,photo,pts:[],drag:null,H:null};calibPanel();drawCalib();
}
function calibPanel(){
  const n=cal.pts.length;
  if(n<4){panel(`<div class="ctip">Touche le milieu du bord extérieur du double, ${NAMES[n]} (${n+1}/4)</div>
    <p class="cnote">Garde le doigt posé : la loupe aide à viser. Le repère est pris quand tu le lèves.</p>
    <div class="crow"><button id="cundo" ${n?'':'disabled'}>Retirer le dernier</button><button id="cagain">Nouvelle photo</button></div><button id="cback">Retour au positionnement</button>`)}
  else{
    const Hm=C.homography(C.REFS,cal.pts),bad=!Hm||Hm[0]*Hm[4]-Hm[1]*Hm[3]<=0;
    cal.H=bad?null:Hm;cal.pose=bad?null:C.pose(Hm,cal.image.w,cal.image.h);
    const a=cal.pose?.angle,col=cal.pose?C.zoneColor(a):'rouge';
    panel(`<div class="ctip ${bad?'bad':''}">${bad?'Les repères semblent dans le désordre. Recommence.':'La grille suit-elle les fils ? Fais glisser les points pour ajuster.'}</div>
     ${bad?'':`<div class="chk"><i class="${col}"></i><span>Angle mesuré : ${a.toFixed(0)}°${cal.pose.measured?'':' (approximatif)'}. ${col==='vert'?'Bon angle.':col==='orange'?'Acceptable.':a<20?'Trop de face : décale le téléphone.':'Trop de côté.'}</span></div>`}
     <p class="cnote">Retire les fléchettes de la cible avant de valider.</p>
     ${bad?'':col==='rouge'?'<button class="go" disabled>Valider</button><button id="cforce">Continuer quand même</button>':'<button class="go" id="cok">Valider</button>'}
     <div class="crow"><button id="cagain">Recommencer</button><button id="cback">Repositionner</button></div>`);
  }
  if($('cundo'))$('cundo').onclick=()=>{cal.pts.pop();calibPanel();drawCalib()};
  $('cagain').onclick=calibrate;$('cback').onclick=placing;
  if($('cok'))$('cok').onclick=startPlay;if($('cforce'))$('cforce').onclick=startPlay;
}
function grid(g,H,k,alpha){
  g.strokeStyle=`rgba(80,255,210,${alpha})`;g.lineWidth=1.4*k;
  const path=(pts)=>{g.beginPath();pts.forEach((p,i)=>{const[u,v]=C.apply(H,p[0],p[1]);i?g.lineTo(u,v):g.moveTo(u,v)});g.stroke()};
  for(const r of Object.values(C.D))path(Array.from({length:73},(_,i)=>[r*Math.sin(i*Math.PI/36),-r*Math.cos(i*Math.PI/36)]));
  for(let i=0;i<20;i++){const a=(i+.5)*Math.PI/10;path([[C.D.out*Math.sin(a),-C.D.out*Math.cos(a)],[C.D.do*Math.sin(a),-C.D.do*Math.cos(a)]])}
  g.fillStyle='#ffd36b';g.font=`${15*k}px sans-serif`;g.textAlign='center';const[u,v]=C.apply(H,0,-188);g.fillText('20',u,v);
}
function drawCalib(){
  if(step!=='calib')return;
  show(cal.photo,(g,k)=>{
    if(cal.H)grid(g,cal.H,k,.9);
    cal.pts.forEach((p,i)=>{g.strokeStyle='#ffae1c';g.lineWidth=2*k;g.beginPath();g.arc(p[0],p[1],9*k,0,7);g.stroke();g.fillStyle='#ffae1c';g.font=`bold ${14*k}px sans-serif`;g.fillText([20,6,3,11][i],p[0]+12*k,p[1]-8*k)});
    if(cal.drag){const[x,y]=cal.drag.p,R=62*k,zoom=3,lx=Math.min(cal.photo.width-R,Math.max(R,x)),ly=y-R*1.7>0?y-R*1.7:y+R*1.7,sw=2*R/zoom;
      g.save();g.beginPath();g.arc(lx,ly,R,0,7);g.clip();g.fillStyle='#000';g.fillRect(lx-R,ly-R,2*R,2*R);g.drawImage(cal.photo,x-sw/2,y-sw/2,sw,sw,lx-R,ly-R,2*R,2*R);g.restore();
      g.strokeStyle='#fff3d6';g.lineWidth=3*k;g.beginPath();g.arc(lx,ly,R,0,7);g.stroke();g.strokeStyle='#ffae1c';g.lineWidth=1.5*k;g.beginPath();g.moveTo(lx-R,ly);g.lineTo(lx+R,ly);g.moveTo(lx,ly-R);g.lineTo(lx,ly+R);g.stroke()}
  });
}
/* position du doigt en pixels de l'image, en tenant compte du cadrage « contain » */
function at(e){const v=$('cview'),r=v.getBoundingClientRect(),s=Math.min(r.width/v.width,r.height/v.height);
  return{p:[(e.clientX-r.left-(r.width-v.width*s)/2)/s,(e.clientY-r.top-(r.height-v.height*s)/2)/s],k:1/s}}
function down(e){
  if(step!=='calib'||cal.drag)return;const{p,k}=at(e);
  if(cal.pts.length<4)cal.drag={i:cal.pts.length,p,off:[0,0],id:e.pointerId};
  else{let best=-1,d=60*k;cal.pts.forEach((q,i)=>{const x=Math.hypot(q[0]-p[0],q[1]-p[1]);if(x<d){d=x;best=i}});if(best<0)return;
    const q=cal.pts[best];cal.drag={i:best,p:[...q],off:[q[0]-p[0],q[1]-p[1]],id:e.pointerId}}
  try{$('cview').setPointerCapture(e.pointerId)}catch{}drawCalib();
}
function move(e){if(step!=='calib'||cal.drag?.id!==e.pointerId)return;const{p}=at(e);cal.drag.p=[p[0]+cal.drag.off[0],p[1]+cal.drag.off[1]];
  if(cal.pts.length===4){cal.pts[cal.drag.i]=cal.drag.p;cal.H=C.homography(C.REFS,cal.pts)}drawCalib()}
function up(e){if(step!=='calib'||cal.drag?.id!==e.pointerId)return;cal.pts[cal.drag.i]=cal.drag.p;cal.drag=null;calibPanel();drawCalib()}

/* ---------- 4. partie de test ---------- */
const boxAt=(H,w,h,k)=>C.boardBox([H[0]*k,H[1]*k,H[2]*k,H[3]*k,H[4]*k,H[5]*k,H[6],H[7],H[8]],Math.round(w*k),Math.round(h*k),215);
function startPlay(){
  const frame=shot(),m=grab(mid,640),k=m.width/frame.w;
  if(frame.w!==cal.image.w||frame.h!==cal.image.h){calibrate();return}
  const gm=C.gray(img(m)),ph=C.gray({w:m.width,h:m.height,data:scaled(cal.photo,m.width,m.height)}),box=boxAt(cal.H,frame.w,frame.h,k);
  const s=C.shift(ph,gm,m.width,m.height,box,10);
  if(s.ok&&s.score>.3&&Math.max(Math.abs(s.dx),Math.abs(s.dy))>4){lost('Le téléphone a bougé pendant la calibration.');return}
  step='play';sess.angle=Math.round(cal.pose.angle);sess.res=frame.w+' × '+frame.h;
  if(sess.records.length>=GOAL||sess.volley.length){sess.records=sess.records.length>=GOAL?[]:sess.records;sess.volley=[]}save();
  play={H:cal.H,pose:cal.pose,anchor:gm,box,k,ref:frame,refShift:[0,0],empty:frame,emptyShift:[0,0],prev:null,still:0,changed:false,grav:grav&&[...grav],tilt:0,hidden:0,sel:-1,wait:false,w:frame.w,h:frame.h,shots:{}};
  title('3. Test des fléchettes');playPanel();
}
function scaled(source,w,h){const c=cv();c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(source,0,0,w,h);return g.getImageData(0,0,w,h).data}
function lost(why){
  step='lost';play=null;title('Calibration perdue');
  panel(`<div class="ctip bad">${why} Il faut recalibrer.</div><button class="go" id="crecal">Recalibrer</button><button id="cback">Repositionner</button>`);
  $('crecal').onclick=calibrate;$('cback').onclick=placing;
}
/* homographie corrigée d'un très léger bougé */
const shifted=(H,dx,dy)=>[H[0]+dx*H[6],H[1]+dx*H[7],H[2]+dx*H[8],H[3]+dy*H[6],H[4]+dy*H[7],H[5]+dy*H[8],H[6],H[7],H[8]];
function playTick(){
  if(video.videoWidth&&Math.round(video.videoWidth*Math.min(1,1920/Math.max(video.videoWidth,video.videoHeight)))!==play.w)return lost('Le téléphone a été tourné.');
  if(grav&&play.grav){const a=play.grav,b=grav,c=(a[0]*b[0]+a[1]*b[1]+a[2]*b[2])/(Math.hypot(...a)*Math.hypot(...b));
    play.tilt=Math.acos(Math.min(1,c))*180/Math.PI>2.5?play.tilt+1:0;if(play.tilt>6)return lost('Le téléphone a bougé.')}
  const s=img(grab(low,320));
  const z=video.videoWidth/play.w,H=play.H;show(video,(g,k)=>grid(g,[H[0]*z,H[1]*z,H[2]*z,H[3]*z,H[4]*z,H[5]*z,H[6],H[7],1],k,.35));
  const moving=play.prev?C.moved(play.prev,s)>.0025:true;play.prev=s;
  if(moving){play.still=0;play.changed=true;return}
  if(++play.still<4||!play.changed)return;
  play.changed=false;analyse();
}
function analyse(){
  const frame=shot(),m=img(grab(mid,640)),sh=C.shift(play.anchor,C.gray(m),m.w,m.h,play.box,9);
  /* quelqu'un devant la cible, ou cible déplacée : on attend, puis on redemande une calibration */
  if(sh.ok&&sh.score<.3){if(++play.hidden>5)return lost('La cible n\'est plus à sa place.');play.changed=true;play.still=0;return}
  if(sh.ok&&Math.max(Math.abs(sh.dx),Math.abs(sh.dy))>4)return lost('Le téléphone ou la cible a bougé.');
  play.hidden=0;
  const cur=sh.ok?[sh.dx/play.k,sh.dy/play.k].map(Math.round):play.refShift;
  if(play.wait)return;
  const box=C.boardBox(play.H,play.w,play.h,260),changes=(a,as,b,bs)=>C.diffMask(a,b,{box,dx:bs[0]-as[0],dy:bs[1]-as[1]}).n;
  const nowE=changes(play.empty,play.emptyShift,frame,cur),refE=changes(play.empty,play.emptyShift,play.ref,play.refShift);
  const physical=sess.volley.filter(d=>d.status!=='rate'&&d.status!=='faux').length;
  /* moins de différences avec la cible vide qu'avant : on retire des fléchettes */
  if(physical&&nowE<refE*.85){
    const left=C.detect(play.empty,frame,shifted(play.H,...play.emptyShift),play.pose,{dx:cur[0]-play.emptyShift[0],dy:cur[1]-play.emptyShift[1]});
    play.ref=frame;play.refShift=cur;
    if(left.status==='rien'){if(sess.volley.every(validated))nextVolley(frame,cur);else{play.wait=true;playPanel()}}
    return;
  }
  const others=sess.volley.filter(d=>d.tip).map(d=>d.tip);
  const r=C.detect(play.ref,frame,shifted(play.H,...play.refShift),play.pose,{dx:cur[0]-play.refShift[0],dy:cur[1]-play.refShift[1],others});
  if(r.status==='occlus'){play.changed=true;play.still=0;return}
  const before=play.ref;play.ref=frame;play.refShift=cur;
  if(r.status!=='fleche'||sess.volley.length>=3||sess.records.length+sess.volley.length>=GOAL)return;
  const d={zone:r.zone,auto:r.zone,alt:r.alt,conf:r.conf,sure:r.sure,tip:r.tip,status:'auto',id:Date.now()};
  sess.volley.push(d);play.sel=sess.volley.length-1;
  if(sess.keep)play.shots[d.id]=[jpeg(before),jpeg(frame)];
  save();playPanel();
  if(d.sure)announce(d.zone);else app.wake?.(1);
}
const announce=z=>z.m?app.say(String(val(z)),val(z)):app.say('Raté','zero');
const validated=d=>d.status!=='auto'&&d.zone;
function add(status){
  if(sess.volley.length>=3||sess.records.length+sess.volley.length>=GOAL)return;
  const d={zone:status==='rate'?{m:0,n:0}:null,auto:null,status,id:Date.now(),tip:null};
  if(status==='manque'&&play){const f=shot();if(sess.keep)play.shots[d.id]=[jpeg(play.ref),jpeg(f)];play.ref=f}
  sess.volley.push(d);play.sel=sess.volley.length-1;save();playPanel();if(status==='rate')announce(d.zone);
}
/* le joueur fixe la zone : juste si c'est celle détectée, corrigée sinon */
function setZone(d,z,tip){
  d.zone=z;if(tip!==undefined)d.tip=tip;
  if(d.status!=='manque'&&d.status!=='rate')d.status=C.same(z,d.auto)?'ok':'corrige';
  else if(d.status==='rate'&&z.m)d.status='manque';
}
function nextVolley(frame,cur){
  const total=sess.volley.filter(d=>d.status!=='faux').reduce((a,d)=>a+val(d.zone),0),had=sess.volley.length;
  for(const d of sess.volley){if(play.shots[d.id]&&d.status!=='ok'&&d.status!=='rate')keepShot(d,play.shots[d.id]);sess.records.push(d)}
  sess.volley=[];play.shots={};play.sel=-1;play.wait=false;
  if(frame){play.ref=play.empty=frame;play.refShift=play.emptyShift=cur}
  save();
  if(sess.records.filter(d=>d.status!=='faux').length>=GOAL)return report();
  if(had)app.say(String(total),total);playPanel();
}
/* cible dessinée : rayons réels (mm) <-> rayons du dessin */
const MM=[0,6.35,15.9,99,107,162,170,226],PX=[0,13,26,53,67.5,90,105,123];
const conv=(r,a,b)=>{for(let i=1;i<a.length;i++)if(r<=a[i])return b[i-1]+(r-a[i-1])/(a[i]-a[i-1])*(b[i]-b[i-1]);return b.at(-1)};
const toSvg=p=>{const r=Math.hypot(...p),k=r?conv(r,MM,PX)/r:0;return[p[0]*k,p[1]*k]};
const toMm=p=>{const r=Math.hypot(...p),k=r?conv(r,PX,MM)/r:0;return[p[0]*k,p[1]*k]};
const where=z=>{if(!z||!z.m)return[0,150];if(z.n===25)return z.m===2?[0,0]:[0,11];const a=C.O.indexOf(z.n)*Math.PI/10,r=z.m===3?103:z.m===2?166:135;return[r*Math.sin(a),-r*Math.cos(a)]};
function marks(){return sess.volley.map((d,i)=>{if(d.status==='faux'||d.status==='rate')return'';const[x,y]=toSvg(d.tip||where(d.zone));
  return`<g transform="translate(${x} ${y})" data-d="${i}"><circle r="${i===play.sel?9:6.5}" fill="#fff3d6" fill-opacity="${i===play.sel?.35:.9}" stroke="#2b140b" stroke-width="1.5"/><circle r="1.6" fill="#2b140b"/><text y="-9" text-anchor="middle" font-size="11" font-weight="700" fill="#fff" stroke="#2b140b" stroke-width="2.5" paint-order="stroke">${i+1}</text></g>`}).join('')}
function playPanel(){
  if(step!=='play')return;
  const v=sess.volley,thrown=sess.records.filter(d=>d.status!=='faux').length+v.filter(d=>d.status!=='faux').length;
  const msg=play.wait?'Valide ou corrige les lancers pour continuer':thrown>=GOAL?'Vérifie les derniers lancers':v.length>=3?'Vérifie, puis retire les fléchettes':'Lance ! Ne touche pas au trépied';
  panel(`<div class="ctip">${msg}</div><p class="cnote">Fléchette ${thrown} sur ${GOAL}, angle ${sess.angle}°. Volée : ${v.filter(d=>d.status!=='faux').reduce((a,d)=>a+val(d.zone),0)}</p>
   ${v.map((d,i)=>`<div class="dart ${i===play.sel?'sel':''}" data-i="${i}"><b>${d.status==='faux'?'Annulé':lab(d.zone)}</b>
     <small>${d.status==='auto'?(d.sure?`sûr à ${Math.round(d.conf*100)} %`:'à confirmer'):({ok:'juste',corrige:'corrigé',rate:'hors cible ou rebond',manque:d.zone?'non détectée, placée':'pose-la sur la cible',faux:'fausse détection'})[d.status]}</small>
     ${d.status==='auto'?(d.sure?`<button data-ok="${i}" aria-label="Juste">✓</button>`:`<button data-ok="${i}">${lab(d.zone)}</button>${d.alt?`<button data-alt="${i}">${lab(d.alt)}</button>`:''}`):''}
     ${d.auto&&d.status!=='faux'?`<button data-no="${i}" aria-label="Ce n'était pas une fléchette">✕</button>`:''}
     ${d.status==='rate'||(d.status==='manque')?`<button data-del="${i}" aria-label="Supprimer">✕</button>`:''}</div>`).join('')}
   <div class="crow"><button id="cmiss" ${v.length>=3?'disabled':''}>Raté</button><button id="cnd" ${v.length>=3?'disabled':''}>Non détectée</button></div>
   ${v.length?`<button class="go" id="cnext" ${v.every(d=>d.zone)?'':'disabled'}>${v.every(validated)?'Volée suivante':'Tout est juste'}</button>`:''}
   <svg id="cboard" viewBox="-126 -126 252 252" aria-label="Cible : fais glisser un impact pour le corriger">${app.boardSvg()}<g id="cmarks">${marks()}</g></svg>
   <label class="chk"><input type="checkbox" id="ckeep" ${sess.keep?'checked':''}> Garder sur ce téléphone les images des erreurs</label>
   <div class="crow"><button id="crecal">Recalibrer</button><button id="creset">Recommencer le test</button></div>`);
  $('cpanel').querySelectorAll('[data-ok],[data-alt],[data-no],[data-del],[data-i]').forEach(el=>el.onclick=e=>{
    e.stopPropagation();const s=el.dataset,i=+(s.ok??s.alt??s.no??s.del??s.i),d=v[i];if(!d)return;
    if(s.ok!=null){const first=!d.sure;setZone(d,d.auto);if(first)announce(d.zone)}
    else if(s.alt!=null){setZone(d,d.alt,where(d.alt));announce(d.zone)}
    else if(s.no!=null){d.status='faux';d.zone={m:0,n:0};d.tip=null}
    else if(s.del!=null){v.splice(i,1);play.sel=-1}
    else play.sel=i;
    save();playPanel()});
  $('cmiss').onclick=()=>add('rate');$('cnd').onclick=()=>add('manque');
  if($('cnext'))$('cnext').onclick=()=>{
    if(!v.every(validated)){v.forEach(d=>{if(d.status==='auto')setZone(d,d.auto)});save();playPanel();return}
    /* les fléchettes sont peut-être encore dans la cible : on attend leur retrait avant de détecter à nouveau */
    if(play.wait||!v.some(d=>d.tip))return nextVolley(play.wait?play.ref:null,play.refShift);
    $('cpanel').querySelector('.ctip').textContent='Retire les fléchettes : la volée suivante démarre seule'};
  $('ckeep').onchange=e=>{sess.keep=e.target.checked;save()};
  $('crecal').onclick=()=>{sess.volley=[];save();calibrate()};
  $('creset').onclick=e=>{const b=e.target;if(!b.dataset.ok){b.dataset.ok=1;b.textContent='Toucher encore';return}sess.records=[];sess.volley=[];save();playPanel()};
  wireBoard();
}
function wireBoard(){
  const svg=$('cboard');let drag=null;
  const point=e=>{const m=svg.getScreenCTM().inverse();return toMm([m.a*e.clientX+m.e,m.d*e.clientY+m.f])};
  svg.onpointerdown=e=>{const v=sess.volley;if(!v.length)return;const p=point(e);
    let i=-1,best=30;v.forEach((d,k)=>{if(d.status==='faux'||d.status==='rate')return;const q=d.tip||where(d.zone),x=Math.hypot(q[0]-p[0],q[1]-p[1]);if(x<best){best=x;i=k}});
    if(i<0)i=play.sel;if(i<0||!v[i]||v[i].status==='faux')return;drag={i,p,id:e.pointerId};play.sel=i;try{svg.setPointerCapture(e.pointerId)}catch{}};
  svg.onpointermove=e=>{if(drag?.id!==e.pointerId)return;drag.p=point(e);const d=sess.volley[drag.i],[x,y]=toSvg(drag.p);
    const g=svg.querySelector(`[data-d="${drag.i}"]`);if(g)g.setAttribute('transform',`translate(${x} ${y})`);
    const b=$('cpanel').querySelector(`[data-i="${drag.i}"] b`);if(b&&d)b.textContent=lab(C.zoneAt(...drag.p))};
  svg.onpointerup=e=>{if(drag?.id!==e.pointerId)return;const d=sess.volley[drag.i],p=point(e);drag=null;const z=C.zoneAt(...p);setZone(d,z,p);save();playPanel();announce(z)};
  svg.onpointercancel=()=>{drag=null;playPanel()};
}

/* ---------- 5. bilan ---------- */
function summary(){
  const all=[...sess.records,...sess.volley.filter(validated)],real=all.filter(d=>d.status!=='faux'),aimed=real.filter(d=>d.status!=='rate'),ok=aimed.filter(d=>d.status==='ok');
  const kind=d=>d.zone.n===25?'centre':d.zone.m===2?'double':d.zone.m===3?'triple':d.zone.m===1?'simple':'hors cible';
  const err={simple:0,double:0,triple:0,centre:0,'hors cible':0,'non détectée':0};
  for(const d of aimed){if(d.status==='corrige')err[kind(d)]++;if(d.status==='manque')err['non détectée']++}
  const unsure=aimed.filter(d=>d.auto&&!d.sure),two=unsure.filter(d=>C.same(d.zone,d.auto)||(d.alt&&C.same(d.zone,d.alt)));
  return['PINOU, test caméra (version 1.4)',new Date().toLocaleString('fr-FR'),
   `Lancers : ${real.length} (dont ${real.length-aimed.length} hors cible ou rebond)`,
   `Réussite : ${aimed.length?Math.round(100*ok.length/aimed.length):0} % (${ok.length} sur ${aimed.length} fléchettes dans la cible)`,
   'Erreurs, selon la vraie zone :',...Object.entries(err).map(([k,n])=>`  ${k} : ${n}`),
   `Fausses détections : ${all.length-real.length}`,
   `Hésitations : ${unsure.length} (bonne zone proposée ${two.length} fois)`,
   `Angle utilisé : ${sess.angle??'?'}°`,`Image : ${sess.res??'?'}`].join('\n');
}
function report(){
  if(!root)return;step='report';title('Bilan');const text=summary();
  panel(`<textarea id="ctext" readonly>${esc(text)}</textarea><button class="go" id="ccopy">Copier le bilan</button>
   <div class="crow"><button id="cexp">Exporter les images</button><button id="cwipe">Effacer les images</button></div><p class="cnote" id="cinfo"></p>
   <div class="crow"><button id="cgo">${stream?'Retour au test':'Fermer'}</button><button id="cnew">Nouveau test</button></div>`);
  shots().then(l=>{if(step==='report')$('cinfo').textContent=`${l.length} erreur${l.length>1?'s':''} avec images, gardée${l.length>1?'s':''} sur ce téléphone seulement.`});
  $('ccopy').onclick=async()=>{try{await navigator.clipboard.writeText(text);$('ccopy').textContent='Bilan copié'}catch{$('ctext').focus();$('ctext').select();$('ccopy').textContent='Copie le texte sélectionné'}};
  $('cgo').onclick=()=>{if(!stream)return close();if(play){step='play';title('3. Test des fléchettes');play.changed=true;play.still=0;playPanel()}else cal?.H?calibrate():placing()};
  $('cnew').onclick=()=>{sess.records=[];sess.volley=[];save();stream?placing():close()};
  $('cexp').onclick=exportShots;
  $('cwipe').onclick=async()=>{await db('readwrite',s=>s.clear());$('cinfo').textContent='Images effacées.'};
}

/* ---------- images des erreurs, seulement si la case est cochée ---------- */
function jpeg(image){const c=cv();c.width=image.w;c.height=image.h;c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(image.data),image.w,image.h),0,0);return c.toDataURL('image/jpeg',.85)}
function db(mode,run){return new Promise((ok,no)=>{const o=indexedDB.open('pinou-cam',1);o.onupgradeneeded=()=>o.result.createObjectStore('shots',{keyPath:'id'});o.onerror=()=>no(o.error);
  o.onsuccess=()=>{const t=o.result.transaction('shots',mode),r=run(t.objectStore('shots'));t.oncomplete=()=>{o.result.close();ok(r.result)};t.onerror=()=>no(t.error)}})}
const shots=()=>db('readonly',s=>s.getAll()).catch(()=>[]);
function keepShot(d,[before,after]){db('readwrite',s=>s.put({id:d.id,before,after,H:play.H,foot:play.pose.foot,angle:sess.angle,auto:d.auto,zone:d.zone,status:d.status})).catch(()=>{})}
async function exportShots(){
  const l=await shots();if(!l.length){$('cinfo').textContent='Aucune image à exporter.';return}
  const file=new File([JSON.stringify(l)],'pinou-erreurs-camera.json',{type:'application/json'});
  if(navigator.canShare?.({files:[file]})){navigator.share({files:[file]}).catch(()=>{});return}
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);
}

function tick(){
  if(!root||!video||!video.videoWidth||document.hidden)return;
  try{if(step==='place')placeTick();else if(step==='play')playTick()}catch(e){console.error(e)}
}
window.PinouCam={open,close};
})();
