import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {makeCar,makeBike,makeTraffic,M} from './vehicles.js';
import {createNet} from './net.js';
const $=i=>document.getElementById(i),{sin,cos,abs,min,max,PI,floor,sqrt,atan,exp}=Math;
const clamp=(x,a,b)=>min(b,max(a,x)),lerp=(a,b,t)=>a+(b-a)*t,sm=x=>{x=clamp(x,0,1);return x*x*(3-2*x)},V=(x,y,z)=>new THREE.Vector3(x,y,z);
const rng=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const ha=(x,y)=>{let h=Math.imul(x,374761393)+Math.imul(y,668265263)|0;h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296};
const noise=(x,y)=>{const i=floor(x),j=floor(y),a=sm(x-i),b=sm(y-j);return lerp(lerp(ha(i,j),ha(i+1,j),a),lerp(ha(i,j+1),ha(i+1,j+1),a),b)};
const fbm=(x,y)=>noise(x,y)*.55+noise(x*2.1,y*2.1)*.28+noise(x*4.3,y*4.3)*.17;
// ---- 道路の形（無限に続く）----
const RX=s=>90*sin(s/260)+22*sin(s/97+1),RD=s=>.3462*cos(s/260)+.2268*cos(s/97+1),RDD=s=>-.00133*sin(s/260)-.00234*sin(s/97+1);
const RY=s=>23+9*sin(s/310)+4*sin(s/143+2),RYD=s=>.029*cos(s/310)+.028*cos(s/143+2);
const wid=s=>sqrt(1+RD(s)**2),HW=8.6;
function ground(u,s){const y=RY(s);if(abs(u)<HW)return y-.9;
 if(u<0){const d=-u-HW,w=30+34*noise(s/170,3),t=sm((d-1.5)/w);return lerp(y-.12,-6,t)+(fbm(s/13,u/13)-.5)*9*t*(1-t)*4}
 const d=u-HW;return y-.12+sm(d/480)*(70+230*noise(s/420,u/420))+sm((d-2)/45)*(fbm(s/55,u/55)-.3)*30+sm((d-40)/200)*(fbm(s/22,u/22)-.5)*14}
// ---- レンダラー ----
const renderer=new THREE.WebGLRenderer({canvas:$('c'),powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(60,1,.06,9000);scene.add(cam);
// 霧の色を太陽の方向で変える
THREE.ShaderChunk.fog_pars_vertex='#ifdef USE_FOG\nvarying float vFogDepth;varying vec3 vFogV;\n#endif';
THREE.ShaderChunk.fog_vertex='#ifdef USE_FOG\nvFogDepth=length(mvPosition.xyz);vFogV=mvPosition.xyz*mat3(viewMatrix);\n#endif';
THREE.ShaderChunk.fog_pars_fragment='#ifdef USE_FOG\nuniform vec3 fogColor;varying float vFogDepth;varying vec3 vFogV;uniform float fogDensity;\n#endif';
THREE.ShaderChunk.fog_fragment=`#ifdef USE_FOG
float fgS=pow(max(dot(normalize(vFogV),normalize(vec3(-.42,.08,-1.))),0.),5.);
vec3 fgC=mix(fogColor*vec3(.72,.72,.95),fogColor*vec3(1.75,1.15,.7),fgS);
gl_FragColor.rgb=mix(gl_FragColor.rgb,fgC,1.-exp(-pow(vFogDepth*fogDensity,1.4)));
#endif`;
scene.fog=new THREE.FogExp2(0xffffff,.00072);
const nT=(()=>{const n=256,d=new Uint8Array(n*n*4),r=rng(7);for(let i=0;i<d.length;i++)d[i]=r()*255;const t=new THREE.DataTexture(d,n,n);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t})();
const C=(r,g,b)=>new THREE.Color(r,g,b);
const TOD=[
 {n:'夕焼け',el:.085,top:C(.10,.16,.42),mid:C(.72,.30,.36),hor:C(1.25,.50,.17),glow:C(1.25,.42,.10),lit:C(1.7,.62,.30),dark:C(.34,.17,.30),fog:C(.80,.36,.23),sun:C(1,.55,.26),si:5.2,amb:.62,star:0,lamp:3,hl:0,sea:C(.035,.06,.11)},
 {n:'黄昏',el:-.012,top:C(.025,.045,.19),mid:C(.26,.13,.36),hor:C(.95,.30,.20),glow:C(.8,.24,.12),lit:C(.95,.25,.28),dark:C(.10,.07,.20),fog:C(.33,.15,.22),sun:C(1,.42,.36),si:1.7,amb:.6,star:.5,lamp:9,hl:220,sea:C(.012,.025,.07)},
 {n:'星空',el:-.2,top:C(.004,.008,.034),mid:C(.012,.022,.075),hor:C(.055,.06,.13),glow:C(.05,.04,.07),lit:C(.05,.06,.12),dark:C(.006,.009,.03),fog:C(.022,.028,.065),sun:C(.55,.68,1),si:.55,amb:.9,star:1.3,lamp:14,hl:650,sea:C(.003,.007,.022)},
 {n:'昼下がり',el:.5,top:C(.07,.22,.62),mid:C(.26,.50,.88),hor:C(.58,.68,.78),glow:C(.35,.28,.18),lit:C(1.0,.97,.92),dark:C(.5,.54,.66),fog:C(.36,.45,.58),sun:C(1,.88,.70),si:3.6,amb:.55,star:0,lamp:.2,hl:0,sea:C(.02,.10,.17)}];
const U={uT:{value:0},uN:{value:nT},uSun:{value:V(0,.1,-1)},uTop:{value:C(0,0,0)},uMid:{value:C(0,0,0)},uHor:{value:C(0,0,0)},uGlow:{value:C(0,0,0)},uLit:{value:C(0,0,0)},uDark:{value:C(0,0,0)},uSea:{value:C(0,0,0)},uStar:{value:0},uOff:{value:0},uFog:{value:.00072}};
const SKY=`precision highp float;uniform float uT,uStar,uOff,uFog;uniform sampler2D uN;uniform vec3 uSun,uTop,uMid,uHor,uGlow,uLit,uDark,uSea;
vec3 sky(vec3 d){float h=max(d.y,0.),s=max(dot(d,uSun),0.);vec3 c=mix(uHor,uMid,smoothstep(0.,.24,h));c=mix(c,uTop,smoothstep(.1,.66,h));
float a=dot(normalize(d.xz+1e-5),normalize(uSun.xz));c*=mix(vec3(.50,.55,.85),vec3(1.),smoothstep(-.7,.9,a+h));
return c+uGlow*(pow(s,7.)*.30+pow(s,48.)*.55+pow(s,500.)*1.6);}`;
const skyM=new THREE.ShaderMaterial({uniforms:U,side:THREE.BackSide,depthWrite:false,depthTest:false,fog:false,
 vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);gl_Position.z=gl_Position.w*.99999;}',
 fragmentShader:SKY+`varying vec3 vD;
float f(vec2 p){float v=0.,a=.5;for(int i=0;i<6;i++){v+=a*texture2D(uN,p/256.).r;p=mat2(1.6,1.2,-1.2,1.6)*p+3.7;a*=.5;}return v;}
void main(){vec3 d=normalize(vD);vec3 c=sky(d);
if(d.y>.002){
 if(uStar>0.){vec3 q=d*170.;vec2 g=floor(q.xy+q.z*1.7);float r=fract(sin(dot(g,vec2(12.98,78.2)))*43758.5);vec2 w=fract(q.xy+q.z*1.7)-.5;
  float mw=exp(-pow(dot(d,normalize(vec3(.7,.25,-.4)))*3.6,2.));c+=uStar*smoothstep(.0,.25,d.y)*(step(.975-.03*mw,r)*smoothstep(.22,.0,length(w))*vec3(.8,.9,1.2)*(.6+.4*sin(uT*2.+r*900.))+mw*vec3(.05,.045,.08)*(.35+f(d.xy*30.)));}
 vec2 p=d.xz/(d.y+.10)*vec2(2.,3.4)+vec2(uT*.010,uT*.004);float n=f(p),n2=f(p-normalize(uSun.xz)*-.55);
 float cov=smoothstep(.47,.70,n)*smoothstep(.015,.16,d.y);float li=clamp((n-n2)*3.2+.52,0.,1.);float s=max(dot(d,uSun),0.);
 vec3 cc=mix(uDark,uLit,li*(.45+.55*pow(s,2.)));cc+=uLit*(1.-cov)*pow(s,5.)*1.1;c=mix(c,cc,cov*.88);
 float st=smoothstep(.5,.72,texture2D(uN,vec2(d.x/abs(d.z+.001)*3.,d.y*70.)/256.*4.).g)*smoothstep(.01,.04,d.y)*smoothstep(.17,.07,d.y);c=mix(c,mix(uDark,uLit,.35+.5*pow(s,6.)),st*.5);
}
float s=dot(d,uSun);c+=vec3(1.,.72,.38)*smoothstep(.99935,.99955,s)*14.*smoothstep(-.004,.006,d.y);
gl_FragColor=vec4(c,1.);}`});
const skyMesh=new THREE.Mesh(new THREE.SphereGeometry(1,48,32),skyM);skyMesh.frustumCulled=false;skyMesh.renderOrder=-10;scene.add(skyMesh);
// 海
const seaM=new THREE.ShaderMaterial({uniforms:U,vertexShader:'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
 fragmentShader:SKY+`varying vec3 vW;vec2 g(vec2 p,float k){vec4 t=texture2D(uN,p/k);return t.xy-.5;}
void main(){vec3 v=vW-cameraPosition;float D=length(v);vec3 d=v/D;vec2 p=vec2(vW.x,vW.z-mod(uOff,20480.));float t=uT;
vec2 n=g(p+vec2(t*1.6,t*.9),2560.)*.5+g(p*vec2(1.,1.7)+vec2(-t*2.2,t*1.6),1280.)*.7+g(p+vec2(t*1.5,-t*1.9),512.)*.6+g(p+vec2(-t,t),160.)*.35;
n*=mix(.30,.07,smoothstep(40.,1500.,D));vec3 N=normalize(vec3(n.x,1.,n.y));
vec3 r=reflect(d,N);r.y=abs(r.y)+.01;r=normalize(r);float F=.03+.97*pow(clamp(1.-dot(-d,N),0.,1.),5.);
vec3 c=mix(uSea,sky(r),clamp(F,0.,.92));float s=max(dot(r,normalize(uSun+vec3(0.,.02,0.))),0.);
c+=uGlow*(pow(s,420.)*5.+pow(s,110.)*1.6)*smoothstep(-.12,.03,uSun.y);
c=mix(c,sky(normalize(vec3(d.x,.004,d.z))),(1.-exp(-pow(D*uFog*.42,1.6))));gl_FragColor=vec4(c,1.);}`});
const sea=new THREE.Mesh(new THREE.PlaneGeometry(17000,17000).rotateX(-PI/2),seaM);sea.frustumCulled=false;scene.add(sea);
// 光
const sun=new THREE.DirectionalLight(0xffffff,4);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-46,right:46,top:46,bottom:-46,near:1,far:320});sun.shadow.bias=-.0004;sun.shadow.normalBias=.05;sun.shadow.intensity=.62;scene.add(sun,sun.target);
const hemi=new THREE.HemisphereLight(0xffffff,0x40302c,.5);scene.add(hemi);
const hl=new THREE.SpotLight(0xfff0d6,0,130,.5,.7,1.1);scene.add(hl,hl.target);
const pm=new THREE.PMREMGenerator(renderer),envS=new THREE.Scene(),envSky=new THREE.Mesh(skyMesh.geometry,skyM);envS.add(envSky);let envRT;
// ---- テクスチャ ----
const canv=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=renderer.capabilities.getMaxAnisotropy();return t};
const speck=(x,w,h,b,a,k)=>{const d=x.createImageData(w,h),r=rng(5);for(let i=0;i<w*h;i++){const X=i%w,Y=i/w|0,p=noise(X/60,(Y%h)/60)*k-k/2,v=b+(r()-.5)*a+p;d.data.set([v,v,v*1.02,255],i*4)}x.putImageData(d,0,0)};
const roadT=canv(1024,1024,(x,w,h)=>{speck(x,w,h,58,12,10);const X=u=>(u+HW)/(2*HW)*w;x.globalAlpha=.10;x.fillStyle='#000';for(const u of[-5.25,-1.8,1.8,5.25])for(const q of[-.75,.75])x.fillRect(X(u+q)-16,0,32,h);
 x.globalAlpha=.9;x.fillStyle='#e9e4da';for(const u of[-7.1,7.1])x.fillRect(X(u)-5,0,10,h);for(const u of[-3.5,3.5])x.fillRect(X(u)-4,0,8,h*.42);x.fillStyle='#e8a51c';x.fillRect(X(-.17)-4,0,8,h);x.fillRect(X(.17)-4,0,8,h);
 x.globalAlpha=.08;const r=rng(3);x.fillStyle='#3a3a3c';for(let i=0;i<2600;i++)x.fillRect(r()*w,r()*h,2,2)});roadT.colorSpace=THREE.SRGBColorSpace;
