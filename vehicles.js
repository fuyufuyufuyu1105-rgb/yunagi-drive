// 車両モデル（すべてオリジナルデザイン）。前方は -Z、単位はメートル。
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const std=(color,roughness=.6,metalness=0,o={})=>new THREE.MeshStandardMaterial({color,roughness,metalness,...o});
export const paint=(color,metalness=.4)=>new THREE.MeshPhysicalMaterial({color,metalness,roughness:.34,clearcoat:1,clearcoatRoughness:.04,side:THREE.DoubleSide,envMapIntensity:1.25});
export const M={
 black:std(0x0b0b0d,.55,.2,{side:THREE.DoubleSide}),rubber:std(0x111113,.85),carbon:std(0x17181b,.35,.5,{side:THREE.DoubleSide}),
 rim:std(0x8d9097,.25,.95),dark:std(0x2a2c31,.35,.9),steel:std(0xb8b6b2,.22,1),gold:std(0xc8922e,.28,1),
 yellow:std(0xf0b400,.4,.1),leather:std(0x1b1718,.75),tan:std(0x7a3f22,.7),
 glass:new THREE.MeshPhysicalMaterial({color:0x07090d,roughness:.04,metalness:.3,clearcoat:1,envMapIntensity:1.6,side:THREE.DoubleSide}),
 screen:new THREE.MeshPhysicalMaterial({color:0x223038,roughness:.05,transparent:true,opacity:.3,side:THREE.DoubleSide,depthWrite:false}),
 tail:std(0x500000,.3,0,{emissive:0xff1408,emissiveIntensity:3.2}),head:std(0xffffff,.2,0,{emissive:0xfff0d8,emissiveIntensity:5}),
 amber:std(0x502000,.3,0,{emissive:0xff8a20,emissiveIntensity:1.6}),plate:std(0xe8e4d8,.6)};
// ホイールアーチをシェーダーで円形に切り抜く
function arch(mat,list){const m=mat.clone();
 m.userData.cut={value:0};
 m.onBeforeCompile=s=>{s.uniforms.uCut=m.userData.cut;s.vertexShader='varying vec3 vL;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvL=position;');
  s.fragmentShader='varying vec3 vL;uniform float uCut;\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(uCut>.5&&vL.z>-.75&&vL.z<1.3&&abs(vL.x)<.86&&vL.y>.5)discard;\n'+list.map(([z,y,r])=>`if(abs(vL.x)>.42&&distance(vL.zy,vec2(${z.toFixed(3)},${y.toFixed(3)}))<${r.toFixed(3)})discard;`).join('\n'))};
 m.customProgramCacheKey=()=>'arch'+JSON.stringify(list);return m}
const cr=(a,b,c,d,t)=>.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t);
function spline(arr,n){const out=[];for(let i=0;i<=n;i++){const f=i/n*(arr.length-1),k=Math.min(arr.length-2,f|0),t=f-k,g=j=>arr[Math.max(0,Math.min(arr.length-1,j))];out.push(arr[0].map((_,q)=>cr(g(k-1)[q],g(k)[q],g(k+1)[q],g(k+2)[q],t)))}return out}
const bodyP=(w,b,s,t)=>{const h=s-b;return[[w*.88,b],[w*.985,b+.2*h],[w,b+.5*h],[w*.97,b+.78*h],[w*.87,s],[w*.6,(s*.45+t*.55)],[w*.3,t],[0,t]]};
const cabP=(w,b,s,t)=>[[w,b],[w*.96,b+(t-b)*.3],[w*.86,b+(t-b)*.65],[w*.73,b+(t-b)*.9],[w*.5,t-.012],[w*.25,t],[0,t]];
const roundP=(w,b,s,t)=>[[0,b],[w*.55,b+.03*(t-b)],[w*.92,b+.25*(t-b)],[w,s],[w*.86,s+(t-s)*.6],[w*.45,t-.04*(t-b)],[0,t]];
function loft(sec,prof,mat,{nz=72,nr=22,r0=0,cap=true}={}){
 const S=spline(sec,nz),pos=[],idx=[];
 const rows=S.map(([z,w,b,s,t])=>{const h=spline(prof(Math.max(w,.004),b,s,t),nr).slice(r0),r=h.map(p=>[p[0],p[1],z]);for(let i=h.length-2;i>=0;i--)r.push([-h[i][0],h[i][1],z]);return r});
 if(cap){const f=r=>{let y=0;r.forEach(p=>y+=p[1]/r.length);return r.map(p=>[0,y,p[2]])};rows.unshift(f(rows[0]));rows.push(f(rows[rows.length-1]))}
 const n=rows[0].length;rows.forEach(r=>r.forEach(p=>pos.push(...p)));
 for(let i=0;i<rows.length-1;i++)for(let j=0;j<n-1;j++){const a=i*n+j,b=a+n;idx.push(a,a+1,b,b,a+1,b+1)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return new THREE.Mesh(g,mat)}
const box=(w,h,d,x,y,z,mat,rx=0,ry=0,rz=0)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);return m};
const limb=(a,b,r1,r2,mat)=>{const d=b.clone().sub(a),m=new THREE.Mesh(new THREE.CylinderGeometry(r2,r1,d.length(),14),mat);m.position.copy(a).addScaledVector(d,.5);m.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());return m};
const ball=(r,x,y,z,mat,sx=1,sy=1,sz=1)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(r,22,16),mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);return m};
export function bake(g){g.updateMatrixWorld(true);const inv=g.matrixWorld.clone().invert(),by=new Map();
 g.traverse(o=>{if(!o.isMesh)return;let q=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();for(const k in q.attributes)if(k!='position'&&k!='normal')q.deleteAttribute(k);q.applyMatrix4(inv.clone().multiply(o.matrixWorld));by.has(o.material)||by.set(o.material,[]);by.get(o.material).push(q)});
 const r=new THREE.Group();by.forEach((l,m)=>{const x=new THREE.Mesh(mergeGeometries(l),m);x.castShadow=!m.transparent;x.receiveShadow=true;r.add(x)});return r}
