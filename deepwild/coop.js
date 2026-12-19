// Independent views, one shared game clock and inventory. A poll carries an idempotent batch.
const Coop=(()=>{
 let session=null,info=null,waiting=[],batch=null,version=0,hosts=[],error='',busy=false,lastSignature='',lastNotice='';
 const hall=window.DeepwildHall;
 let dirtyPanel=false;
 let key='deepwild.seat.1';
 const offline=location.protocol==='file:';
 function saved(){try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
 function showError(msg){
  error=msg;
  if($('networkStatus'))$('networkStatus').textContent=msg;
  if(page==='run')tell(msg,4)
 }
 async function request(route,body){
  const response=await fetch('/api/'+route,{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(4500)});
  const data=await response.json();
  if(!response.ok)throw Object.assign(new Error(data.error),{status:response.status});
  return data
 }
 function leave(){
  if(hall)return hall.close();
  session=null;info=null;version++;batch=null;waiting=[];lastSignature='';lastNotice='';busy=false;
  showTitle()
 }
 function accept(data,actions=[]){
  info=data;session.seq=data.ack;
  const d=data.state,p=d.picks,signature=JSON.stringify([data.online,p,d.draft]);
  if(!d.s){
   if(panel!=='book'&&(panel!=='net'||lastSignature!==signature))openPanel('net');
   lastSignature=signature;
  }else{
   const first=page!=='run',moved=!first&&w.planet!==d.s.w.planet;
   s=d.s;
   if(!first&&!moved){Object.assign(w,s.w);s.w=w}else w=s.w;
   Geology.refreshAir(w,s.buildings);visible=new Set(d.visible);redrawMap=true;
   numbers=d.numbers;killCause=d.killCause;
   Colony.receive({...d,first:first||moved});
   if(first){
    page='run';panel='';keys={};chosen='pick';motes=[];clearInput();PeopleUI.reset();startUI()
   }
   if(moved){closePanel();ColonyUI.command('v-tool-dig');ColonyUI.focus()}
   ColonyUI.setRate(d.speed);
   if(d.panel&&panel!==d.panel)openPanel(d.panel);
   if(!d.panel&&(panel==='death'||panel==='victory'))closePanel();
   if(panel==='net'&&signature!==lastSignature)openPanel('net');
   if(panel==='orders')ColonyUI.refreshOrders();
   else if(actions.length&&['crew','bag'].includes(panel))openPanel(panel);
   if(!data.online.every(Boolean))tell('同伴暂离 · 等待重连，模拟已暂停',1);
   else if(d.message&&lastNotice!==d.message)tell(d.message,2);
   lastSignature=signature;lastNotice=d.message;
  }
  if(data.errors.length)showError(data.errors[0])
 }
 async function loop(run){
  if(!session||run!==version)return;
  const {code,token,seq}=session;
  if(!batch)batch={code,token,seq:seq+1,actions:waiting.splice(0,50)};
  try{
   let data=await request('sync',batch);
   if(run!==version)return;
   const sent=batch.actions;batch=null;
   if(error)showError('');
   accept(data,sent)
  }catch(e){
   if(run!==version)return;
   if(e.status===404||e.status===403){
    try{localStorage.removeItem(key)}catch{}
    leave();openPanel('net');showError(e.message);return
   }
   if(e.status===409){batch={code,token,seq:0,actions:[]}}
   showError(e.status?e.message:'连接中断 · 自动重试中')
  }
  if(run===version)setTimeout(()=>loop(run),waiting.length?15:error?750:100)
 }
 async function enter(route,body){
  if(busy||session)return;
  busy=true;error='';
  let v=++version;
  try{
   const link=await fetch('/api/info');hosts=(await link.json()).hosts;
   const data=await request(route,body);
   if(v!==version)return;
   session={code:data.code,token:data.token,seat:data.seat,seq:data.ack};
   try{localStorage.setItem(key,JSON.stringify(session))}catch{}
   accept(data);setTimeout(()=>loop(v),70)
  }catch(e){if(v!==version)return;showError(e.status?e.message:'请使用联机服务提供的地址');openPanel('net')}
  finally{busy=false}
 }
 function fromHall(frame,state){
  if(!hall?.duo)return;
  session={code:frame.roomCode,seat:frame.seat};
  if(error&&!frame.error)showError('');
  // An action can also broadcast a room update before the simulation runs.
  const refresh=dirtyPanel&&frame.tick>info?.ack;
  accept({state,ack:frame.tick,online:frame.online,errors:frame.error?[frame.error]:[]},refresh?[true]:[]);
  if(refresh)dirtyPanel=false
 }
 function panelBody(){
  if(hall?.duo&&session){
   const d=info.state,other=1-session.seat;
   return '<div id="networkStatus"></div><div id="netInfo">'+Expedition.worlds[d.s?.w.planet??d.seed%3].name+'　<strong>'+session.code+'</strong>　'+(session.seat?'二号':'一号')+'席 · '+(info.online[other]?'同伴在线':'同伴暂离')+'</div>'+
    (d.s?'<p>共用据点和物资，居民只接招募者的工单。每 15 秒自动保存，也可以点顶部的「保存据点」。退出探险后，原搭档都能在大厅的「双人存档」中继续。</p>'+row(button('back','继续经营')+button('export','导出为单人存档')):
    PeopleUI.starters(d.seed,d.picks,session.seat,d.draft,!info.online[other]))+
    button('net-leave','返回大厅房间','option wide')
  }
  if(offline)return '<p>双人模式需要一台电脑运行联机服务。同一网络的两台设备打开该电脑提供的游戏地址。</p><p>在游戏目录运行 <code>node server.cjs</code>，或双击「启动双人.command」。</p><p><a href="http://127.0.0.1:17860/" target="_blank">打开本机联机入口 ↗</a></p>';
  let body='<div id="networkStatus"></div>';
  if(!session){
   let last=saved();
   return body+'<p>两台设备打开同一局域网游戏地址。房主选择星球，另一人输入房间号加入。每人选择两名居民，共同管理一个据点。</p>'+
    button('net-create','创建双人房间','go wide')+row('<input id="joinCode" aria-label="房间号" maxlength="8" placeholder="8 位房间号" autocomplete="off">'+button('net-join','加入房间'))+
    (last?button('net-rejoin','重连上次房间','option wide'):'')+'<p>两人离线超过 30 分钟或服务关闭后，房间将清除。独立于本机单人存档。</p>'
  }
  const other=1-session.seat,d=info.state;
  const addr=hosts.filter(u=>/^http:\/\/[\w.:-]+$/.test(u)).join('　');
  return body+'<div id="netInfo">房间号　<strong>'+session.code+'</strong>　'+(session.seat?'二号':'一号')+'席 · '+(info.online[other]?'同伴在线':'等待同伴')+'<br>邀请同伴打开 '+addr+'</div>'+
   (d.s?'<p>双方共用时间、据点和物资，居民只接招募者的工单。各自移动视角。打开菜单时模拟继续，点击画面上方的暂停可让双方一起暂停。</p>'+row(button('back','继续经营')+button('export','导出为单人存档')):
    PeopleUI.starters(d.seed,d.picks,session.seat,d.draft))+
   button('net-leave','返回标题，暂时保留座位','option wide')
 }
 function act(op){
  if(op==='net-open'){error='';openPanel('net')}
  if(op==='net-create'){storedSeed=randomSeed();formHard=false;Orbit.start(true)}
  if(op==='net-join')enter('join',{code:$('joinCode').value.trim().toUpperCase()});
  if(op==='net-leave')leave();
  if(op==='net-rejoin'){const old=saved();if(old)enter('sync',{code:old.code,token:old.token,seq:0,actions:[]})}
 }
 function submit(action){
  if(hall?.duo){
   if(!info?.state.s&&!info?.online.every(Boolean))return showError('同伴暂离，请等同伴重连后再选人');
   dirtyPanel=true;
   return hall.submit(page==='run'?{...action,planet:w.planet}:action)
  }
  if(session){waiting.push(page==='run'?{...action,planet:w.planet}:action);return}
  const msg=Decisions.apply(action);
  if(msg)tell(msg);else save()
 }
 return {fromHall,hallError:showError,act,submit,panelBody,leave,create:(seed,hard)=>enter('create',{seed,hard}),get error(){return error},get live(){return !!session},get code(){return session?.code},get seat(){return session?.seat}}
})();