const roadR=canv(512,512,(x,w,h)=>speck(x,w,h,170,8,30));
const grT=canv(512,512,(x,w,h)=>{speck(x,w,h,205,34,46)});grT.colorSpace=THREE.SRGBColorSpace;
const roadM=new THREE.MeshStandardMaterial({map:roadT,roughnessMap:roadR,roughness:1.3,metalness:0,envMapIntensity:.6}),terM=new THREE.MeshStandardMaterial({map:grT,vertexColors:true,roughness:.95});
const foamM=new THREE.ShaderMaterial({polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-40,uniforms:U,transparent:true,depthWrite:false,vertexShader:'varying vec2 vU;varying float vD;void main(){vU=uv;vec4 m=modelViewMatrix*vec4(position,1.);vD=length(m.xyz);gl_Position=projectionMatrix*m;}',
 fragmentShader:SKY+`varying vec2 vU;varying float vD;void main(){float n=texture2D(uN,vU*vec2(24.,1.)/256.*vec2(1.,.5)+uT*.0008).r,m=texture2D(uN,vec2(vU.x*9.,vU.y*.22-uT*.05)/64.).g;float w=fract(vU.x*2.+uT*.09+m*.55);
float a=smoothstep(.0,.12,w)*smoothstep(.55,.12,w)*smoothstep(.25,.7,n+.25)*smoothstep(0.,.18,vU.x)*smoothstep(1.,.7,vU.x);gl_FragColor=vec4((uHor*.45+uMid*.5+uTop*.4)*1.0,a*.8*exp(-vD*.0012));}`});
// ---- 植物・小物 ----
const col=(g,f)=>{const p=g.attributes.position,a=new Float32Array(p.count*3);for(let i=0;i<p.count;i++)a.set(f(p.getX(i),p.getY(i),p.getZ(i),i),i*3);g.setAttribute('color',new THREE.BufferAttribute(a,3));return g};
const flat=g=>{g=g.index?g.toNonIndexed():g;g.deleteAttribute('uv');return g};
function tri(a){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(a,3));g.computeVertexNormals();return g}
const palmG=(()=>{const l=[];let P=V(0,-.4,0);for(let i=0;i<8;i++){const Q=V(.018*(i+1)**2,(i+1)*1.05,0),d=Q.clone().sub(P),c=new THREE.CylinderGeometry(.13-.006*i,.17-.008*i,d.length()+.04,8);c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0,1,0),d.clone().normalize()));c.translate((P.x+Q.x)/2,(P.y+Q.y)/2,0);l.push(col(flat(c),()=>[.20,.13,.09]));P=Q}
 const a=[],r=rng(2);for(let k=0;k<19;k++){const an=k*2.4,tl=.75-k*.07,L=2.7+r()*.6,pt=t=>V(cos(an)*L*t*(1-.12*t),tl*L*t*.9-1.75*t*t*(1.1-tl*.4),sin(an)*L*t*(1-.12*t)).add(P),sd=V(-sin(an),0,cos(an));
  for(let i=0;i<16;i++){const t=i/16,A=pt(t),B=pt(t+.05),w=.62*sin(PI*min(1,t*.86+.12))+.04;for(const s of[-1,1]){const T=pt(min(1.1,t+.16)).addScaledVector(sd,s*w);T.y-=.28*w+.08;a.push(...A.toArray(),...B.toArray(),...T.toArray())}}}
 l.push(col(tri(a),(x,y,z,i)=>i%3==2?[.20,.26,.07]:[.08,.15,.045]));return mergeGeometries(l)})();
const pineG=(()=>{const l=[],tr=(a,b,r)=>{const d=b.clone().sub(a),c=new THREE.CylinderGeometry(r*.7,r,d.length(),7);c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0,1,0),d.clone().normalize()));c.translate((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);l.push(col(flat(c),()=>[.16,.09,.06]))};
 tr(V(0,-.5,0),V(.2,4.2,.1),.2);tr(V(.2,4,.1),V(-1.1,5.6,.4),.1);tr(V(.2,4,.1),V(1.4,5.6,-.4),.1);
 for(const[x,y,z,R]of[[0,6.1,0,1.7],[-1.4,5.7,.5,1.25],[1.6,5.7,-.5,1.3],[.3,5.6,1.4,1.15],[-.2,5.75,-1.4,1.15]]){const g=new THREE.IcosahedronGeometry(R,2),p=g.attributes.position;for(let i=0;i<p.count;i++){const a=p.getX(i),b=p.getY(i),c=p.getZ(i),k=.82+.42*noise(a*2.6+x*9+20,b*2.6+c*2.1+20);p.setXYZ(i,a*k+x,b*k*.52+y,c*k+z)}g.computeVertexNormals();l.push(col(flat(g),(a,b)=>{const t=sm((b-y+.5));return[lerp(.03,.11,t),lerp(.065,.16,t),lerp(.03,.05,t)]}))}
 return mergeGeometries(l)})();
