// Only included in the hall build. No access token, room credential or
// standalone server address is passed into this frame.
window.DeepwildHall=(()=>{
 const mode=new URLSearchParams(location.hash.slice(1));
 const duo=mode.get('mode')==='duo';
 const slot='deepwild.hall.1.'+(mode.get('slot')||'guest');
 const send=(type,action)=>parent.postMessage({source:'deepwild',type,action},location.origin);
 let lastTick=-1,latest=null,reading=false;
 async function drain(){
  if(reading)return;
  reading=true;
  try{
   while(latest){
    const frame=latest;latest=null;
    if(frame.tick<lastTick)continue;
    let state={picks:frame.picks,seed:frame.seed,hard:frame.hard};
    if(frame.packet){
     const raw=atob(frame.packet);
     const bytes=new Uint8Array(raw.length);
     for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
     const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
     state=await new Response(stream).json()
    }
    lastTick=frame.tick;
    Coop.fromHall(frame,state)
   }
  }catch(e){
   console.error('Failed to decode room frame',e);
   send('failed')
  }finally{reading=false}
 }
 window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==parent||event.data?.source!=='game-hall')return;
  const {type,frame,theme}=event.data;
  if(type==='frame'&&duo){
   latest=frame;drain()
  }else if(type==='error')Coop.hallError(event.data.message);
  else if(type==='theme'){
   const root=document.documentElement;
   root.style.setProperty('--teal',theme.accent);
   root.style.setProperty('--line',theme.edge);
   root.style.setProperty('--dark',theme.scene)
  }
 });
 function start(){
  if(duo){$('title').hidden=true;send('ready');return}
  if(readSave())resumeGame();else act('start');
  send('ready')
 }
 return {duo,slot,start,submit:action=>send('command',action),close:()=>send('close'),
  save:()=>page!=='run'||duo||s.dead||save()}
})();