function wheel(R,W,spokes,rimMat=M.rim,cal=true){const g=new THREE.Group(),h=W/2,ri=R*.74;
 const pr=[[ri,-h*.86],[R*.9,-h],[R*.98,-h*.8],[R,-h*.5],[R,h*.5],[R*.98,h*.8],[R*.9,h],[ri,h*.86]].map(p=>new THREE.Vector2(...p));
 const add=(geo,m)=>{const x=new THREE.Mesh(geo,m);x.rotation.z=Math.PI/2;g.add(x);return x};
 add(new THREE.LatheGeometry(pr,40),M.rubber);
 add(new THREE.CylinderGeometry(ri,ri,W*.84,36,1,true),M.black).material=M.black;
 for(const s of[-1,1]){const t=new THREE.Mesh(new THREE.TorusGeometry(ri*.98,R*.03,8,40),rimMat);t.rotation.y=Math.PI/2;t.position.x=s*h*.84;g.add(t);
  for(let i=0;i<spokes;i++){const a=i/spokes*Math.PI*2,b=box(R*.07,ri*.98,R*.085,s*h*.7,Math.cos(a)*ri*.5,Math.sin(a)*ri*.5,rimMat);b.rotation.x=a;g.add(b)}}
 add(new THREE.CylinderGeometry(R*.15,R*.15,W*.9,18),rimMat);
 if(cal)add(new THREE.CylinderGeometry(ri*.74,ri*.74,W*.3,30),M.steel);
 return bake(g)}
function wheels(root,list,R,W,sp,rm){return list.map(([x,z,front])=>{const st=new THREE.Group(),w=wheel(R,W,sp,rm);st.position.set(x,R,z);st.add(w);root.add(st);return{st,w,front,R}})}