const grassG=(()=>{const a=[],r=rng(9);for(let i=0;i<13;i++){const t=r()*PI*2,x=(r()-.5)*.7,z=(r()-.5)*.7,h=.35+r()*.5,b=(r()-.5)*.5;a.push(x-cos(t)*.025,-.05,z-sin(t)*.025,x+cos(t)*.025,-.05,z+sin(t)*.025,x+b,h,z+(r()-.5)*.4)}const g=tri(a);const n=g.attributes.normal;for(let i=0;i<n.count;i++)n.setXYZ(i,0,1,0);return col(g,(x,y,z,i)=>i%3==2?[.85,.58,.22]:[.13,.15,.05])})();
const boxC=(w,h,d,x,y,z,c)=>col(flat(new THREE.BoxGeometry(w,h,d).translate(x,y,z)),()=>c);
const postG=boxC(.12,.95,.12,0,.3,0,[.5,.48,.46]),lampG=mergeGeometries([boxC(.13,7.4,.13,0,3.6,0,[.10,.11,.12]),boxC(2.1,.09,.1,1,7.25,0,[.10,.11,.12]),boxC(.3,.5,.3,0,.2,0,[.12,.12,.13])]),bulbG=new THREE.BoxGeometry(.72,.05,.2).translate(1.8,7.18,0);
const lit=o=>new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85,...o}),folM=lit({side:THREE.DoubleSide,roughness:.7}),lamM=new THREE.MeshStandardMaterial({color:0x332211,emissive:0xffb866,emissiveIntensity:3}),railM=new THREE.MeshStandardMaterial({color:0xb9b6b0,roughness:.38,metalness:.8,side:THREE.DoubleSide}),kerbM=new THREE.MeshStandardMaterial({color:0x8d857a,roughness:.9,side:THREE.DoubleSide});
const winT=canv(128,128,(x,w,h)=>{x.fillStyle='#000';x.fillRect(0,0,w,h);const r=rng(4);for(let i=0;i<3;i++)for(let j=0;j<2;j++){x.fillStyle=r()>.25?'#ffbf70':'#2a1a10';x.fillRect(14+i*38,18+j*54,22,32)}});winT.colorSpace=THREE.SRGBColorSpace;
const wallM=new THREE.MeshStandardMaterial({color:0xe6d9c6,roughness:.9,emissive:0xffffff,emissiveMap:winT,emissiveIntensity:1}),postM=lit(),roofM=new THREE.MeshStandardMaterial({color:0x8e3f28,roughness:.85});
const houseG=new THREE.BoxGeometry(1,1,1).translate(0,.5,0),roofG=new THREE.ConeGeometry(.80,.34,4).rotateY(PI/4).translate(0,1.17,0);
const beamM=new THREE.MeshBasicMaterial({color:0xffd9a0,transparent:true,opacity:.09,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false});
// ---- チャンク ----
const CL=200,NC=12,US=[-300,-170,-110,-80,-64,-54,-46,-39,-33,-28,-23,-19,-15.5,-12.5,-10.2,-8.62,-8.3,8.3,8.62,10.2,12.5,16,20,25,31,38,47,58,72,90,115,145,185,235,300,380,480,620,800,1050],chunks=new Map(),dum=new THREE.Object3D();
const grid=(rows,cols,f,uv,mat)=>{const p=[],t=[],ix=[];for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){p.push(...f(i,j));t.push(...uv(i,j));if(i<rows-1&&j<cols-1){const a=i*cols+j,b=a+cols;ix.push(a,a+1,b,b,a+1,b+1)}}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(t,2));g.setIndex(ix);g.computeVertexNormals();const m=new THREE.Mesh(g,mat);m.receiveShadow=true;return m};
function inst(G,geo,mat,arr,cast=true){if(!arr.length)return;const m=new THREE.InstancedMesh(geo,mat,arr.length);arr.forEach(([x,y,z,r,s,sy,sz],i)=>{dum.position.set(x,y,z);dum.rotation.set(0,r,0);dum.scale.set(s,sy??s,sz??s);dum.updateMatrix();m.setMatrixAt(i,dum.matrix)});m.castShadow=cast;m.receiveShadow=true;m.computeBoundingSphere();G.add(m)}
function mk(k){const G=new THREE.Group(),s0=k*CL,r=rng(k*7919+13),at=(u,s)=>[RX(s)+u*wid(s),ground(u,s),-(s-s0)];
 const R=26,nc=US.length,ter=grid(R,nc,(i,j)=>at(US[j],s0+i*8),(i,j)=>[US[j]/9,(i*8)/10],terM);
 const P=ter.geometry.attributes.position,N=ter.geometry.attributes.normal,c=new Float32Array(P.count*3);
 for(let i=0;i<R;i++)for(let j=0;j<nc;j++){const q=i*nc+j,u=US[j],s=s0+i*8,e=max(1,abs(u)*.03),w=wid(s),dx=(ground(u+e,s)-ground(u-e,s))/(2*e*w),ds=(ground(u-RD(s)*4/w,s+4)-ground(u+RD(s)*4/w,s-4))/8,n=V(-dx,1,ds).normalize();N.setXYZ(q,n.x,n.y,n.z);
  const y=P.getY(q),g=fbm(s/30+50,u/30+50),st=sm((.86-n.y)/.22);let a=[lerp(.20,.42,g),lerp(.19,.27,g),lerp(.07,.10,g)];if(u>120)a=[a[0]*.6,a[1]*.75,a[2]*.8];a=a.map((v,m)=>lerp(v,[.24,.155,.11][m]*(.7+g*.7),st));if(u<0){const b=sm((4.5-y)/3);a=a.map((v,m)=>lerp(v,[.52,.36,.23][m]*(y<.5?.6:1),b))}c.set(a,q*3)}
 ter.geometry.setAttribute('color',new THREE.BufferAttribute(c,3));G.add(ter);
 const n=51,rs=i=>s0+i*4,rd=grid(n,9,(i,j)=>{const s=rs(i),u=-HW+j*HW/4;return[RX(s)+u*wid(s),RY(s)-abs(u)*.012,-(s-s0)]},(i,j)=>[j/8,i*4/20],roadM);G.add(rd);
 const strip=(pts,mat)=>{const m=grid(n,pts.length,(i,j)=>{const s=rs(i);return[RX(s)+pts[j][0]*wid(s),RY(s)+pts[j][1],-(s-s0)]},(i,j)=>[j,i],mat);m.castShadow=true;G.add(m)};
 strip([[-8.95,.8],[-8.87,.74],[-8.95,.66],[-8.87,.56],[-8.95,.48]],railM);strip([[8.5,-.2],[8.55,.16],[8.85,.16],[8.9,-.3]],kerbM);
 // 波打ち際
 const sh=i=>{const s=rs(i);let u=-9;while(u>-110&&ground(u,s)>.15)u-=1.5;return u};const shr=Array.from({length:26},(_,i)=>sh(i*2));
 const fo=grid(26,7,(i,j)=>{const s=rs(i*2);return[RX(s)+(shr[i]+4-j*5)*wid(s),.12+(j<2?.25-.1*j:0),-(s-s0)]},(i,j)=>[1-j/6,s0%5000+i*8],foamM);G.add(fo);
 const posts=[],lamps=[],palms=[],pines=[],gr=[],hs=[];
 for(let s=5;s<CL;s+=10){const p=at(-9.05,s0+s);p[1]=RY(s0+s);posts.push([...p,0,1])}
 for(let s=50;s<CL;s+=100){const p=at(-9.7,s0+s);lamps.push([...p,-atan(RD(s0+s)),1])}
 const town=((k%9)+9)%9,isT=town>=2&&town<=4;
 for(let s=20;s<CL;s+=100)palms.push([...at(-17-r()*4,s0+s+r()*12),r()*6.3,.8+r()*.4]);
 for(let s=30;s<CL;s+=isT?45:65)palms.push([...at(17+r()*6,s0+s+r()*12),r()*6.3,.82+r()*.5]);
 for(let i=0;i<(isT?22:64);i++){const u=24+r()**1.5*320;pines.push([...at(u,s0+r()*CL),r()*6.3,.75+r()*.75])}
 for(let i=0;i<3;i++)pines.push([...at(-19-r()*9,s0+r()*CL),r()*6.3,.5+r()*.4]);
 for(let i=0;i<1100;i++){const L=r()<.42;gr.push([...at(L?-9.2-r()*9:9.1+r()**1.5*22,s0+r()*CL),r()*6.3,.6+r()*.9])}
 if(isT)for(let i=0;i<34;i++){const u=26+r()*150;hs.push([...at(u,s0+r()*CL),r()*.8-.4,7+r()*5,6+r()*5,7+r()*5]);hs[i][1]-=1.5}
 inst(G,postG,postM,posts);inst(G,lampG,folM,lamps);inst(G,bulbG,lamM,lamps,false);inst(G,palmG,folM,palms);inst(G,pineG,folM,pines);inst(G,grassG,folM,gr,false);inst(G,houseG,wallM,hs);inst(G,roofG,roofM,hs);
 if(((k%11)+11)%11==3){const p=at(-24,s0+100),L=new THREE.Group();L.position.set(p[0],p[1]-1,p[2]);const mW=new THREE.MeshStandardMaterial({color:0xf0e8dc,roughness:.6}),t=new THREE.Mesh(new THREE.CylinderGeometry(1.3,2.2,17,24).translate(0,8.5,0),mW),b=new THREE.Mesh(new THREE.CylinderGeometry(1.67,1.85,3.4,24).translate(0,8,0),roofM),top=new THREE.Mesh(new THREE.CylinderGeometry(1,1,1.8,16).translate(0,18,0),lamM),cap=new THREE.Mesh(new THREE.ConeGeometry(1.5,1.3,20).translate(0,19.5,0),roofM),ga=new THREE.Mesh(new THREE.CylinderGeometry(1.9,1.7,.3,24).translate(0,17,0),mW);[t,b,cap,ga].forEach(m=>m.castShadow=true);const bm=new THREE.Mesh(new THREE.CylinderGeometry(.5,9,130,20,1,true).translate(0,-65,0).rotateZ(PI/2),beamM);bm.position.y=18;L.add(t,b,top,cap,ga,bm);G.add(L);G.userData.beam=bm}
 scene.add(G);return G}
