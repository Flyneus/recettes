/* Caméra (test) : géométrie et détection. Aucun accès au DOM, pour pouvoir être testé sur des images simulées.
   Repère de la cible : millimètres, centre au Bull, x vers la droite, y vers le bas, z vers le lanceur. */
(function(root){
'use strict';
const O=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
/* dimensions officielles (rayons) */
const D={bull:6.35,out:15.9,ti:99,to:107,di:162,do:170};
/* repères de calibration : bord extérieur du double aux secteurs 20, 6, 3 et 11 */
const REFS=[[0,-170],[170,0],[0,170],[-170,0]];

/* ---- homographie ---- */
function solve(A,b){const n=b.length,M=A.map((r,i)=>[...r,b[i]]);
  for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;
    if(Math.abs(M[p][c])<1e-10)return null;[M[c],M[p]]=[M[p],M[c]];
    for(let r=0;r<n;r++)if(r!==c){const f=M[r][c]/M[c][c];for(let k=c;k<=n;k++)M[r][k]-=f*M[c][k]}}
  return M.map((r,i)=>r[n]/r[i])}
/* les coordonnées sources sont réduites pour garder le système bien conditionné */
function homography(src,dst){const s=1/100,A=[],b=[];
  for(let i=0;i<4;i++){const x=src[i][0]*s,y=src[i][1]*s,u=dst[i][0]/1000,v=dst[i][1]/1000;
    A.push([x,y,1,0,0,0,-u*x,-u*y]);b.push(u);A.push([0,0,0,x,y,1,-v*x,-v*y]);b.push(v)}
  const h=solve(A,b);if(!h)return null;
  return[h[0]*s*1000,h[1]*s*1000,h[2]*1000,h[3]*s*1000,h[4]*s*1000,h[5]*1000,h[6]*s,h[7]*s,1]}
const apply=(H,x,y)=>{const w=H[6]*x+H[7]*y+H[8];return[(H[0]*x+H[1]*y+H[2])/w,(H[3]*x+H[4]*y+H[5])/w]};
function invert(m){const[a,b,c,d,e,f,g,h,i]=m,A=e*i-f*h,B=f*g-d*i,C=d*h-e*g,det=a*A+b*B+c*C;
  return[A,c*h-b*i,b*f-c*e,B,a*i-c*g,c*d-a*f,C,b*g-a*h,a*e-b*d].map(v=>v/det)}

/* ---- position de la caméra par rapport à la cible ----
   La focale est déduite de la perspective ; si la vue est trop de face pour la mesurer, on suppose un grand angle courant. */
function pose(H,w,h){
  const cx=w/2,cy=h/2,col=k=>[H[k]-cx*H[6+k],H[3+k]-cy*H[6+k],H[6+k]],h1=col(0),h2=col(1),h3=col(2),big=Math.max(w,h);
  const cand=[];const add=(num,den)=>{const f2=-num/den;if(f2>0){const f=Math.sqrt(f2);if(f>.55*big&&f<1.8*big)cand.push([Math.abs(den)*f2,f])}};
  add(h1[0]*h2[0]+h1[1]*h2[1],h1[2]*h2[2]);
  add(h1[0]**2+h1[1]**2-h2[0]**2-h2[1]**2,h1[2]**2-h2[2]**2);
  cand.sort((a,b)=>b[0]-a[0]);
  const strength=cand.length?cand[0][0]:0,measured=strength>.02,f=measured?cand[0][1]:.78*big;
  const K=v=>[v[0]/f,v[1]/f,v[2]],len=v=>Math.hypot(...v),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  let a=K(h1),b=K(h2),t=K(h3);const l=(len(a)+len(b))/2,sg=t[2]<0?-1:1;
  a=a.map(v=>v*sg/l);b=b.map(v=>v*sg/l);t=t.map(v=>v*sg/l);
  const r1=a.map(v=>v/len(a));let r2=b.map((v,i)=>v-dot(b,r1)*r1[i]);r2=r2.map(v=>v/len(r2));
  const r3=[r1[1]*r2[2]-r1[2]*r2[1],r1[2]*r2[0]-r1[0]*r2[2],r1[0]*r2[1]-r1[1]*r2[0]];
  /* centre optique dans le repère de la cible : C = -Rᵀ t */
  const C=[r1,r2,r3].map(r=>-dot(r,t));
  const dist=len(C),angle=Math.acos(Math.min(1,Math.abs(C[2])/dist))*180/Math.PI;
  return{f,measured,C,dist,angle,foot:[C[0],C[1]]}}
const zoneColor=a=>a>=20&&a<=45?'vert':(a>=10&&a<20)||(a>45&&a<=55)?'orange':'rouge';

/* ---- score ---- */
function zoneAt(x,y){const r=Math.hypot(x,y);
  if(r<=D.bull)return{m:2,n:25};if(r<=D.out)return{m:1,n:25};if(r>D.do)return{m:0,n:0};
  const deg=(Math.atan2(x,-y)*180/Math.PI+360)%360,n=O[Math.floor((deg+9)/18)%20];
  return{m:r>=D.di?2:r>=D.ti&&r<=D.to?3:1,n}}
/* fil le plus proche : sa distance, et la zone de l'autre côté */
function nearestWire(x,y){const r=Math.hypot(x,y),ang=Math.atan2(x,-y);let best={d:1e9};
  const test=(d,px,py)=>{if(d<best.d)best={d,px,py}};
  for(const R of[D.bull,D.out,D.ti,D.to,D.di,D.do]){const k=(r<R?R+1:R-1)/(r||1);test(Math.abs(r-R),x*k,y*k)}
  if(r>D.out&&r<=D.do){const step=Math.PI/10,w=(Math.floor(ang/step-.5+1e-9)+.5)*step;
    for(const a of[w,w+step]){const d=Math.abs(Math.sin(ang-a))*r,other=a+(ang<a?.02:-.02);test(d,Math.sin(other)*r,-Math.cos(other)*r)}}
  return{d:best.d,other:zoneAt(best.px,best.py)}}
const same=(a,b)=>a.m===b.m&&(a.m===0||a.n===b.n);

/* ---- images : {w,h,data} en RGBA ---- */
/* gain global entre deux prises (exposition automatique) */
function gain(a,b){let sa=0,sb=0;for(let i=0;i<a.data.length;i+=4*97){sa+=a.data[i]+a.data[i+1]+a.data[i+2];sb+=b.data[i]+b.data[i+1]+b.data[i+2]}return sb?Math.min(1.4,Math.max(.7,sa/sb)):1}

/* masque des pixels réellement modifiés, hors ombres. dx,dy : décalage de la nouvelle image (léger bougé) */
function diffMask(ref,img,opt){
  const{w,h}=ref,{box,dx=0,dy=0,thr=30}=opt,[x0,y0,x1,y1]=box,mask=new Uint8Array(w*h),a=ref.data,b=img.data,g=gain(ref,img);let n=0;
  for(let y=Math.max(y0,-dy,0);y<Math.min(y1,h-dy,h);y++)for(let x=Math.max(x0,-dx,0);x<Math.min(x1,w-dx,w);x++){
    const i=(y*w+x)*4,j=((y+dy)*w+x+dx)*4;
    const r=b[j]*g,gr=b[j+1]*g,bl=b[j+2]*g;
    const d=Math.max(Math.abs(r-a[i]),Math.abs(gr-a[i+1]),Math.abs(bl-a[i+2]));
    if(d<thr)continue;
    /* ombre : assombrissement modéré et identique sur les trois couleurs */
    const k=(r+gr+bl)/(a[i]+a[i+1]+a[i+2]+1);
    if(k>.55&&k<.97&&Math.max(Math.abs(r-k*a[i]),Math.abs(gr-k*a[i+1]),Math.abs(bl-k*a[i+2]))<18)continue;
    mask[y*w+x]=1;n++}
  return{mask,n,area:Math.max(1,(x1-x0)*(y1-y0))}}

function morph(mask,w,h,box,grow){const out=new Uint8Array(mask.length),[x0,y0,x1,y1]=box;
  for(let y=Math.max(1,y0);y<Math.min(h-1,y1);y++)for(let x=Math.max(1,x0);x<Math.min(w-1,x1);x++){
    const i=y*w+x,any=mask[i]|mask[i-1]|mask[i+1]|mask[i-w]|mask[i+w],all=mask[i]&mask[i-1]&mask[i+1]&mask[i-w]&mask[i+w];
    out[i]=grow?any:all}
  return out}

function components(mask,w,box){const[x0,y0,x1,y1]=box,seen=new Uint8Array(mask.length),out=[],stack=[];
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const s=y*w+x;if(!mask[s]||seen[s])continue;
    const pts=[];stack.push(s);seen[s]=1;
    while(stack.length){const i=stack.pop();pts.push(i);
      for(const d of[-1,1,-w,w,-w-1,-w+1,w-1,w+1]){const k=i+d;if(mask[k]&&!seen[k]){seen[k]=1;stack.push(k)}}}
    out.push(pts)}
  return out.sort((a,b)=>b.length-a.length)}