export function makeCar(gaugeTex,mirrorTex,color=0xb80509){
 const root=new THREE.Group(),g=new THREE.Group(),cab=new THREE.Group(),A=[[-1.36,.35,.405],[1.32,.36,.42]];
 const red=paint(color),bodyM=arch(red,A);
 g.add(loft([[-2.32,.72,.2,.40,.43],[-2.22,.88,.15,.49,.50],[-1.9,.955,.13,.64,.58],[-1.4,.99,.13,.79,.66],[-.9,.95,.13,.745,.77],[-.3,.92,.13,.735,.86],[.35,.945,.13,.80,.90],[.9,.995,.13,.89,.92],[1.35,1.015,.15,.925,.92],[1.8,.99,.2,.905,.895],[2.15,.93,.3,.87,.87],[2.27,.88,.36,.83,.85]],bodyP,bodyM,{nz:120,nr:34}));
 cab.add(loft([[-1.0,.7,.6,0,.77],[-.6,.79,.6,0,.99],[-.2,.8,.6,0,1.135],[.15,.79,.6,0,1.17],[.55,.76,.6,0,1.14],[1.0,.69,.6,0,1.05],[1.6,.56,.6,0,.91]],cabP,M.glass,{nz:50}));
 cab.add(loft([[-.1,.805,.6,0,1.165],[.15,.8,.6,0,1.183],[.55,.77,.6,0,1.154],[1.0,.70,.6,0,1.065],[1.62,.57,.6,0,.92]],cabP,red,{nz:40,r0:14,cap:false}));
 for(let i=0;i<4;i++)cab.add(box(.62-.06*i,.012,.05,0,1.115-.052*i,.78+.17*i,M.black,.3));
 for(const s of[-1,1]){
  g.add(box(.42,.026,.05,s*.68,.60,-2.075,M.head,.45,s*-.36,s*.12),box(.46,.075,.09,s*.68,.565,-2.07,M.black,.45,s*-.36,s*.12));
  g.add(box(.36,.13,.08,s*.56,.29,-2.225,M.black,0,s*-.38));
  g.add(box(.03,.24,.5,s*.955,.58,.62,M.black,.35,0,s*.1),box(.02,.05,1.7,s*.965,.17,-.02,M.carbon));
  g.add(box(.05,.03,.1,s*.93,.86,-.5,M.carbon,0,0,s*.4),ball(.1,s*1.03,.92,-.5,red,1.15,.62,.75));
  g.add(box(.02,.13,.34,s*.80,1.0,1.98,M.carbon));
  for(const z of[[-1.36,.35],[1.32,.36]]){const c=new THREE.Mesh(new THREE.CylinderGeometry(.43,.43,.5,30,1,true),M.black);c.rotation.z=Math.PI/2;c.position.set(s*.68,z[1],z[0]);g.add(c);g.add(box(.09,.17,.1,s*.80,.42,z[0]+.2,M.yellow))}
  const ex=new THREE.Mesh(new THREE.CylinderGeometry(.062,.062,.16,22,1,true),M.steel);ex.rotation.x=Math.PI/2;ex.position.set(s*.16,.5,2.3);g.add(ex);
  g.add(box(.52,.028,.05,s*.5,.755,2.262,M.tail,0,s*-.12));
 }
 g.add(box(1.86,.025,.3,0,1.075,2.02,red,-.1),box(1.5,.02,.3,0,.14,-2.2,M.carbon),box(1.5,.2,.1,0,.66,2.25,M.black),box(1.56,.24,.16,0,.36,2.2,M.carbon),box(.42,.1,.01,0,.655,2.306,M.plate),box(.3,.03,.03,0,.27,2.29,M.tail));
 for(let i=-3;i<=3;i++)g.add(box(.014,.2,.36,i*.2,.24,2.16,M.carbon));
 root.add(bake(g));const cabin=bake(cab);root.add(cabin);
 const wh=[...wheels(root,[[-.84,-1.36,1],[.84,-1.36,1]],.35,.27,10,M.dark),...wheels(root,[[-.83,1.32,0],[.83,1.32,0]],.36,.33,10,M.dark)];
 // 運転席
 const ck=new THREE.Group(),c=new THREE.Group();
 c.add(loft([[-.98,.68,.6,.78,.8],[-.6,.86,.6,.88,.915],[-.3,.88,.6,.9,.93],[-.17,.87,.6,.84,.85]],bodyP,M.leather,{nz:20}));
 c.add(loft([[-.42,.1,.9,.95,.985],[-.3,.23,.88,.98,1.02],[-.2,.24,.88,.985,1.025]],roundP,M.black,{nz:14}).translateX(-.36));
 for(const s of[-1,1]){c.add(limb(V(s*.84,.84,-.86),V(s*.70,1.36,.06),.032,.035,M.black));c.add(box(.05,.34,1.3,s*.93,.76,.3,M.tan),box(.09,.05,1.3,s*.9,.93,.3,M.leather));c.add(limb(V(s*1.03,.92,-.52),V(s*.9,.88,-.5),.02,.02,M.black));c.add(ball(.055,-.36+s*.45,.89,-.2,M.dark,1,1,.4))}
 c.add(limb(V(-.72,1.37,.06),V(.72,1.37,.06),.04,.04,M.black),box(.29,.085,.02,0,1.245,-.2,M.black),limb(V(0,1.28,-.19),V(0,1.36,.03),.01,.01,M.black),box(.24,.2,.02,.12,.87,-.155,M.black,-.2),box(1.5,.006,.01,0,.885,-.165,M.yellow),box(1.7,.03,1.9,0,.42,.3,M.leather));
 ck.add(bake(c));
 const gz=new THREE.Mesh(new THREE.PlaneGeometry(.265,.11),new THREE.MeshBasicMaterial({map:gaugeTex}));gz.position.set(-.36,.955,-.185);gz.rotation.x=-.15;ck.add(gz);
 const mg=new THREE.PlaneGeometry(.265,.066),u=mg.attributes.uv;for(let i=0;i<4;i++)u.setX(i,1-u.getX(i));
 const mir=new THREE.Mesh(mg,new THREE.MeshBasicMaterial({map:mirrorTex}));mir.position.set(0,1.245,-.188);ck.add(mir);
 const sw=new THREE.Group(),sg=new THREE.Group(),tor=new THREE.Mesh(new THREE.TorusGeometry(.17,.016,12,48),M.leather);
 sg.add(tor,ball(.055,0,0,-.01,M.black,1,1,.4),box(.3,.028,.012,0,0,-.005,M.carbon),box(.03,.15,.012,0,-.08,-.005,M.carbon),box(.014,.012,.036,0,.17,0,M.yellow));
 for(const s of[-1,1])sg.add(ball(.042,s*.17,.025,.01,M.leather,.8,1.25,.95),limb(V(s*.175,.0,.02),V(s*.3,-.24,.32),.034,.05,M.black));
 sw.add(bake(sg));sw.position.set(-.36,.875,-.03);sw.rotation.x=-.32;ck.add(sw);ck.visible=false;root.add(ck);
 return{root,wh,cabin,ck,sw,cut:bodyM.userData.cut,eye:V(-.36,1.125,.42),name:'VESPRO V8',max:94,acc:12.5,half:1}}