function chunksUp(s,all){const k0=floor(s/CL)-1;for(const[k,g]of chunks)if(k<k0||k>k0+NC){g.traverse(o=>{if(o.isInstancedMesh)o.dispose();else if(o.isMesh)o.geometry.dispose()});scene.remove(g);chunks.delete(k)}
 for(let k=k0;k<k0+NC;k++)if(!chunks.has(k)){chunks.set(k,mk(k));if(!all)break}
 chunks.forEach((g,k)=>{g.position.z=-(k*CL-s);if(g.userData.beam)g.userData.beam.rotation.y=U.uT.value*.7})}
// 遠景の島・ヨット・鳥
{const m=new THREE.MeshStandardMaterial({color:0x3c2f3a,roughness:1});for(const[x,z,w,h]of[[-2600,-2500,900,210],[-3300,-1500,700,150],[-1500,-3900,1300,330],[300,-4300,1700,480],[-4200,-3400,1100,260],[1700,-4000,1500,620]]){const g=new THREE.PlaneGeometry(2,2,70,24).rotateX(-PI/2),p=g.attributes.position;for(let i=0;i<p.count;i++){const a=p.getX(i),b=p.getZ(i),d=sm(1.02-sqrt(a*a+b*b));p.setXYZ(i,a*w,d*h*(.45+1.1*fbm(a*3+x,b*3+z+9000))-6,b*w*.6)}g.computeVertexNormals();const q=new THREE.Mesh(g,m);q.position.set(x,0,z);scene.add(q)}}
const boats=[];{const h=new THREE.MeshStandardMaterial({color:0xf2ece2,roughness:.4}),sl=new THREE.MeshStandardMaterial({color:0xfff2dc,roughness:.9,side:THREE.DoubleSide,emissive:0x5a2a12,emissiveIntensity:.5});for(let i=0;i<7;i++){const g=new THREE.Group(),b=new THREE.Mesh(new THREE.SphereGeometry(1,20,12,0,PI*2,PI/2,PI/2).scale(1.3,1.1,4.6),h);b.position.y=.9;g.add(b,new THREE.Mesh(tri([0,2,.2,0,12,.2,0,2,4.6]),sl),new THREE.Mesh(tri([0,2,-.3,0,10.5,-.2,0,1.7,-4.4]),sl),new THREE.Mesh(new THREE.CylinderGeometry(.07,.09,12,6).translate(0,6.5,0),h));g.userData={s:150+i*260,x:-190-ha(i,4)*620};g.rotation.y=ha(i,8)*6;g.scale.setScalar(1.2);scene.add(g);boats.push(g)}}
const birds=[];{const m=new THREE.MeshBasicMaterial({color:0x1c1018,side:THREE.DoubleSide});for(let i=0;i<16;i++){const g=new THREE.Group(),w=[-1,1].map(s=>{const q=new THREE.Mesh(tri([0,0,-.16,0,0,.18,s*.9,.12,.08]),m);g.add(q);return q});g.userData={w,p:i*.7};scene.add(g);birds.push(g)}}
// ---- 車両 ----
const gc=document.createElement('canvas');gc.width=512;gc.height=212;const gx=gc.getContext('2d'),gT=new THREE.CanvasTexture(gc);gT.colorSpace=THREE.SRGBColorSpace;
const mRT=new THREE.WebGLRenderTarget(512,128,{type:THREE.HalfFloatType}),mCam=new THREE.PerspectiveCamera(17,4,.5,1500);
const VH=[makeCar(gT,mRT.texture),makeBike(gT)];VH.forEach(v=>scene.add(v.root));
const glowT=canv(64,64,x=>{const g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'#fff');g.addColorStop(.2,'#ffffff80');g.addColorStop(1,'#fff0');x.fillStyle=g;x.fillRect(0,0,64,64)});
const spM=c=>new THREE.SpriteMaterial({map:glowT,color:c,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true,fog:false}),gH=spM(0xffdca8),gR=spM(0xff2a14);
const FREE=8; // 1人で走るときの車の数（対戦中は12台）
const LANE=[-5.25,-1.8,1.8,5.25],tr=[];for(let i=0;i<12;i++){const g=makeTraffic(i),{L,W,hy}=g.userData;for(const s of[-1,1]){const a=new THREE.Sprite(gH);a.position.set(s*W*.7,hy,-L/2-.1);a.scale.setScalar(1.3);const b=new THREE.Sprite(gR);b.position.set(s*W*.68,hy+.12,L/2+.1);b.scale.setScalar(.8);g.add(a,b)}scene.add(g);const lane=i%4;tr.push({g,L,W,lane,dir:lane<2?1:-1,s:110+i*125,v:17+ha(i,1)*9,sp:17+ha(i,1)*9})}
// ---- ポストエフェクト ----
const comp=new EffectComposer(renderer,new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:4}));comp.addPass(new RenderPass(scene,cam));comp.addPass(new ShaderPass({uniforms:{tDiffuse:{value:null}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform sampler2D tDiffuse;varying vec2 u;void main(){vec3 c=texture2D(tDiffuse,u).rgb;if(!(c.r+c.g+c.b<1e5))c=vec3(0.);gl_FragColor=vec4(clamp(c,0.,6.),1.);}'}));
const bloom=new UnrealBloomPass(new THREE.Vector2(256,256),.30,.75,1.15);bloom.highPassUniforms.smoothWidth.value=.7;comp.addPass(bloom);
const grade=new ShaderPass({uniforms:{tDiffuse:{value:null},sp:{value:new THREE.Vector3()},spd:{value:0},t:{value:0}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:`uniform sampler2D tDiffuse;uniform vec3 sp;uniform float spd,t;varying vec2 u;float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
void main(){vec2 c=u-.5;float e=dot(c,c),j=h(floor(gl_FragCoord.xy));vec3 o=vec3(0.);for(int i=0;i<8;i++)o+=texture2D(tDiffuse,u-c*e*spd*.11*float(i)/8.).rgb;o/=8.;
if(sp.z>0.){vec2 d=(sp.xy-u)/22.;vec2 p=u+d*.5;vec3 r=vec3(0.);float w=1.;for(int i=0;i<22;i++){vec3 q=min(texture2D(tDiffuse,clamp(p,.002,.998)).rgb,6.);r+=max(q-.95,0.)*w;w*=.955;p+=d;}o+=r*.0035*sp.z*vec3(1.,.8,.6);
 vec2 g=.5-sp.xy;for(int i=1;i<5;i++){vec2 q=sp.xy+g*float(i)*.52;float L=length((u-q)*vec2(1.7,1.));o+=sp.z*.016*vec3(1.,.5+.1*float(i),.3+.15*float(i))*smoothstep(.02+.02*float(i),.0,L);}}
float l=dot(o,vec3(.25,.65,.1));o=mix(vec3(l),o,1.14);o*=1.-e*.85;o+=(j-.5)*.006;gl_FragColor=vec4(max(o,0.),1.);}`});comp.addPass(grade);comp.addPass(new OutputPass());
let pr=min(devicePixelRatio||1,1.75);function size(){const w=innerWidth,h=innerHeight;cam.aspect=w/h;cam.updateProjectionMatrix();renderer.setPixelRatio(pr);renderer.setSize(w,h,false);comp.setPixelRatio(pr);comp.setSize(w,h)}addEventListener('resize',size);
// ---- 状態 ----
const st={s:60,u:-1.8,psi:0,v:0,veh:0,view:0,tod:0,trip:0,on:false,steer:0,roll:0,hit:0,gear:1,rpm:.2,cy:0,pit:0,acc:0,sh:0},K={},stick={x:0}; // スティックは左右のみ、前後は画面のボタン
const sd=V(0,0,0);let wheelA=0;
function setTOD(i){st.tod=i;const p=TOD[i];sd.set(-.42,p.el,-1).normalize();U.uSun.value.copy(sd);for(const[a,b]of[['uTop','top'],['uMid','mid'],['uHor','hor'],['uGlow','glow'],['uLit','lit'],['uDark','dark'],['uSea','sea']])U[a].value.copy(p[b]);U.uStar.value=p.star;scene.fog.color.copy(p.fog);
 sun.color.copy(p.sun);sun.intensity=p.si;hemi.color.copy(p.mid).lerp(p.top,.3).multiplyScalar(1.6);hemi.groundColor.copy(p.fog).multiplyScalar(.5);hemi.intensity=p.amb*1.5;lamM.emissiveIntensity=p.lamp;wallM.emissiveIntensity=min(2.2,p.lamp*.25);hl.intensity=p.hl;beamM.opacity=i==3?0:.03+.05*min(1,p.lamp/9);gH.opacity=i==3?.1:.75;gR.opacity=i==3?.05:.5;
 const o=envRT;envRT=pm.fromScene(envS,0,.1,10);scene.environment=envRT.texture;scene.environmentIntensity=.85;o?.dispose();$('tod').textContent=p.n}
let mt;const say=t=>{const m=$('msg');m.textContent=t;m.style.opacity=1;clearTimeout(mt);mt=setTimeout(()=>m.style.opacity=0,1500)};
function vis(){VH.forEach((v,i)=>{v.root.visible=i==st.veh;const f=st.on&&st.view==1&&!st.dead&&!st.cele;v.ck.visible=f;v.cabin.visible=!f;if(v.cut)v.cut.value=f?1:0})}
// ---- 音 ----
let A=null;function audio(){if(A)return;try{const x=new(window.AudioContext||webkitAudioContext)(),o=x.createGain();o.gain.value=.5;o.connect(x.destination);const lp=x.createBiquadFilter();lp.type='lowpass';const eg=x.createGain();eg.gain.value=0;lp.connect(eg).connect(o);
 const os=[[.5,'sawtooth',.4],[1,'sawtooth',.3],[1.5,'square',.1],[2.01,'sawtooth',.14]].map(([m,t,g])=>{const a=x.createOscillator(),b=x.createGain();a.type=t;b.gain.value=g;a.connect(b).connect(lp);a.start();return[a,m]});
 const nb=x.createBuffer(1,x.sampleRate*2,x.sampleRate),d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;const ns=x.createBufferSource();ns.buffer=nb;ns.loop=true;const nf=x.createBiquadFilter();nf.type='bandpass';nf.Q.value=.5;const ng=x.createGain();ng.gain.value=0;ns.connect(nf).connect(ng).connect(o);ns.start();
 const mu=x.createGain();mu.gain.value=.16;const dl=x.createDelay(1);dl.delayTime.value=.42;const fb=x.createGain();fb.gain.value=.4;mu.connect(o);mu.connect(dl);dl.connect(fb).connect(dl);dl.connect(o);
 A={x,o,nb,lp,eg,os,nf,ng,mu,nx:x.currentTime+.3,b:0,m:false}}catch{A=null}}
const CH=[[50,57,61,64,69],[47,54,57,62,66],[43,50,54,59,66],[45,52,57,59,64]],mf=n=>440*2**((n-69)/12);
function note(f,t,d,g,ty){const a=A.x.createOscillator(),b=A.x.createGain();a.type=ty;a.frequency.value=f;b.gain.setValueAtTime(0,t);b.gain.linearRampToValueAtTime(g,t+min(.5,d*.2));b.gain.exponentialRampToValueAtTime(.001,t+d);a.connect(b).connect(A.mu);a.start(t);a.stop(t+d+.05)}
function sound(th){if(!A)return;const t=A.x.currentTime,b=st.veh;const f=(b?62:48)+st.rpm*(b?250:190);A.os.forEach(([o,m])=>o.frequency.setTargetAtTime(f*m,t,.04));A.lp.frequency.setTargetAtTime(280+st.rpm*1500+th*1100,t,.06);A.eg.gain.setTargetAtTime(.05+.07*th+.04*st.rpm,t,.06);A.nf.frequency.setTargetAtTime(300+st.v*14,t,.1);A.ng.gain.setTargetAtTime(abs(st.v)*.0028,t,.1);
 while(A.nx<t+.6){const c=CH[(A.b>>3)%4];if(A.b%8==0)c.forEach((n,i)=>note(mf(n),A.nx,4.6,i?.13:.26,'triangle'));if([0,2,3,5,6].includes(A.b%8))note(mf(c[1+(A.b*3+(A.b>>4))%4]+12),A.nx,1.2,.12,'sine');A.b++;A.nx+=.5}}
// ---- クラッシュ ----
const SP=170,spk=Array.from({length:SP},()=>({p:V(0,-99,0),v:V(0,0,0)})),spG=new THREE.BufferGeometry();spG.setAttribute('position',new THREE.BufferAttribute(new Float32Array(SP*3),3));
const spkM=new THREE.PointsMaterial({color:C(6,2.6,.7),size:.09,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}),spkO=new THREE.Points(spG,spkM);spkO.frustumCulled=false;spkO.visible=false;scene.add(spkO);
const smk=Array.from({length:16},()=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:0x2b2326,transparent:true,depthWrite:false,opacity:0}));s.visible=false;scene.add(s);return s});
let best=0;try{best=+localStorage.getItem('yunagi-best')||0}catch{}
const CRASH=false; // true に戻すと、ぶつかったら一発アウトになる
// ぶつかった音: 低い衝撃 + つぶれる音 + 金属の響き
function thud(p){if(!A)return;const t=A.x.currentTime,g=(v,d)=>{const e=A.x.createGain();e.gain.setValueAtTime(v,t);e.gain.exponentialRampToValueAtTime(.001,t+d);e.connect(A.o);return e};
 const n=A.x.createBufferSource(),f=A.x.createBiquadFilter();n.buffer=A.nb;f.type='lowpass';f.frequency.setValueAtTime(900+3200*p,t);f.frequency.exponentialRampToValueAtTime(160,t+.35);n.connect(f).connect(g(.35+.75*p,.45));n.start(t,Math.random());n.stop(t+.5);
 const o=A.x.createOscillator();o.frequency.setValueAtTime(120,t);o.frequency.exponentialRampToValueAtTime(38,t+.25);o.connect(g(.5+.5*p,.35));o.start(t);o.stop(t+.4);
 for(const[h,v]of[[317,.10],[562,.08],[941,.06],[1523,.04]]){const q=A.x.createOscillator();q.type='triangle';q.frequency.value=h*(.94+Math.random()*.12);q.connect(g(v*(.3+p),.25+.35*p));q.start(t);q.stop(t+.7)}}
// 火花と煙。その場に残るので、走るほど後ろへ流れる
let si=0,pi=0;const puff=smk.map(()=>({t:9,x:0,y:0,z:0}));
function spark(n,x,y,z,dir,p){spkO.visible=true;for(let i=0;i<n;i++){const q=spk[si++%SP];q.life=.45+Math.random()*.6;q.p.set(x+(Math.random()-.5)*.5,y+(Math.random()-.5)*.4,z+(Math.random()-.5)*.8);q.v.set(dir*(Math.random()*6-1)*(.4+p)+(Math.random()-.5)*4,1+Math.random()*6*(.4+p),-min(st.v,17)*(.55+Math.random()*.5)+(Math.random()-.5)*5)}}
function fx(dt){if(st.dead)return;const mv=st.v*dt;if(spkO.visible){let on=false;const a=spG.attributes.position;spk.forEach((q,i)=>{if(!(q.life>0)){a.setXYZ(i,0,-999,0);return}on=true;q.life-=dt;q.v.y-=15*dt;q.p.addScaledVector(q.v,dt);q.p.z+=mv;if(q.p.y<.03){q.p.y=.03;q.v.y*=-.4;q.v.x*=.7;q.v.z*=.8}a.setXYZ(i,P.x+q.p.x,P.y+q.p.y,q.p.z)});a.needsUpdate=true;spkM.opacity=1;spkO.visible=on}
 puff.forEach((q,i)=>{const s=smk[i];if(q.t>1){s.visible=false;return}q.t+=dt*1.1;q.z+=mv*.8;q.y+=dt*1.3;s.visible=true;s.position.set(P.x+q.x,P.y+q.y,q.z);s.scale.setScalar(.8+q.t*3.4);s.material.opacity=.38*max(0,1-q.t)})}
function bump(p,side,x,z,t){p=clamp(p,0,1);if(st.cd>0||p<.06)return;st.cd=.4;thud(p);st.hit=max(st.hit,.25+.85*p);st.hs=.05+.11*p;st.jolt={p,t:0,side};
 spark(25+70*p|0,x,.55,z,side,p);for(let i=0;i<2+4*p;i++)Object.assign(puff[pi++%puff.length],{t:0,x:x+(Math.random()-.5)*.8,y:.4+Math.random()*.5,z:z+(Math.random()-.5)});
 if(t)t.kick={p,t:0,side:-side};try{navigator.vibrate?.(30+90*p|0)}catch{}}
function die(why,side){if(!CRASH)return;if(st.dead||!st.on||st.safe>0)return;st.dead=1;st.dt=0;st.side=side;st.hit=1.6;st.v0=st.v;for(const k in K)K[k]=0;
 spk.forEach(q=>{q.p.set(0,.5,-1);q.v.set((Math.random()-.5)*13,Math.random()*8,-Math.random()*(5+st.v*.35))});spkO.visible=true;smk.forEach(s=>s.visible=true);
 if(net.racing)net.crash();
 const nb=!net.racing&&st.trip>best;if(nb){best=st.trip;try{localStorage.setItem('yunagi-best',best)}catch{}}
 $('why').textContent=why;$('dist').textContent=(st.trip/1000).toFixed(2)+' km';$('best').textContent=nb?'自己ベスト更新!':'自己ベスト '+(best/1000).toFixed(2)+' km';
 if(!net.racing)document.body.classList.add('dead');vis();first=true;
 if(A){const t=A.x.currentTime,n=A.x.createBufferSource(),f=A.x.createBiquadFilter(),g=A.x.createGain();n.buffer=A.nb;f.type='lowpass';f.frequency.setValueAtTime(5000,t);f.frequency.exponentialRampToValueAtTime(120,t+1.1);g.gain.setValueAtTime(1.1,t);g.gain.exponentialRampToValueAtTime(.001,t+1.3);n.connect(f).connect(g).connect(A.o);n.start(t);n.stop(t+1.4)}}
function retry(){if(net.racing||!st.dead||st.dt<1)return;revive()}
function revive(){cfM.visible=false;document.body.classList.remove('goal');Object.assign(st,{dead:0,cele:0,jolt:null,hs:0,cd:0,dt:0,safe:2.5,u:-1.8,psi:0,v:0,roll:0,steer:0,hit:0,acc:0,trip:0});
 for(const t of tr)if(!net.racing&&abs(t.s-st.s)<90)t.s+=t.dir>0?1000:-120;
 spkO.visible=false;smk.forEach(s=>s.visible=false);VH[1].cabin.position.set(0,0,0);VH[1].cabin.rotation.set(0,0,0);document.body.classList.remove('dead');vis();first=true;document.activeElement?.blur()}
$('again').onclick=retry;
function wreck(dt){st.dt+=dt;const t=st.dt,k=min(1,st.v0/45),c=VH[st.veh],e=1-exp(-t*1.9),q=st.side;
 if(st.veh){VH[1].root.rotation.y+=q*e*k*2.6;VH[1].lean.rotation.z=-q*1.38*sm(t*2.6);VH[1].lean.position.y=.18*sm(t*2.6);
  const r=c.cabin;r.position.set(-q*.3*e,max(-.55*sm(t*2),sin(min(PI,t*2.6))*1.1*k),-e*(1.5+k*5));r.rotation.x=-e*k*4.4}
 else{const h=max(0,sin(min(PI,t*2.7)))*1.5*k+max(0,sin(clamp((t-1.16)*4,0,PI)))*.35*k;c.root.position.y+=h;c.root.rotation.y+=q*e*k*3.4;c.root.rotation.z+=q*sin(min(PI,t*2.2))*.75*k;c.root.rotation.x+=sin(min(PI,t*2.7))*.3*k}
 const a=spG.attributes.position;spk.forEach((s,i)=>{s.v.y-=14*dt;s.p.addScaledVector(s.v,dt);if(s.p.y<.03){s.p.y=.03;s.v.y*=-.4;s.v.x*=.7;s.v.z*=.7}a.setXYZ(i,s.p.x+P.x,s.p.y+P.y,s.p.z)});a.needsUpdate=true;spkM.opacity=max(0,1-t/1.6);
 smk.forEach((s,i)=>{const w=(t*.45+i/16)%1;s.position.set(P.x+sin(i*5)*.5*(1+w),P.y+.6+w*4.2,-.8+cos(i*3)*.5);s.scale.setScalar(1+w*3.6);s.material.opacity=.42*sin(PI*w)*min(1,t*1.5)})}
// ---- ゴールの演出 ----
const CF=240,cfM=new THREE.InstancedMesh(new THREE.PlaneGeometry(.17,.10),new THREE.MeshBasicMaterial({side:THREE.DoubleSide,fog:false}),CF),cf=Array.from({length:CF},()=>({p:V(0,0,0),v:V(0,0,0),a:0,b:0,w:0}));
cfM.frustumCulled=false;cfM.visible=false;scene.add(cfM);{const c=new THREE.Color(),L=[0xffd23f,0xe8404a,0x4db8ff,0xfff1dc,0x6fd08a,0xff8a3c];for(let i=0;i<CF;i++)cfM.setColorAt(i,c.set(L[i%6]))}
function goal(rank,sec){st.cele=.001;vis();$('grank').textContent=`${rank}位 ${sec.toFixed(2)} 秒`;document.body.classList.add('goal');cfM.visible=true;
 cf.forEach((q,i)=>{const s=i%2?1:-1,r=Math.random;q.p.set(s*(3.6+r()*.5),.6,(r()-.5)*5);q.v.set(-s*(1+r()*5),7+r()*7,(r()-.5)*5);q.a=r()*6;q.b=r()*6;q.w=2+r()*3});
 if(A&&!A.m){const t0=A.x.currentTime+.03,n=(m,t,d,g)=>{for(const[ty,k,det]of[['triangle',1,0],['sawtooth',.28,4]]){const o=A.x.createOscillator(),e=A.x.createGain(),f=A.x.createBiquadFilter();o.type=ty;o.frequency.value=mf(m);o.detune.value=det;f.type='lowpass';f.frequency.value=2600;e.gain.setValueAtTime(0,t0+t);e.gain.linearRampToValueAtTime(g*k,t0+t+.02);e.gain.exponentialRampToValueAtTime(.001,t0+t+d);o.connect(f).connect(e).connect(A.o);o.start(t0+t);o.stop(t0+t+d+.05)}};
  [[62,0],[66,.13],[69,.26],[74,.39],[71,.62],[76,.75]].forEach(([m,t])=>n(m,t,.3,.3));[62,69,74,78,81].forEach(m=>n(m,.98,2.4,.2))}}
function confetti(dt){if(!cfM.visible)return;const t=st.cele;cf.forEach((q,i)=>{const d=exp(-dt*1.5);q.v.x*=d;q.v.z*=d;q.v.y=max(-1.5,q.v.y-9*dt);q.p.addScaledVector(q.v,dt);q.p.x+=sin(t*q.w+q.a)*.5*dt;q.a+=dt*q.w;q.b+=dt*q.w*.7;
  if(q.p.y<.02){if(t<9){q.p.set((Math.random()-.5)*13,6+Math.random()*3,(Math.random()-.5)*13);q.v.set(0,-1.2,0)}else q.p.y=-50}
  dum.position.set(P.x+q.p.x,P.y+q.p.y,q.p.z);dum.rotation.set(q.a,q.b,0);dum.scale.setScalar(1);dum.updateMatrix();cfM.setMatrixAt(i,dum.matrix)});cfM.instanceMatrix.needsUpdate=true}
// ---- 入力 ----
function act(c){if(net.racing&&(c=='KeyV'||c=='KeyR'))return;if(st.dead){if(c=='KeyR')retry();else if(c!='KeyM')return}
 if(c=='KeyV'){st.veh^=1;vis();say(VH[st.veh].name)}else if(c=='KeyC'){st.view^=1;vis();say(st.view?'ドライバー視点':'後ろからの視点')}else if(c=='KeyT'){setTOD((st.tod+1)%4);say(TOD[st.tod].n)}else if(c=='KeyM'&&A){A.m=!A.m;A.o.gain.value=A.m?0:.5;say(A.m?'音 オフ':'音 オン')}else if(c=='KeyR'){st.u=-1.8;st.psi=0;st.v=min(st.v,15)}}
function go(v){st.veh=v;st.on=true;st.s+=0;document.body.classList.add('on');vis();audio();A?.x.resume();document.activeElement?.blur()}
$('goCar').onclick=()=>go(0);$('goBike').onclick=()=>go(1);
addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey)return;if(net.open)return;if(!st.on){if(e.code=='Enter'&&document.activeElement.tagName!='BUTTON')go(st.veh);return}if(/Arrow|Space/.test(e.code))e.preventDefault();if(st.dead&&e.code=='Enter'){e.preventDefault();if(!e.repeat)retry();return}if(!e.repeat)act(e.code);K[e.code]=1});
addEventListener('keyup',e=>K[e.code]=0);addEventListener('blur',()=>{for(const k in K)K[k]=0;stickEnd();document.querySelectorAll('[data-h]').forEach(b=>b.classList.remove('hold'))});
document.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{act(b.dataset.t);b.blur()});
// スティック: 左側のどこかを押すと、その場所を中心に左右へ倒せる（指・マウス両対応）
const pad=$('pad'),base=$('stick'),knob=$('knob');let sid=null,ox=0,oy=0;
function stickEnd(){sid=null;stick.x=0;base.classList.remove('hold');base.style.transform=knob.style.transform=''}
function stickMove(e){const R=base.offsetWidth*.275,d=clamp((e.clientX-ox)/R,-1,1),m=abs(d);stick.x=m<.14?0:Math.sign(d)*(m-.14)/.86;knob.style.transform=`translateX(${d*R}px)`}
pad.onpointerdown=e=>{if(sid!=null||e.button)return;e.preventDefault();sid=e.pointerId;try{pad.setPointerCapture(sid)}catch{}const b=base.getBoundingClientRect(),h=b.width/2,hy=b.height/2,p=pad.getBoundingClientRect();ox=clamp(e.clientX,p.left+h+6,max(p.left+h+6,p.right-h*.5));oy=clamp(e.clientY,p.top+hy,p.bottom-hy*.8);base.style.transform=`translate(${ox-b.left-h}px,${oy-b.top-hy}px)`;base.classList.add('hold');stickMove(e)};
pad.onpointermove=e=>{if(e.pointerId===sid)stickMove(e)};pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{if(e.pointerId===sid)stickEnd()};pad.oncontextmenu=e=>e.preventDefault();
document.querySelectorAll('[data-h]').forEach(b=>{const s=v=>{K[b.dataset.h]=v;b.classList.toggle('hold',!!v)};b.onpointerdown=e=>{e.preventDefault();try{b.setPointerCapture(e.pointerId)}catch{}s(1)};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>s(0);b.oncontextmenu=e=>e.preventDefault()});
// ---- 更新 ----
const GR=[0,.17,.30,.44,.60,.78,1.02];
const SLIDE=7.5; // ハンドルを切った瞬間に横へ動く速さ(m/秒)。大きいほどクイック
function step(dt){const c=VH[st.veh];let th=K.ArrowUp||K.KeyW||K.BtnF?1:0,br=K.ArrowDown||K.KeyS||K.BtnB||K.Space?1:0,tg=(K.ArrowRight||K.KeyD?1:0)-(K.ArrowLeft||K.KeyA?1:0);
 if(stick.x)tg=clamp(tg+stick.x,-1,1);
 if(st.safe>0)st.safe-=dt;if(st.cd>0)st.cd-=dt;if(st.jolt&&(st.jolt.t+=dt)>1.2)st.jolt=null;if(st.dead){th=br=tg=0;st.v*=exp(-dt*1.7);st.psi*=exp(-dt*3)}if(net.lock){th=br=tg=0;st.psi*=exp(-dt*3);if(st.s<70)st.v=0}if(st.cele){st.cele+=dt;st.v*=exp(-dt*.75)}
 if(!st.on){th=0;tg=0;st.v=16;st.u=lerp(st.u,-1.8,dt)}
 st.steer=lerp(st.steer,tg,1-exp(-dt*(tg?18:24)));
 const rev=br&&st.v<=.2&&!K.Space&&!net.lock;let a=th*c.acc*(1-(max(0,st.v)/c.max)**1.7);if(rev)a=-5*br;else if(st.v<0)a+=br?0:4;else a-=br*21+(th||!st.on?0:.8+st.v*.022);st.br=br&&!rev;st.acc=lerp(st.acc,a,1-exp(-dt*6));
 {const v0=st.v;st.v=clamp(v0+a*dt,-8,c.max);if(!rev&&v0*st.v<0)st.v=0}
 const yr=st.steer*clamp(st.v/4,-1,1)*(2.2/(1+st.v*.024)),k=RDD(st.s)/wid(st.s)**3;
 st.psi+=(yr-k*st.v*.38)*dt;st.psi-=st.psi*(tg?.9:7)*dt*min(1,abs(st.v)/8);{const m=min(.75,27/max(1,abs(st.v)));st.psi=clamp(st.psi,-m,m)} // 速いほど角度を抑え、横すべりしすぎないようにする
 const ds=st.v*cos(st.psi)*dt/wid(st.s);st.s+=ds;st.u+=(st.v*sin(st.psi)+st.steer*SLIDE*min(1,abs(st.v)/8))*dt;if(st.on)st.trip+=st.v*dt;
 const lim=8.45-c.half;if(abs(st.u)>lim){const q=Math.sign(st.u);st.u=q*lim;if(st.psi*q>0){if(st.v*sin(abs(st.psi))>6)die('ガードレールに激突しました',q);if(st.psi*q>.05&&st.v>8){const p=st.v*st.psi*q/14;bump(p,-q,q*c.half,-1);if(!CRASH)st.v*=1-min(.45,p*.35)}if(st.v>12&&Math.random()<dt*40)spark(2,q*c.half,.6,-.6,-q,.2);st.psi*=-.25}st.v*=1-.35*dt}
 const f=st.v/c.max;let g=1;while(g<6&&f>GR[g])g++;if(g!=st.gear){if(g>st.gear||f<GR[g]-.02){st.gear=g;st.sh=1}}st.sh*=exp(-dt*9);const lo=GR[st.gear-1]*.72,rp=clamp((f-lo)/(GR[st.gear]-lo),0,1)*.86+.1;st.rpm=lerp(st.rpm,st.v<1?.12+th*.3:rp,1-exp(-dt*12));
 tr.forEach((t,ti)=>{if(net.racing)net.traffic(t,ti);else if(ti>=FREE){t.s=st.s-1e5;return}else{let sp=t.sp;for(const o of tr)if(o!=t&&o.lane==t.lane){const d=(o.s-t.s)*t.dir;if(d>0&&d<20+t.v*.5)sp=min(sp,o.v*.96)}
  const pd=(st.s-t.s)*t.dir;if(abs(st.u-LANE[t.lane])<1.9&&pd>0&&pd<16)sp=min(sp,max(0,t.dir>0?st.v*.95:0));t.v=lerp(t.v,sp,1-exp(-dt*2));t.s+=t.v*t.dir*dt/wid(t.s);
  }const r=t.s-st.s;if(!net.racing&&(r<-160||r>1150)){let n=r<0?1:0;if(!n&&t.dir>0&&st.v<t.v)n=2;let q=st.s+(n==2?-140:880+Math.random()*250);if(!tr.some(o=>o!=t&&o.lane==t.lane&&abs(o.s-q)<26)){t.s=q}}
  if(st.on&&!st.dead&&!(st.safe>0)&&abs(r)<t.L/2+(st.veh?1:2.2)&&abs(st.u-LANE[t.lane])<t.W+c.half-.12&&!(net.racing&&t.dir>0&&r<-t.L/2&&t.v>st.v)){if(CRASH&&net.racing&&t.dir<0)t.hold=t.s;const side=Math.sign(st.u-LANE[t.lane])||1;if(!CRASH){const rel=abs(st.v-t.v*t.dir);bump(rel/25,side,(LANE[t.lane]-st.u)*.5,clamp(-r*.5,-2.3,2.3),t);if(t.dir<0)st.v=min(st.v,6);else if(r>0)st.v=min(st.v,t.v*.75);else if(!net.racing)t.v=min(t.v,max(0,st.v)*.9);st.u+=side*min(.3,dt*9);st.psi=side*.05;return}
   die(t.dir>0?'車に衝突しました':'対向車に衝突しました',side);if(r<0){st.v*=.6;t.v*=.2}else if(t.dir>0){t.v=max(t.v,st.v*.4+5);st.v*=.35}else{st.v*=.06;t.v=0}st.psi=side*.12}})
 st.hit*=exp(-dt*4);wheelA-=st.v*dt/.34;
 st.roll=lerp(st.roll,st.steer*min(1,st.v/18)*(st.veh?.72:.03)+(st.veh?k*st.v*st.v*.035:0),1-exp(-dt*5));return th}
