// アカウント不要のブラウザ間通信。部屋を作った人が中継役になる。
import {Peer} from 'peerjs';
const PRE='yunagi-drive-v1-',MAX=3;
window.__p2p=(code,make)=>new Promise((ok,ng)=>{
 const o=window.__peerOpts||{secure:true},peer=make?new Peer(PRE+code,o):new Peer(o),map=new Map(),conns=new Map();let mine={},up=false,done=false,closed=false,timer=0;
 const seen=new Map();addEventListener('pagehide',()=>peer.destroy());
 // 生存確認: 2秒ごとに合図を送り、12秒届かなければ切断とみなす
 const beat=setInterval(()=>{if(closed){clearInterval(beat);return}if(!done)return;const n=Date.now();conns.forEach((c,id)=>{if(c.open)c.send({hb:1});if(n-(seen.get(id)??(seen.set(id,n),n))>12000)make?c.bye?.():lost()})},2000);
 const good=d=>{try{return d&&typeof d=='object'&&!Array.isArray(d)&&JSON.stringify(d).length<4096}catch{return false}};
 const set=(p,d)=>map.set(p,Object.freeze({peer:p,by:null,isMe:p==peer.id,sameTab:p==peer.id,kind:'viewer',guest:false,presence:d}));
 const all=(m,skip)=>conns.forEach((c,id)=>{if(id!=skip&&c.open)c.send(m)});
 const flush=()=>{timer=0;all({p:peer.id,d:mine})};
 const end=e=>{if(done)return;done=true;clearTimeout(lim);if(e){closed=true;peer.destroy();ng(e)}else{up=true;ok(room)}};
 const lim=setTimeout(()=>end({slow:1}),25000);
 const room={connected:()=>up,peers:()=>[...map.values()],
  presence:async q=>{for(const k in q)q[k]===null?delete mine[k]:mine[k]=q[k];mine={...mine};set(peer.id,mine);timer||=setTimeout(flush,15)},
  close:()=>{closed=true;up=false;setTimeout(()=>peer.destroy(),150)},onlost:null};
 const lost=()=>{if(closed)return;closed=true;up=false;peer.destroy();room.onlost?.()};
 peer.on('error',e=>{if(done)return;end(e.type=='unavailable-id'?{taken:1}:e.type=='peer-unavailable'?{missing:1}:{slow:1})});
 peer.on('disconnected',()=>{if(!closed&&done)setTimeout(()=>{if(!closed&&!peer.destroyed&&peer.disconnected)peer.reconnect()},1500)});
 peer.on('open',()=>{set(peer.id,mine);if(make){end();return}if(done||conns.size)return;
  const c=peer.connect(PRE+code,{reliable:true,serialization:'json'});conns.set(c.peer,c);
  c.on('data',m=>{seen.set(c.peer,Date.now());if(!m||typeof m!='object')return;if(m.full)return end({full:1});if(m.hi)return end();if(typeof m.p!='string'||m.p==peer.id)return;if(m.bye)map.delete(m.p);else if(good(m.d))set(m.p,m.d)});
  c.on('close',()=>done?lost():end({slow:1}));c.on('error',()=>end({slow:1}))});
 if(make)peer.on('connection',c=>{c.on('open',()=>{if(conns.size>=MAX){c.send({full:1});setTimeout(()=>c.close(),500);return}
   conns.set(c.peer,c);c.send({hi:1});map.forEach((v,p)=>c.send({p,d:v.presence}));
   c.on('data',m=>{seen.set(c.peer,Date.now());if(!good(m?.d))return;set(c.peer,m.d);all({p:c.peer,d:m.d},c.peer)});
   const bye=()=>{if(conns.get(c.peer)!==c)return;conns.delete(c.peer);map.delete(c.peer);all({p:c.peer,bye:1});seen.delete(c.peer);c.close()};c.bye=bye;c.on('close',bye);c.on('error',bye);
   c.peerConnection?.addEventListener('connectionstatechange',()=>{if(c.peerConnection?.connectionState=='failed')c.close()})})})});