export function makeBike(gaugeTex,color=0x063f55){
 const root=new THREE.Group(),lean=new THREE.Group(),g=new THREE.Group(),rd=new THREE.Group(),teal=paint(color,.6),pearl=paint(0xd9d5cc,.25);root.add(lean);
 const suit=std(0x14181d,.5,.1),suitB=std(0x0b5a72,.45,.1),hel=paint(0xe9e4d8,.1);
 g.add(loft([[-1.03,.03,.76,.80,.84],[-.98,.13,.69,.80,.89],[-.84,.23,.58,.81,.98],[-.62,.285,.5,.84,1.04],[-.42,.29,.5,.82,1.0],[-.24,.25,.52,.8,.93]],roundP,teal,{nz:50}));
 g.add(loft([[-.7,.10,.42,.55,.7],[-.52,.235,.24,.52,.86],[-.2,.265,.17,.5,.84],[.12,.24,.17,.46,.74],[.36,.16,.22,.42,.6]],roundP,pearl,{nz:50}));
 g.add(loft([[-.34,.17,.7,.86,.96],[-.15,.22,.7,.9,1.045],[.08,.2,.7,.88,1.03],[.27,.13,.7,.82,.89]],roundP,teal,{nz:36}));
 g.add(loft([[.2,.13,.68,.77,.83],[.45,.17,.68,.78,.85],[.66,.17,.7,.83,.98],[.86,.14,.78,.89,1.02],[1.06,.07,.87,.93,.97],[1.12,.03,.9,.93,.95]],roundP,teal,{nz:44}));
 g.add(loft([[.18,.12,.76,.82,.865],[.4,.155,.76,.83,.875],[.6,.13,.78,.84,.9]],roundP,M.leather,{nz:20}));
 for(const s of[-1,1]){
  g.add(limb(V(s*.115,.31,-.78),V(s*.11,.98,-.47),.028,.03,M.gold),box(.03,.12,.09,s*.115,.33,-.70,M.dark));
  g.add(limb(V(s*.12,.31,.74),V(s*.13,.42,.18),.035,.05,M.dark));
  g.add(limb(V(s*.15,.24,-.1),V(s*.23,.33,.42),.03,.035,M.steel),limb(V(s*.23,.33,.4),V(s*.265,.47,1.0),.06,.078,M.carbon),limb(V(s*.265,.47,1.0),V(s*.268,.476,1.03),.08,.075,M.steel),limb(V(s*.268,.4765,1.031),V(s*.268,.477,1.034),.05,.05,M.black));
  g.add(box(.012,.03,.5,s*.262,.63,-.3,M.gold,-.25),box(.012,.02,.4,s*.268,.56,-.24,M.gold,-.25));
  g.add(box(.012,.16,.2,s*.268,.42,-.12,M.black,.5));
  g.add(limb(V(s*.22,.98,-.62),V(s*.40,1.09,-.60),.012,.012,M.black),ball(.075,s*.43,1.1,-.6,teal,1.25,.7,.6),ball(.07,s*.43,1.1,-.562,M.glass,1.12,.6,.2));
  g.add(box(.09,.022,.03,s*.1,.915,1.075,M.tail,0,s*.5,s*.25),box(.07,.02,.02,s*.17,.82,1.08,M.amber),box(.1,.03,.03,s*.13,.80,-.95,M.head,0,s*-.55,s*.2));
  g.add(limb(V(s*.1,.98,-.45),V(s*.35,.96,-.35),.016,.018,M.black));
 }
 g.add(box(.1,.07,.03,0,.76,-1.0,M.head,.2),box(.16,.03,.03,0,.93,1.10,M.tail),box(.18,.13,.008,0,.67,1.17,M.plate,-.25),limb(V(0,.84,.95),V(0,.7,1.16),.025,.02,M.black),box(.3,.32,.4,0,.5,.0,M.dark));
 g.add(loft([[-1.1,.05,.52,.6,.64],[-.8,.085,.56,.645,.675],[-.5,.05,.5,.58,.62]],roundP,teal,{nz:16}));
 lean.add(bake(g));
 const ws=loft([[-.86,.12,.92,.95,.985],[-.7,.2,.95,1.03,1.13],[-.52,.2,.98,1.08,1.22]],roundP,M.screen,{nz:20,r0:9,cap:false});lean.add(ws);
 for(const s of[-1,1]){const hp=V(s*.13,.93,.36),kn=V(s*.27,.79,-.06),ft=V(s*.24,.42,.3),sh=V(s*.19,1.33,-.06),el=V(s*.36,1.08,-.14),hd=V(s*.33,.98,-.35);
  rd.add(limb(hp,kn,.1,.07,suit),ball(.075,kn.x,kn.y,kn.z,suitB),limb(kn,ft,.066,.045,suit),box(.09,.08,.26,ft.x,ft.y-.03,ft.z-.04,M.rubber),ball(.092,sh.x,sh.y,sh.z,suitB),limb(sh,el,.07,.052,suit),ball(.055,el.x,el.y,el.z,suitB),limb(el,hd,.05,.036,suit),ball(.047,hd.x,hd.y,hd.z,M.leather,1.2,.9,1))}
 const torso=new THREE.Group();torso.add(loft([[-.32,.13,-.1,0,.08],[-.2,.2,-.13,0,.125],[0,.205,-.13,0,.13],[.2,.165,-.12,0,.11],[.36,.165,-.13,0,.11],[.45,.1,-.1,0,.07]],roundP,suit,{nz:30}));
 torso.add(loft([[-.24,.09,.08,.12,.15],[0,.11,.08,.13,.165],[.22,.07,.07,.1,.13]],roundP,suitB,{nz:16}));torso.position.set(0,1.14,.14);torso.rotation.x=.72;rd.add(torso);
 rd.add(ball(.15,0,1.5,-.2,hel,.88,1,1.12),ball(.142,0,1.5,-.225,M.glass,.86,.55,1.12),box(.035,.02,.2,0,1.642,-.17,teal,.1),ball(.06,0,1.49,-.03,teal,1.2,.5,.6));
 const rider=bake(rd);lean.add(rider);
 const wh=[...wheels(lean,[[0,-.78,1]],.31,.125,7,M.gold),...wheels(lean,[[0,.74,0]],.32,.2,7,M.gold)];
 const ck=new THREE.Group(),c=new THREE.Group();
 for(const s of[-1,1])c.add(limb(V(s*.09,.99,-.46),V(s*.24,1.0,-.42),.02,.018,M.dark),limb(V(s*.24,1.0,-.42),V(s*.42,.985,-.34),.02,.02,M.rubber),ball(.05,s*.33,1.01,-.37,M.leather,1.25,.8,.9),limb(V(s*.33,1.01,-.35),V(s*.46,1.05,.05),.042,.07,suit),limb(V(s*.22,.995,-.49),V(s*.42,.98,-.44),.008,.008,M.steel),ball(.045,s*.2,1.02,-.47,M.dark,1,.6,1));
 c.add(box(.22,.03,.12,0,1.0,-.46,M.dark),box(.34,.15,.04,0,1.05,-.665,M.black,-.6),ball(.05,0,1.05,-.2,M.steel,1,.25,1));ck.add(bake(c));
 const gz=new THREE.Mesh(new THREE.PlaneGeometry(.31,.13),new THREE.MeshBasicMaterial({map:gaugeTex}));gz.position.set(0,1.063,-.645);gz.rotation.x=-.6;ck.add(gz);ck.visible=false;lean.add(ck);
 return{root,lean,wh,cabin:rider,ck,eye:V(0,1.41,-.02),name:'HAYATE 1300',max:88,acc:14,half:.45}}