const P=V(0,0,0),E=new THREE.Euler(0,0,0,'YXZ'),Q=new THREE.Quaternion(),tmp=V(0,0,0),tg=V(0,0,0),sR=V(0,0,0),sU=V(0,0,0),sW=V(0,0,0);let camY=0,camD=0,first=true;
function place(dt){const s=st.s,c=VH[st.veh],yaw=atan(RD(s))+st.psi,t=U.uT.value;
 U.uOff.value=s;P.set(RX(s)+st.u*wid(s),RY(s)-abs(st.u)*.012,0);const pit=atan(RYD(s)/wid(s));
 VH.forEach(v=>{v.root.position.copy(P);v.root.rotation.set(pit-clamp(st.acc,-20,14)*(-.0012),-yaw,st.veh?0:st.roll,'YXZ')});VH[1].lean.rotation.z=-st.roll;
 if(st.jolt){const j=st.jolt,e=exp(-j.t*4.2)*j.p,w=sin(j.t*17);c.root.rotation.y-=j.side*w*e*.20;c.root.rotation.x-=sin(j.t*13)*e*.11;c.root.position.y+=abs(sin(j.t*10))*e*.16;if(st.veh)VH[1].lean.rotation.z-=j.side*w*e*.42;else c.root.rotation.z-=j.side*w*e*.13}
 c.wh.forEach(w=>{w.w.rotation.x=wheelA;w.st.rotation.y=w.front?-st.steer*.3/(1+st.v*.03):0});if(c.sw)c.sw.rotation.z=-st.steer*1.5;
 M.tail.emissiveIntensity=st.br?7:2.6;
 for(const o of tr){const w=wid(o.s),k=o.kick,e=k?exp(-k.t*2.4)*k.p:0;if(k&&(k.t+=dt)>2)o.kick=null;const u=LANE[o.lane]+(k?k.side*e*sin(min(PI*.5,k.t*9))*1.1:0);o.g.position.set(RX(o.s)+u*w,RY(o.s)-abs(u)*.012,-(o.s-s));o.g.rotation.set(atan(RYD(o.s))*o.dir,-atan(RD(o.s))+(o.dir<0?PI:0)+(k?sin(k.t*11)*e*.38*-k.side:0),k?sin(k.t*14)*e*.12:0,'YXZ')}
 if(st.dead)wreck(dt);else VH[1].lean.position.y=0;
 // カメラ
 const sk=st.hit*.25,jx=(noise(t*23,1)-.5)*sk,jy=(noise(t*27,9)-.5)*sk;c.root.updateMatrixWorld(true);const k=st.v/90;
 if(st.on&&st.view&&!st.dead&&!st.cele){const o=c.lean||c.root;cam.position.copy(c.eye);cam.position.x+=jx*.3;cam.position.y+=jy*.35;o.localToWorld(cam.position);E.set(pit-(st.veh?.16:.055),-yaw-st.steer*.05,c.lean?-st.roll*.85:st.roll,'YXZ');cam.quaternion.setFromEuler(E);cam.fov=(st.veh?66:58)+k*12;first=true}
 else{if(first){camY=yaw;first=false}camY+=(yaw-camY)*(1-exp(-dt*4.2));const dist=(st.veh?4.1:6.0)+k*.9+st.acc*.03,hh=st.veh?1.75:1.72;let cy=camY;const ce=st.cele?sm(st.cele/3.4):0;if(ce)cy+=ce*2.55+max(0,st.cele-3.4)*.06;
  if(!st.on){cy=yaw+PI*.80+sin(t*.12)*.35;const D=st.veh?4.2:6.6;tmp.set(P.x-sin(cy)*D,P.y+1.25,cos(cy)*D)}else tmp.set(P.x-sin(cy)*dist,P.y+hh,cos(cy)*dist);
  const cs=s-tmp.z;tmp.y=max(tmp.y,RY(cs)+(st.on?1.5:.7));cam.position.copy(tmp).add(tg.set(jx,jy,0));tg.set(P.x+(st.on?sin(cy)*9*(1-ce):0),P.y+(st.on?lerp(1.25+RYD(s)*9,1.3,ce):.75),st.on?-cos(cy)*9*(1-ce):0);cam.up.set(0,1,0);cam.lookAt(tg);if(st.on&&st.veh)cam.rotateZ(-st.roll*.16);if(!st.on)cam.rotateY(innerWidth>800?.12:0);cam.fov=(innerWidth<innerHeight?72:55)+k*20}
 cam.near=st.on&&st.view&&!st.dead&&!st.cele?.12:.6;cam.updateProjectionMatrix();cam.updateMatrixWorld();skyMesh.position.copy(cam.position);sea.position.set(cam.position.x,0,cam.position.z);
 const L=tmp.set(sd.x,max(abs(sd.y),.22),sd.z).normalize();sun.target.position.set(P.x+sin(yaw)*20,P.y,-cos(yaw)*20);
 {const tx=92/2048,r=sR.set(0,1,0).cross(L).normalize(),q=sU.copy(L).cross(r),w=sW.copy(sun.target.position);w.z-=s;const a=w.dot(r),b=w.dot(q);sun.target.position.addScaledVector(r,Math.round(a/tx)*tx-a).addScaledVector(q,Math.round(b/tx)*tx-b)}sun.position.copy(sun.target.position).addScaledVector(L,150);
 hl.position.set(P.x+sin(yaw)*2,P.y+.75,-cos(yaw)*2);hl.target.position.set(P.x+sin(yaw)*30,P.y+RYD(s)*30-.4,-cos(yaw)*30);
 boats.forEach((b,i)=>{const d=b.userData;if(d.s<s-200)d.s+=2000;b.position.set(d.x,sin(t*.9+i)*.12,-(d.s-s));b.rotation.z=sin(t*.7+i*2)*.05});
 birds.forEach((b,i)=>{const q=t*.13+i*.045+(i>7?2.2:0),R=26+i%5*5;b.position.set(P.x-52+cos(q)*R,P.y+15+sin(q*2+i)*3+i%4*1.6,-95+sin(q)*R);b.rotation.y=-q+PI;const f=sin(t*7+b.userData.p)*.55;b.userData.w[0].rotation.z=-f;b.userData.w[1].rotation.z=f});
 tg.copy(cam.position).addScaledVector(sd,1000).project(cam);const fw=cam.getWorldDirection(tmp).dot(sd);grade.uniforms.sp.value.set(tg.x*.5+.5,tg.y*.5+.5,st.tod==2?0:sm((fw-.55)/.3)*(st.tod==3?.12:1));grade.uniforms.spd.value=max(0,st.view?k*.6:k);grade.uniforms.t.value=t%10}