/* axe principal d'un nuage de points */
function axis(P){let mx=0,my=0;for(const p of P){mx+=p[0];my+=p[1]}mx/=P.length;my/=P.length;
  let xx=0,yy=0,xy=0;for(const p of P){const a=p[0]-mx,b=p[1]-my;xx+=a*a;yy+=b*b;xy+=a*b}
  const t=.5*Math.atan2(2*xy,xx-yy),ux=Math.cos(t),uy=Math.sin(t),tr=xx+yy,dd=Math.hypot(xx-yy,2*xy),l1=(tr+dd)/2,l2=Math.max(1e-9,(tr-dd)/2);
  return{mx,my,ux,uy,elong:Math.sqrt(l1/l2)}}

/* zone de l'image à analyser : la cible et la place que prennent les fléchettes autour */
function boardBox(H,w,h,rad){let x0=w,y0=h,x1=0,y1=0;
  for(let a=0;a<6.29;a+=.2){const[u,v]=apply(H,Math.cos(a)*(rad||240),Math.sin(a)*(rad||240));x0=Math.min(x0,u);y0=Math.min(y0,v);x1=Math.max(x1,u);y1=Math.max(y1,v)}
  return[Math.max(0,x0|0),Math.max(0,y0|0),Math.min(w,Math.ceil(x1)),Math.min(h,Math.ceil(y1))]}

