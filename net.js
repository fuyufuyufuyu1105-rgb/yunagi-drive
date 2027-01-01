// オンライン対戦。位置や準備状態はすべて room の presence で共有する（保存はされない）。
import * as THREE from 'three';
export const START=60,LEN=5000,GOAL=START+LEN;
const $=i=>document.getElementById(i),{min,max,abs,ceil,floor,exp,atan}=Math,clamp=(x,a,b)=>min(b,max(a,x));
const num=(x,a,b,d=0)=>typeof x=='number'&&isFinite(x)?clamp(x,a,b):d,txt=(x,n)=>typeof x=='string'?x.replace(/[\p{C}]/gu,'').slice(0,n):'';
const COL=['#ff4a3d','#4db8ff','#ffd23f','#6fe08a'],U0=[-5.25,-1.8,1.8,5.25],now=()=>performance.now();
const hash=(a,b)=>{let h=Math.imul(a,374761393)+Math.imul(b,668265263)|0;h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296};
const store=(k,v)=>{try{return v===undefined?localStorage.getItem(k):localStorage.setItem(k,v)}catch{return null}};
export function createNet(x){
 const {st,tr,scene}=x,N={phase:'off',lock:false,racing:false};
 let room=null,ch=null,code='',me='',ready=false,veh=0,race=null,lastId='',sent=0,cache=new Map(),seen=new Map(),busy=false,off0=0;
 // ---- 相手の車 ----
 const tag=(name,c)=>{const v=document.createElement('canvas');v.width=512;v.height=96;const g=v.getContext('2d');g.font='900 52px "Zen Kaku Gothic New",sans-serif';g.textAlign='center';g.lineWidth=12;g.strokeStyle='#2a0a18';g.strokeText(name,256,62,490);g.fillStyle=c;g.fillText(name,256,62,490);const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(v),transparent:true,depthTest:false,fog:false}));s.scale.set(3.4,.64,1);s.position.y=2.25;s.renderOrder=20;return s};
 const drop=r=>{r.m.root.remove(r.tag);r.tag.material.map.dispose();r.tag.material.dispose();r.m.root.traverse(o=>o.geometry&&!o.isSprite&&o.geometry.dispose());scene.remove(r.m.root)};
 function rival(id,v,slot,name){const m=v?x.makeBike(x.gauge,parseInt(COL[slot].slice(1),16)):x.makeCar(x.gauge,x.mirror,parseInt(COL[slot].slice(1),16)),t=tag(name,COL[slot]);m.root.add(t);scene.add(m.root);return{m,tag:t,v,s:START,u:U0[slot],psi:0,roll:0,w:0}}
 // ゴールゲート
 const gate=new THREE.Group();{const c=document.createElement('canvas');c.width=1024;c.height=128;const g=c.getContext('2d');for(let i=0;i<32;i++)for(let j=0;j<4;j++){g.fillStyle=(i+j)%2?'#f4efe6':'#15131a';g.fillRect(i*32,j*32,32,32)}g.fillStyle='#c4161c';g.fillRect(300,0,424,128);g.fillStyle='#fff6e8';g.font='900 104px sans-serif';g.textAlign='center';g.fillText('GOAL',512,102);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const b=new THREE.Mesh(new THREE.BoxGeometry(18.6,2.3,.4),new THREE.MeshStandardMaterial({map:t,emissive:0xffffff,emissiveMap:t,emissiveIntensity:.35}));b.position.y=7;gate.add(b);for(const s of[-1,1]){const p=new THREE.Mesh(new THREE.BoxGeometry(.4,8.4,.4),new THREE.MeshStandardMaterial({color:0xc4161c,roughness:.5}));p.position.set(s*9.3,4,0);gate.add(p)}gate.visible=false;scene.add(gate)}
 // ---- 部屋 ----
 const status=t=>{$('nstat').textContent=t;if(t)$('net').scrollTop=0};
 const list=()=>ch?ch.peers().filter(p=>p.kind=='viewer'&&p.presence.c===code):[];
 const info=p=>{const q=p.presence,s=q.p||{};return{id:p.peer,name:txt(q.n,10)||'ゲスト',veh:q.veh?1:0,ph:txt(q.ph,8),ready:q.ready===true,go:q.go,rid:txt(q.rid,12),s:num(s.s,0,1e5,START),u:num(s.u,-9,9),psi:num(s.psi,-1,1),v:num(s.v,-10,100),roll:num(s.roll,-1,1),steer:num(s.t,-1,1),d:num(s.d,0,LEN),dead:q.dead===true,ft:q.ft==null?null:num(q.ft,0,36e5,null)}};
 const push=o=>ch?.presence(o).catch(e=>{if(['revoked','not_granted'].includes(e?.code))status('接続が切れました。ページを開き直してください。')});
 const basics=()=>({c:code,n:$('nname').value.trim().slice(0,10)||'ゲスト',veh,ph:N.phase=='lobby'?'lobby':'race',ready});
 const show=s=>{$('net').dataset.s=s;$('net').hidden=!s;N.open=!!s};
 N.start=()=>{show('enter');status('');$('nname').focus()};
 const pick=v=>{veh=v;st.veh=v;x.vis();document.querySelectorAll('[data-nv]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.nv==v))};
 const DENY='この画面からはオンライン対戦につながりません。公開リンクから開いただけの人や、ログインしていない人は対戦できません。ページの持ち主に、共有メニューからあなたを個別に招待してもらい、claude.aiにログインして開き直してください。';
 const SLOW='通信がつながりません。ネットの状態を確認して、ページを開き直してからもう一度試してください。';
 const isDeny=e=>['revoked','not_granted','not_permitted','capability_disabled','capability_removed'].includes(e?.code),wait=ms=>new Promise(r=>setTimeout(r,ms));
 // 接続には時間がかかることがあるので、ページを開いた時点で始めておく
 const pre=(async()=>{try{return await(window.claude?.use?window.claude.use('room'):null)}catch{return null}})();
 // 全員が同じ1つの room に入り、合言葉で仲間を見分ける（部屋が分かれて会えなくなるのを防ぐ）
 async function link(){const r=await Promise.race([pre,wait(25000).then(()=>'slow')]);if(r==='slow')throw{slow:1};if(!r)throw{code:'not_granted'};
  if(!r.connected())await new Promise((ok,ng)=>{let u,done=false;const end=(f,v)=>{if(done)return;done=true;queueMicrotask(()=>u?.());f(v)};u=r.onConnection(c=>c&&end(ok),e=>end(ng,e));setTimeout(()=>end(ng,{slow:1}),15000)});return r}
 async function enter(c,make,n=0){if(busy)return;busy=true;x.audio();store('yunagi-name',$('nname').value.trim());status('接続しています… 最大で30秒ほどかかります。');
  try{room=window.__p2p?await window.__p2p(c,make):await link();if(window.__p2p)room.onlost=()=>{leave();show('enter');status('相手との接続が切れました。もう一度部屋を作るか、入り直してください。')};code=c;ch=room;ready=false;N.phase='lobby';me='';dk='';await room.presence(basics());$('ncode').textContent=c;show('lobby');status('');draw()}
  catch(e){ch=null;N.phase='off';if(e?.taken&&n<5){busy=false;return enter(newCode(),true,n+1)}status(e?.missing?'その合言葉の部屋が見つかりません。数字と、相手が部屋を開いたままかを確認してください。':e?.full?'その部屋は満員です(4人まで)。':isDeny(e)?DENY:SLOW)}finally{busy=false}}
 const newCode=()=>String(1000+Math.random()*9000|0);
 function leave(){if(ch){push({c:null,n:null,veh:null,ph:null,ready:null,go:null,rid:null,p:null,dead:null,ft:null});ch.close?.()}ch=null;clearRace();N.phase='off';show('');home()}
 function home(){st.on=false;st.view=0;x.revive();document.body.classList.remove('on','race');x.vis()}
 function clearRace(){race=null;N.racing=N.lock=false;gate.visible=false;cache.forEach(drop);cache.clear();seen.clear();tr.forEach(t=>{delete t.hold;t.s=st.s+90+Math.random()*900})}
 const row=(a,b,c,k)=>{const l=document.createElement('li'),i=document.createElement('i'),p=document.createElement('b'),s=document.createElement('span');i.style.background=c;p.textContent=a;s.textContent=b;l.append(i,p,s);if(k)l.className=k;return l};
 let dk='';function draw(){const L=list().map(info).sort((a,b)=>a.id<b.id?-1:1),k=JSON.stringify(L.map(p=>[p.id,p.name,p.veh,p.ph,p.ready]))+ready;if(k==dk)return;dk=k;
  $('nlist').replaceChildren(...L.map((p,i)=>row(p.name+(p.id==me?'(あなた)':''),(p.veh?'バイク':'スーパーカー')+' ・ '+(i>3?'満員のため待機':p.ph!='lobby'?'レース中':p.ready?'準備OK':'準備中'),COL[i]||'#777')));
  $('nready').textContent=ready?'準備を取り消す':'準備OK';$('nready').classList.toggle('sel',ready);
  $('nwait').textContent=L.length<2?window.__p2p?'相手がこの合言葉で入るのを待っています。部屋を作った人は、この画面を閉じないでください。':'接続できました。相手がこの合言葉で入るのを待っています。相手が入れないときは、共有メニューから個別に招待してあるか確認してください。':L.some(p=>p.ph!='lobby')?'前のレースが終わるのを待っています。':'全員が準備OKになると始まります。'}
 // ---- レース ----
 function begin(g,at){lastId=g.id;race={id:g.id,at,rl:g.rl,seed:g.seed,dead:false,ft:null,host:g.rl[0]==me,over:false,names:{}};N.phase='race';ready=false;const slot=g.rl.indexOf(me);
  for(const p of list().map(info))if(race.rl.includes(p.id))race.names[p.id]={name:p.name,veh:p.veh,d:0,dead:false,ft:null,left:false};
  cache.forEach(drop);cache.clear();for(const id of race.rl){const q=race.names[id]??={name:'ゲスト',veh:0,d:0,dead:false,ft:null,left:false};if(id!=me)cache.set(id,rival(id,q.veh,race.rl.indexOf(id),q.name));seen.set(id,now())}
  tr.forEach(t=>delete t.hold);x.revive();Object.assign(st,{veh,s:START,u:U0[slot],on:true,v:0,safe:0,trip:0});x.jump();N.racing=N.lock=true;gate.visible=true;show('');document.body.classList.add('on','race');x.vis();
  $('track').replaceChildren(...race.rl.map((id,i)=>{const e=document.createElement('i');e.style.background=COL[i];if(id==me)e.className='me';return e}));push({...basics(),rid:race.id,dead:false,ft:null})}
 const T=()=>race?(now()-race.at)/1000:0;
 // 交通は時刻だけで決まるので、全員に同じ車が見える
 const VV=[16,21,-19,-23],SP=300;
 N.traffic=(t,i)=>{const l=i%4,sl=i>>2,b=k=>START+(l<2?110:260)+k*SP+hash(k+race.seed,l)*150,v=VV[l];t.lane=l;t.v=abs(v);if(t.hold!=null){t.s=t.hold;return}const w=st.s-130-START-(l<2?110:260)-v*max(0,T());let k=ceil(w/SP);k+=((sl-k)%3+3)%3;t.s=k<0?-1e5:b(k)+v*max(0,T())};
 N.crash=()=>{if(race){race.dead=true;race.me=now()}};
 function ranks(){const a=race.rl.map((id,i)=>({id,i,...race.names[id]}));return a.sort((p,q)=>{const o=r=>r.ft!=null?0:!(r.dead||r.left)?1:r.left?3:2;return o(p)-o(q)||(p.ft!=null?p.ft-q.ft:q.d-p.d)})}
 let rk='';function result(){const R=ranks(),w=R[0],win=w.id==me,fin=race.over,k=JSON.stringify(R.map(r=>[r.id,r.ft,r.dead,r.left,r.ft==null&&!r.dead?0:r.d|0]))+fin;if(k==rk)return;rk=k;
  $('nres').textContent=!fin?(race.dead?'クラッシュ!':'ゴール!'):win?'あなたの勝ち!':w.name+'の勝ち';
  $('nrank').replaceChildren(...R.map((r,n)=>row(`${n+1}位 ${r.name}`,r.ft!=null?(r.ft/1000).toFixed(2)+' 秒':r.left?'退出':r.dead?`クラッシュ(${(r.d/1000).toFixed(2)} km)`:fin?'生き残り':'走行中',COL[r.i],r.id==me?'me':'')))}
 function settle(){const n=race.names,A=race.rl.map(i=>n[i]),alive=A.filter(r=>!r.dead&&!r.left);
  if(!race.over&&(A.every(r=>r.dead||r.left||r.ft!=null)||alive.length==1)){race.over=true;if(!race.dead)st.safe=1e9;race.shown??=now()+(race.dead?1500:900)}
  if((race.dead||race.ft!=null)&&!race.shown)race.shown=now()+1700;
  if(race.shown&&now()>race.shown){if(!N.open)show('result');result()}}
 // ---- 毎フレーム ----
 N.frame=dt=>{if(!ch)return;const P=list();me=P.find(p=>p.sameTab)?.peer||me;
  if(N.phase=='lobby'){draw();const L=P.map(info).sort((a,b)=>a.id<b.id?-1:1).slice(0,4);
   if(ready&&me&&L.length>1&&L[0].id==me&&L.every(p=>p.ph=='lobby'&&p.ready)){off0+=dt;if(off0>.7){off0=0;const g={id:Math.random().toString(36).slice(2,10),rl:L.map(p=>p.id),seed:Math.random()*9999|0};begin(g,now()+4200);push({go:{...g,cd:4200}})}}else off0=0;
   if(ready)for(const p of L){const g=p.go;if(!g||typeof g!='object'||p.id==me||!Array.isArray(g.rl)||g.rl.length<2||g.rl.length>4||g.rl[0]!==p.id||!g.rl.includes(me)||new Set(g.rl).size!=g.rl.length)continue;const id=txt(g.id,12),cd=num(g.cd,-9e5,6000,-9e5);if(!id||id==lastId||cd<-2500)continue;begin({id,rl:g.rl,seed:num(g.seed,0,9999)|0},now()+cd);break}
   if(N.phase=='lobby')return}
  if(!race)return;const t=T(),by=new Map(P.map(p=>[p.peer,info(p)])),h=by.get(race.rl[0]);
  if(!race.host&&t<0&&h?.go&&h.go.id===race.id)race.at=min(race.at,now()+num(h.go.cd,-9e5,6000,6000));
  const c=t<0?ceil(-t):0,cn=t<0?(c<=3?String(c):'READY'):t<.9?'GO!':'';if($('cd').textContent!=cn)$('cd').textContent=cn;N.lock=t<0||race.ft!=null||race.over;
  const mine=race.names[me];if(mine){if(!race.dead&&race.ft==null)mine.d=clamp(st.s-START,0,LEN);mine.dead=race.dead;if(!race.dead&&!race.over&&race.ft==null&&st.s>=GOAL){race.ft=mine.ft=max(0,t*1000);st.safe=1e9;race.shown=now()+4600;x.goal(ranks().findIndex(r=>r.id==me)+1,race.ft/1000)}}
  for(const[id,r]of cache){const p=by.get(id),q=race.names[id];if(p)seen.set(id,now());const gone=now()-seen.get(id)>4000||(p&&p.rid!=race.id&&t>2&&q.d>0);
   if(gone&&q.ft==null&&!q.dead)q.left=true;
   if(p&&p.rid==race.id){if(r.ls!==p.s||r.lv!==p.v){r.ls=p.s;r.lv=p.v;r.at=now()}q.d=p.ft!=null?LEN:p.d;q.dead=p.dead;q.ft=p.ft;if(!q.left||p)q.left=false;
    const tg=p.s+p.v/x.wid(p.s)*min(.6,(now()-r.at)/1000),k=1-exp(-dt*9);r.s+=p.v*dt/x.wid(r.s);r.s=abs(tg-r.s)>40?tg:r.s+(tg-r.s)*k;r.u+=(p.u-r.u)*k;r.psi+=(p.psi-r.psi)*k;r.roll+=(p.roll-r.roll)*k;r.steer=p.steer;r.v=p.v}
   const g=r.m.root,w=x.wid(r.s),d=r.s-st.s;g.visible=!q.left&&d>-160&&d<1500;if(!g.visible)continue;r.w-=(r.v||0)*dt/.34;r.cr=q.dead?min(1,(r.cr||0)+dt*2):0;
   g.position.set(x.RX(r.s)+r.u*w,x.RY(r.s)-abs(r.u)*.012,-d);g.rotation.set(atan(x.RYD(r.s)/w),-atan(x.RD(r.s))-r.psi+r.cr*(r.v?2.4:2.4),r.v===undefined||r.m.lean?0:r.roll,'YXZ');if(r.m.lean)r.m.lean.rotation.z=r.cr?-1.38*r.cr:-r.roll;
   r.m.wh.forEach(q=>{q.w.rotation.x=r.w;q.st.rotation.y=q.front?-(r.steer||0)*.2:0});const z=clamp(abs(d)/9,1,14);r.tag.scale.set(3.4*z*.55,.64*z*.55,1);r.tag.position.y=1.75+.35*z}
  gate.position.set(x.RX(GOAL),x.RY(GOAL),-(GOAL-st.s));gate.rotation.y=-atan(x.RD(GOAL));gate.visible=GOAL-st.s<1800&&st.s-GOAL<60;
  const R=ranks(),pos=R.findIndex(r=>r.id==me)+1;$('rank').textContent=`${pos}位`;$('left').textContent=`ゴールまで ${(max(0,GOAL-st.s)/1000).toFixed(2)} km`;race.rl.forEach((id,i)=>{const e=$('track').children[i];if(e){e.style.left=race.names[id].d/LEN*100+'%';e.style.opacity=race.names[id].dead||race.names[id].left?.35:1}});
  settle();
  if(now()-sent>50){sent=now();const f=(v,n)=>+v.toFixed(n),o={p:{s:f(st.s,2),u:f(st.u,2),psi:f(st.psi,3),v:f(st.v,2),roll:f(st.roll,2),t:f(st.steer,2),d:f(mine?.d??0,1)},dead:race.dead,ft:race.ft==null?null:Math.round(race.ft)};if(race.host)o.go={id:race.id,rl:race.rl,seed:race.seed,cd:Math.round(race.at-now())};push(o)}};
 // ---- 操作 ----
 $('nname').value=store('yunagi-name')||'';
 $('goNet').onclick=N.start;document.querySelectorAll('[data-nv]').forEach(b=>b.onclick=()=>pick(+b.dataset.nv));
 $('nmake').onclick=()=>enter(newCode(),true);
 $('njoin').onsubmit=e=>{e.preventDefault();const c=$('nin').value.normalize('NFKC').replace(/\D/g,'');if(c.length!=4){status('合言葉は4けたの数字です。');return}enter(c)};
 $('nback').onclick=()=>{show('');status('')};$('nready').onclick=()=>{ready=!ready;x.audio();push(basics());draw()};$('nleave').onclick=$('nquit').onclick=leave;
 $('nagain').onclick=()=>{clearRace();home();N.phase='lobby';ready=true;dk=rk='';push({...basics(),go:null,rid:null,p:null,dead:false,ft:null});show('lobby');draw()};
 setInterval(()=>{if(document.hidden)N.frame(.25)},250);
 pick(0);N.dbg=()=>({phase:N.phase,race,me,ready,t:T()});return N}