function gauge(){const x=gx,k=abs(st.v)*3.6|0;x.fillStyle='#08090c';x.fillRect(0,0,512,212);x.lineWidth=15;x.strokeStyle='#33262a';x.beginPath();x.arc(256,150,125,PI*1.02,PI*1.98);x.stroke();x.strokeStyle=st.rpm>.88?'#ff3a20':'#ffb347';x.beginPath();x.arc(256,150,125,PI*1.02,PI*(1.02+.96*st.rpm));x.stroke();x.textAlign='center';x.fillStyle='#fff3df';x.font='italic 800 92px "Saira Condensed",sans-serif';x.fillText(k,256,160);x.font='italic 600 26px "Saira Condensed",sans-serif';x.fillText('km/h',256,194);x.fillStyle='#ffd27a';x.font='italic 800 76px "Saira Condensed",sans-serif';x.fillText(st.v<-.3?'R':st.v<.5?'N':st.gear,62,130);x.font='italic 600 28px "Saira Condensed",sans-serif';x.fillText((st.trip/1000).toFixed(1)+' km',446,120);gT.needsUpdate=true}
function mirror(){const c=VH[0];mCam.position.set(P.x,P.y+1.35,0);mCam.rotation.set(0,-atan(RD(st.s))-st.psi+PI,0);mCam.updateMatrixWorld();c.root.visible=false;const sp=skyMesh.position.clone(),q=renderer.shadowMap.autoUpdate;renderer.shadowMap.autoUpdate=false;skyMesh.position.copy(mCam.position);renderer.setRenderTarget(mRT);renderer.render(scene,mCam);renderer.setRenderTarget(null);renderer.shadowMap.autoUpdate=q;skyMesh.position.copy(sp);c.root.visible=true}
let rs=false,last=0,fr=0,slow=0,n0=0;
function frame(now){requestAnimationFrame(frame);const raw=(now-last)/1000,dt=min(.05,raw);last=now;U.uT.value+=dt;if(rs){rs=false;size()}tick(dt);
 if(raw<.3){slow+=raw;if(++n0==70){const a=slow/70;if(a>.024&&pr>.7){pr=max(.7,pr*(a>.04?.62:.78));rs=true}slow=n0=0}}}