/* Cherche la fléchette apparue entre ref et img.
   Vue de la caméra, ce qui dépasse de la cible se projette à l'opposé du pied de la caméra :
   l'extrémité de la forme la plus proche de ce pied est donc la pointe. */
function detect(ref,img,H,ps,opt){
  opt=opt||{};const{w,h}=ref,box=boardBox(H,w,h,260),Hi=invert(H);
  const d=diffMask(ref,img,{box,dx:opt.dx,dy:opt.dy,thr:opt.thr});
  if(d.n>.22*d.area)return{status:'occlus'};
  let m=morph(d.mask,w,h,box,true);m=morph(m,w,h,box,true);m=morph(m,w,h,box,false);m=morph(m,w,h,box,false);
  /* taille d'un millimètre au centre de la cible, en pixels */
  const c0=apply(H,0,0),c1=apply(H,50,0),c2=apply(H,0,50),ppm=(Math.hypot(c1[0]-c0[0],c1[1]-c0[1])+Math.hypot(c2[0]-c0[0],c2[1]-c0[1]))/100;
  const comps=components(m,w,box).filter(c=>c.length>Math.max(12,14*ppm*ppm));
  if(!comps.length)return{status:'rien'};
  const toMm=i=>apply(Hi,i%w,(i/w)|0);
  let P=comps[0].map(toMm);let a=axis(P);
  /* rattache les morceaux alignés : un fil ou une couleur proche peut couper la fléchette.
     Deux directions sont admises : l'axe mesuré, et celle attendue depuis le pied de la caméra. */
  const F=ps.foot;
  for(let pass=0;pass<3;pass++)for(let k=1;k<comps.length;k++){const c=comps[k];if(!c)continue;
    const Q=c.map(toMm),q=axis(Q),vx=q.mx-a.mx,vy=q.my-a.my,rl=Math.hypot(a.mx-F[0],a.my-F[1])||1;
    const near=(ux,uy)=>{const along=Math.abs(vx*ux+vy*uy),across=Math.abs(-vx*uy+vy*ux);return along<330&&across<12+.14*along};
    if(near((a.mx-F[0])/rl,(a.my-F[1])/rl)||(a.elong>2.5&&near(a.ux,a.uy))){for(const p of Q)P.push(p);comps[k]=null;a=axis(P)}}
  const away=[a.mx-F[0],a.my-F[1]],al=Math.hypot(...away)||1;
  let{ux,uy}=a;if(ux*away[0]+uy*away[1]<0){ux=-ux;uy=-uy}
  /* forme peu allongée : on se fie à la direction attendue plutôt qu'à l'axe mesuré */
  if(a.elong<1.8){ux=away[0]/al;uy=away[1]/al}
  const S=P.map(p=>(p[0]-a.mx)*ux+(p[1]-a.my)*uy).sort((x,y)=>x-y);
  const q=f=>S[Math.min(S.length-1,Math.floor(f*S.length))],s0=q(.004),length=q(.996)-s0;
  if(length<12)return{status:'rien'};
  let lat=0,n=0;for(const p of P){const s=(p[0]-a.mx)*ux+(p[1]-a.my)*uy;if(s<=s0+7){lat+=-(p[0]-a.mx)*uy+(p[1]-a.my)*ux;n++}}
  lat/=n||1;
  /* la pointe d'acier, très fine, ressort mal : on prolonge un peu (valeur tirée des simulations, à régler sur vraie cible) */
  const st=s0-2.3,tip=[a.mx+ux*st-uy*lat,a.my+uy*st+ux*lat];
  const align=Math.abs(ux*away[0]+uy*away[1])/al,zone=zoneAt(tip[0],tip[1]),wire=nearestWire(tip[0],tip[1]);
  let conf=1;
  conf*=Math.min(1,.25+wire.d/5);
  if(a.elong<2.2)conf*=.6;
  if(align<.6)conf*=.7;
  if(length<28)conf*=.6;
  if(length>330)conf*=.5;
  /* la pointe touche une zone déjà occupée par une autre fléchette : elle peut être cachée */
  if((opt.others||[]).some(o=>Math.hypot(o[0]-tip[0],o[1]-tip[1])<14))conf*=.55;
  let alt=same(wire.other,zone)?null:wire.other;
  if(!alt){const e=zoneAt(tip[0]+ux*14,tip[1]+uy*14);if(!same(e,zone))alt=e}
  return{status:'fleche',tip,zone,alt,conf,length,wire:wire.d,sure:conf>=.7||!alt}}