const TC=[0xd8d4cc,0x20242c,0x7e1f24,0x24455f,0x9a8f7e,0x3f5a4c,0xc77a2a];
export function makeTraffic(i){const g=new THREE.Group(),k=i%4,p=paint(TC[i%7],.35),root=new THREE.Group();let L,W,R=.33,wz,tr=.76;
 if(k==3){L=6.4;W=1.05;wz=[-2.2,1.9];R=.42;const A=wz.map(z=>[z,R,.5]);
  g.add(loft([[-3.2,.95,.35,1.2,1.5],[-3.05,1.03,.35,1.4,2.2],[-2.2,1.03,.35,1.6,2.45],[-1.5,1.0,.35,1.6,2.4]],bodyP,arch(p,A)));
  g.add(box(2.16,2.15,4.5,0,1.9,.95,M.plate),box(2.0,.3,4.6,0,.68,.9,M.black),box(1.75,.62,.05,0,1.86,-3.1,M.glass,-.14),box(2.18,.12,4.52,0,1.3,.95,p));}
 else{const s=[[1.45,.88,4.6,.98],[1.72,.93,4.6,1.1],[1.9,.86,3.9,1.12]][k],[H,w,l,b]=s;L=l;W=w;const h=l/2;wz=[-h+.86,h-.86];const A=wz.map(z=>[z,R,.39]);
  g.add(loft([[-h,w*.72,.3,b*.62,b*.64],[-h+.12,w*.92,.22,b*.76,b*.77],[-h+.8,w,.2,b*.88,b*.92],[-.4,w,.2,b*.95,b],[h-.9,w,.2,b*.98,b],[h-.15,w*.95,.24,b*.95,b*.98],[h,w*.86,.32,b*.86,b*.88]],bodyP,arch(p,A),{nz:80}));
  const f=k==2?-1.75:-1.1,e=k==0?h-.75:h-.12;
  g.add(loft([[f,w*.78,b-.2,0,b-.02],[f+.65,w*.88,b-.2,0,H-.08],[f+1.1,w*.88,b-.2,0,H],[e-.75,w*.87,b-.2,0,H-.02],[e,w*.76,b-.2,0,b+(k==0?0:.28)]],cabP,M.glass,{nz:40}));
  g.add(loft([[f+.62,w*.89,b-.2,0,H-.07],[f+1.1,w*.89,b-.2,0,H+.012],[e-.7,w*.88,b-.2,0,H-.01]],cabP,p,{nz:20,r0:13,cap:false}));
  for(const q of[-1,1])g.add(ball(.09,q*(w+.08),b+.06,-.62,p,1.1,.7,.7))}
 const h=L/2,hy=k==3?.75:.66;
 for(const s of[-1,1]){g.add(box(.3,.1,.08,s*W*.70,hy,-h+.04,M.head,0,s*-.3),box(.3,.11,.06,s*W*.68,hy+.12,h-.02,M.tail,0,s*.2));
  wz.forEach(z=>{const c=new THREE.Mesh(new THREE.CylinderGeometry(.4,.4,.4,18,1,true),M.black);c.rotation.z=Math.PI/2;c.position.set(s*(W-.25),R,z);g.add(c);const w=wheel(R,.22,6,M.rim,false);w.position.set(s*(W-.13),R,z);g.add(w)})}
 g.add(box(.42,.13,.02,0,.5,h+.01,M.plate),box(W*1.5,.16,.06,0,.34,h-.03,M.black),box(W*1.1,.14,.05,0,.42,-h+.03,M.black));
 root.add(bake(g));root.userData={L,W,hy};return root}