function tick(dt){fr++;net.frame(dt);if(st.dead&&st.dt<.45)dt*=.4;if(st.hs>0){st.hs-=dt;dt*=.22}const th=step(dt);chunksUp(st.s);place(dt);if(fr%3==0){gauge();if(st.on){$('v').textContent=abs(st.v)*3.6|0;$('bar').firstChild.style.width=st.rpm*100+'%';$('gear').textContent=st.v<-.3?'R':st.v<.5?'N':st.gear+'速';$('km').textContent=(st.trip/1000).toFixed(1)+' km'}}
 if(fr%2==0&&st.on&&st.view&&!st.dead&&!st.cele&&!st.veh)mirror();sound(th);confetti(dt);fx(dt);comp.render(dt)}
const net=createNet({st,tr,scene,RX,RY,RYD,RD,wid,makeCar,makeBike,gauge:gT,mirror:mRT.texture,vis,revive,say,goal,audio:()=>{audio();A?.x.resume()},jump:()=>{first=true;chunksUp(st.s,true)}});
function boot(d){if(d&&d.on)Object.assign(st,{s:d.s,u:d.u,trip:d.trip,veh:d.veh,view:d.view,tod:d.tod});tr.forEach(t=>t.s+=st.s);boats.forEach(b=>b.userData.s+=st.s);size();chunksUp(st.s,true);setTOD(st.tod);vis();if(d&&d.on){st.on=true;document.body.classList.add('on');vis();addEventListener('keydown',()=>{audio();A?.x.resume()},{once:true})}window.__ok=1;window.__g={goal,stick,scene,M,mats:{roadM,folM,terM,railM,wallM,foamM,kerbM},sun,comp,birds,boats,net,step,st,tr,retry,K,act,go,tick,setTOD,U};if(!window.__manual)requestAnimationFrame(t=>{last=t;frame(t)})}
window.claude?.hot?.snapshot(()=>({on:st.on&&!net.racing,s:st.s,u:st.u,trip:st.trip,veh:st.veh,view:st.view,tod:st.tod}));
window.claude?.hot?.ready?window.claude.hot.ready(boot):boot(window.claude?.hot?.data);