/* ---- mouvement, bougé, lumière ---- */
function moved(a,b,thr){let n=0,t=0;for(let i=0;i<a.data.length;i+=4){t++;if(Math.abs(a.data[i+1]-b.data[i+1])>(thr||22))n++}return n/t}
function gray(img){const g=new Float32Array(img.w*img.h);for(let i=0;i<g.length;i++)g[i]=(img.data[i*4]+2*img.data[i*4+1]+img.data[i*4+2])/4;return g}
/* décalage global entre deux images, sur les contours. Les fléchettes, petites, ne le faussent pas. */
function shift(ga,gb,w,h,box,range){
  const pts=[];const[x0,y0,x1,y1]=box;
  for(let y=Math.max(y0,range+1);y<Math.min(y1,h-range-1);y+=2)for(let x=Math.max(x0,range+1);x<Math.min(x1,w-range-1);x+=2){
    const i=y*w+x,gx=ga[i+1]-ga[i-1],gy=ga[i+w]-ga[i-w];if(Math.abs(gx)+Math.abs(gy)>40)pts.push([i,gx,gy])}
  if(pts.length<60)return{dx:0,dy:0,score:0,ok:false};
  let best={score:-2,dx:0,dy:0};
  for(let dy=-range;dy<=range;dy++)for(let dx=-range;dx<=range;dx++){
    let s=0,na=0,nb=0;const o=dy*w+dx;
    for(const[i,gx,gy]of pts){const hx=gb[i+o+1]-gb[i+o-1],hy=gb[i+o+w]-gb[i+o-w];s+=gx*hx+gy*hy;na+=gx*gx+gy*gy;nb+=hx*hx+hy*hy}
    const sc=nb?s/Math.sqrt(na*nb):0;if(sc>best.score)best={score:sc,dx,dy}}
  best.ok=true;return best}

/* ---- repérage approximatif de la cible par ses anneaux rouges et verts ---- */
function findBoard(img){
  const{w,h,data}=img,m=new Uint8Array(w*h);
  for(let i=0;i<w*h;i++){const r=data[i*4],g=data[i*4+1],b=data[i*4+2],max=Math.max(r,g,b),min=Math.min(r,g,b);
    if(max<45||(max-min)/max<.45)continue;
    if((r===max&&g<.55*r&&b<.65*r)||(g===max&&r<.65*g))m[i]=1}
  const box=[1,1,w-1,h-1];let d=m;for(let k=0;k<3;k++)d=morph(d,w,h,box,true);
  const comps=components(d,w,box);if(!comps.length)return null;
  const P=comps[0].filter(i=>m[i]).map(i=>[i%w,(i/w)|0]);if(P.length<.004*w*h)return null;
  const a=axis(P),proj=(ux,uy)=>{const s=P.map(p=>(p[0]-a.mx)*ux+(p[1]-a.my)*uy).sort((x,y)=>x-y);return[s[Math.floor(.004*s.length)],s[Math.floor(.996*s.length)]]};
  const u=proj(a.ux,a.uy),v=proj(-a.uy,a.ux),cu=(u[0]+u[1])/2,cv=(v[0]+v[1])/2,A=(u[1]-u[0])/2,B=(v[1]-v[0])/2;
  if(!A||!B)return null;
  const cx=a.mx+a.ux*cu-a.uy*cv,cy=a.my+a.uy*cu+a.ux*cv,major=Math.max(A,B),minor=Math.min(A,B);
  const ex=Math.hypot(A*a.ux,B*a.uy),ey=Math.hypot(A*a.uy,B*a.ux);
  return{cx,cy,major,minor,ex,ey,angle:Math.acos(Math.min(1,minor/major))*180/Math.PI}}
function light(img,b){let s=0,glare=0,n=0;const{w,h,data}=img;
  for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){const i=(y*w+x)*4,v=(data[i]+data[i+1]+data[i+2])/3;s+=v;
    if(b&&((x-b.cx)/b.ex)**2+((y-b.cy)/b.ey)**2<1){n++;if(v>244)glare++}}
  return{mean:s/(Math.ceil(w/2)*Math.ceil(h/2)),glare:n?glare/n:0}}

root.PinouCore={O,D,REFS,homography,apply,invert,pose,zoneColor,zoneAt,nearestWire,same,diffMask,detect,moved,gray,shift,boardBox,findBoard,light};
})(typeof window!=='undefined'?window:globalThis);
