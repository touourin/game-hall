// Selection and navigation are local. The simulation owns recruits and skills.
window.PeopleUI=(()=>{
 const tabs={profile:'居民档案',talents:'进阶技能',priority:'工作优先级',recruit:'招募'};
 const options={
  auto:['自动备货','采集、种植、养殖、烹饪、发电和研究'],
  mining:['自动采矿','开采附近已探明、安全可达的矿物'],
  assist:['队长协挖','规划时队长协助完成身边的开挖工单']
 };
 let tab,selected,editing,passing,scroll,focusOp,timer;
 function reset(){
  if(timer)clearInterval(timer);
  tab='profile';selected=0;editing='';passing=null;scroll={};focusOp='';timer=0
 }
 reset();
 const face=a=>`<canvas width="144" height="144" data-face="${Residents.art(a)}" aria-hidden="true"></canvas>`;
 const portrait=a=>`<span class="pu-orbit">${face(a)}</span>`;
 const btn=(op,title,cls='',attrs='')=>`<button type="button" class="${cls}" data-op="p-${op}" ${attrs}>${title}</button>`;
 const pressed=on=>`aria-pressed="${on}"`;
 const specialty=a=>`<span class="pu-job">${Residents.jobs[a.specialty]} +25%</span>`;
 const badge=a=>Residents.legendary(a)?'<span class="pu-legendary-label">★ 传说</span>':
  Residents.rare(a)?'<span class="pu-rare-label">✦ 稀有</span>':'';
 function odds(duo){
  const {rare,legendary}=Residents.recruitRates(!duo);
  return `稀有 <b class="pu-purple">${rare}%</b>、传说 <b>${legendary}%</b>`
 }
 const ownership=()=>Coop.live?'<b>谁招募的居民，只接谁下的工单。</b>':'';
 const learned=a=>a.talents??[];
 function signature(a,detail=false){
  const {name,desc}=Residents.signature(a);
  return `<span class="pu-signature"><b>${detail?'固有技 · ':''}${name}</b> ${desc}</span>`
 }
 function offer(a,starter,mine,other,lock){
  const [trait,line,effect]=Residents.traits[a.trait],name=Residents.nameOf(a);
  const body=`${portrait(a)}<span class="pu-bio"><strong>${name}</strong>${specialty(a)}${badge(a)}</span>
   <span class="pu-feature"><b>${trait}</b>${starter?'':`<span>${line}</span>`}<small>${effect}</small></span>
   ${signature(a)}`;
  const cls='pu-offer'+(Residents.legendary(a)?' pu-legendary':Residents.rare(a)?' pu-rare':'');
  if(starter)return `<button type="button" class="${cls} pu-starter" data-op="pick-${a.look}" ${pressed(mine)} ${other||lock?'disabled':''}>
   ${body}${mine||other?`<span class="pu-picked">${other?'同伴已选':'✓ 已选'}</span>`:''}</button>`;
  return `<article class="${cls}">${body}${btn('recruit-'+a.look,'招募'+name,'pu-invite',lock?'disabled':'')}</article>`
 }
 function starters(seed,picks,seat,d=Residents.draft(seed,picks,seat===undefined),offline=false){
  const duo=seat!==undefined;
  seat??=0;
  const mine=Residents.selection(picks,seat),other=Residents.selection(picks,1-seat);
  const ready=d.ready[seat],full=mine.length===2,rolls=Residents.refreshes-d.rolls[seat];
  const names=ids=>ids.map(id=>Residents.nameOf(Residents.pioneer(id))).join('、');
  const action=(cmd,title,disabled,cls='option')=>`<button type="button" class="${cls}" data-op="draft-${cmd}" ${offline||disabled?'disabled':''}>${title}</button>`;
  const team=(ids,label,done)=>`<div><b>${label}　${done?'已准备':ids.length+' / 2'}</b><span>${names(ids)||'等待选择'}</span></div>`;
  return `<section class="pu-draft">
   <div class="pu-intro"><strong>${duo?'每人选择两名居民':'选择两名居民'}</strong>
    <span>后四位随机，每个新名额的概率为${odds(duo)}。换一批保留已选，再点可取消。</span>
   </div>
   <div class="pu-starters">${d.offers[seat].map(id=>offer(Residents.pioneer(id),true,mine.includes(id),other.includes(id),offline||ready||full&&!mine.includes(id))).join('')}</div>
   <footer class="pu-draft-bar">
    <div class="pu-team-status" aria-live="polite">
     ${team(mine,duo?'我':'已选',ready)}
     ${duo?team(other,offline?'同伴暂离':'同伴',d.ready[1-seat]):''}
    </div>
    <div class="pu-draft-actions">
     ${action('shuffle','换一批 · '+rolls,ready||!rolls||full)}
     ${action('random','随机补齐',ready||full)}
     ${action('launch',ready?'取消准备':duo?'确认准备':'确认着陆',!full,ready?'option':'go')}
    </div>
   </footer>
  </section>`
 }
 function settings(c){
  const switches=Object.entries(options).filter(([k])=>!Coop.live||k!=='assist').map(([k,[name,hint]])=>
   btn(`option-${k}-${c[k]?0:1}`,`${name}<b>${c[k]?'开':'关'}</b>`,'pu-toggle',`role="switch" aria-checked="${!!c[k]}" aria-label="${name}" title="${hint}"`)
  ).join('');
  return `<footer class="pu-controls">${switches}${btn('orders',`工单 <b>${c.orders.length}</b>`,'pu-orders')}</footer>`
 }
 function resident(c){
  const a=c.crew[selected]||c.crew[0],training=tab==='talents';
  const list=c.crew.map(r=>{
   const slots=Residents.slots(r),count=learned(r).length;
   const available=training?slots-count:r.points;
   const status=training?`${r.level} 级`+(slots?` · ${count}/${slots}`:''):Colony.status(r);
   const label=`${face(r)}<span><b>${Colony.nameOf(r)}</b><small>${status}</small></span>`;
   return btn('person-'+r.id,label+(available?`<em>+${available}</em>`:''),'pu-person',pressed(a===r))
  }).join('');
  return `<div class="pu-profile">
   <div class="pu-team">
    <div class="pu-list" data-pu-scroll="resident">${list}</div>
    <div class="pu-stock">
     <span>口粮 <b>${s.inv.food}</b></span>
     <span>热餐 <b>${c.meals}</b></span>
     <span>储电 <b>${Math.floor(c.power)} / ${Colony.capacity()}</b></span>
    </div>
   </div>
   ${training?talents(a):profile(a)}
  </div>`
 }
 function profile(a){
  const traits=Residents.traits[a.trait];
  const bars=[['饱食','food'],['精力','energy'],['氧气','air']].map(([name,k])=>{
   const n=Math.min(100,Math.max(0,Math.ceil(a[k])));
   return `<div class="pu-${k}${n<20?' pu-low':''}">${name} <b>${n}</b><span><i style="width:${n}%"></i></span></div>`
  }).join('');
  const skills=Object.entries(Colony.roles).map(([k,name])=>{
   const full=a[k]>=5,lock=full||a.points<=0;
   const pips=Array.from({length:5},(_,i)=>i<a[k]?'<i class="pu-fill"></i>':'<i></i>').join('');
   return `<div class="pu-skill"><span>${name} <b>${a[k]}</b></span><span class="pu-pips" aria-hidden="true">${pips}</span>
    ${btn(`train-${a.id}-${k}`,full?'满':'＋','pu-add',`aria-label="${Colony.nameOf(a)}的${name}${full?'已满':'加一点'}" ${lock?'disabled':''}`)}</div>`
  }).join('');
  const required=Colony.required(a),max=a.level>=10;
  const names=learned(a).map(key=>Residents.talents[key].name).join(' · ');
  const free=Residents.slots(a)-learned(a).length;
  const summary=names||(free?'尚未学习':'2 级解锁');
  const link=`<b>进阶技能</b><span>${summary}</span><strong>${free?'可选 '+free+' 项':'查看'} ›</strong>`;
  return `<article class="pu-detail">
    <div class="pu-id">${portrait(a)}<div>
     <div class="pu-line"><strong>${Colony.nameOf(a)}</strong>${badge(a)}${specialty(a)}${Coop.live&&a.owner!=null?'<span>'+(a.owner===Coop.seat?'我':'同伴')+'招募</span>':''}<span>${Colony.status(a)}</span></div>
     <div class="pu-line pu-level"><b>${a.level} 级</b><span>${max?'等级已满':`经验 ${Math.floor(a.xp)} / ${required}`}</span><span>完工 ${a.completed} 次</span></div>
     <div class="pu-xp"><i style="width:${max?100:Math.min(100,100*a.xp/required)}%"></i></div>
    </div></div>
    <div class="pu-trait"><b>${traits[0]}</b>${traits[1]}<small>${traits[2]}</small>${signature(a,true)}</div>
    <div class="pu-vitals">${bars}</div>
    ${btn('learn-'+a.id,link,'pu-learn')}
    <div class="pu-line pu-skills-title"><b>技能训练</b><span>可用 ${a.points} 点</span></div>
    <div class="pu-skills">${skills}</div>
    <div class="pu-note">每点技能提速 16%。采集含种植和养殖，后勤含烹饪、发电和研究。</div>
   </article>`
 }
 function talents(a){
  const active=learned(a),slots=Residents.slots(a),full=active.length>=slots;
  const cards=Object.entries(Residents.talents).map(([key,{name,desc}])=>{
   const on=active.includes(key),locked=!on&&full;
   const action=on?'卸下':!slots?'未解锁':full?'已满':'学习';
   const attrs=`${pressed(on)} aria-label="${name}，${desc}，${action}" ${locked?'disabled':''}`;
   const body=`<b>${on?'✓ ':''}${name}</b><span>${action}</span><small>${desc}</small>`;
   return btn(`talent-${a.id}-${key}-${on?0:1}`,body,'pu-talent',attrs)
  }).join('');
  return `<article class="pu-detail pu-training">
   <div class="pu-id">${portrait(a)}<div>
    <div class="pu-line"><strong>${Colony.nameOf(a)}</strong>${badge(a)}${specialty(a)}<span>${a.level} 级</span></div>
    ${signature(a,true)}
   </div></div>
   <div class="pu-training-info">
    <div class="pu-line"><b>进阶技能</b><strong aria-live="polite">${slots?'已学 '+active.length+' / '+slots:'2 级解锁'}</strong></div>
    <div class="pu-note">2 级和 5 级各解锁一项，可随时免费换技能。</div>
   </div>
   <div class="pu-talents">${cards}</div>
  </article>`
 }
 function editor(a,key){
  const current=a.priorities[key];
  return `<tr class="pu-editor"><td colspan="8"><div class="pu-line">
   <b>${Colony.nameOf(a)} · ${Colony.jobs[key]}</b>
   ${btn('preset-'+a.id,'恢复此人全部默认值','pu-defaults')}</div>
   <div class="pu-values">${[0,1,2,3,4,5].map(v=>btn(`priority-${a.id}-${key}-${v}`,v,'pu-rank pu-rank-'+v,pressed(v===current))).join('')}</div>
  </td></tr>`
 }
 function matrix(c){
  const jobs=Object.entries(Colony.jobs);
  const rows=c.crew.map(a=>{
   const name=Colony.nameOf(a);
   let edit='';
   const cells=jobs.map(([key,job])=>{
    const v=a.priorities[key],id=`${a.id}-${key}`,on=editing===id;
    if(on)edit=editor(a,key);
    return `<td>${btn('edit-'+id,v,`pu-rank pu-rank-${v}`,`aria-expanded="${on}" aria-label="${name}的${job}优先级 ${v}"`)}</td>`
   }).join('');
   return `<tr><th scope="row">${btn('detail-'+a.id,face(a)+name,'pu-link',`aria-label="查看${name}的档案"`)}</th>${cells}</tr>${edit}`
  }).join('');
  return `<div class="pu-note">${ownership()}点数字调整。<b>0 禁做</b>，数字越大越优先，<b>5 最高</b>。加急工单优先，但仍遵守禁做设置。</div>
   <div class="pu-table" data-pu-scroll="priority"><table aria-label="居民工作优先级">
    <thead><tr><th scope="col">居民</th>${jobs.map(([,name])=>`<th scope="col">${name}</th>`).join('')}</tr></thead>
    <tbody>${rows}</tbody></table></div>
   <div class="pu-note">农务包括捕捉、护送、喂养和收获。按 Q 点野生动物下捕捉工单，先为它准备同种牧场空位。开启自动备货后居民会自动喂养、收获、采集、烹饪、发电和研究。自动采矿只采已探明的安全矿脉。${Coop.live?'':'规划时队长可协挖附近工单。'}</div>`
 }
 const remaining=c=>Math.ceil(Math.max(0,c.nextRecruit-s.elapsed));
 const dryBeds=()=>s.buildings.filter(b=>b.kind==='bed'&&!wet(b.x,b.y)).length;
 function recruitment(c){
  const beds=dryBeds(),n=c.crew.length+1;
  const ready=s.home&&CrewPaths.standable(w,s.buildings,s.home.x,s.home.y,{safe:true});
  const pod=w.landing&&w.landing.x===s.home?.x&&w.landing.y===s.home?.y;
  const needs=[[ready,pod?'通风着陆舱':'通风木屋'],[beds>=n,`干燥床位 ${beds} / ${n}`],[s.inv.food>=4,`口粮 ${s.inv.food} / 4`]];
  const supply=`<div class="pu-needs">${needs.map(([ok,name])=>`<span class="${ok?'pu-good':'pu-short'}">${ok?'✓':'·'} ${name}</span>`).join('')}</div>`;
  const note=`<div class="pu-note">${ownership()}每位旅人的基础概率为${odds(Coop.live)}，已招募的居民不会重复出现。</div>`;
  if(!c.candidates.length)return supply+note+`<div class="pu-wait"><span>下一批旅人抵达还需</span>
   <strong><span data-pu-clock>${remaining(c)}</span> 秒</strong><small>按游戏时间计算，暂停时停止倒计时。</small></div>`;
  const lock=Colony.recruitCost().replace('木屋',pod?'着陆舱':'木屋'),look=c.candidates[0].look,confirm=passing===look;
  return supply+note+`<div class="pu-note">${lock?`<b>${lock}。</b>`:''}本批可选一人，消耗 4 份口粮。</div>
   <div class="pu-offers">${c.candidates.map(a=>offer(a,false,false,false,lock)).join('')}</div>
   <div class="pu-pass"><span>${confirm?'确定让这批旅人离开？':`招募或放弃后，下一批将在 ${DAY} 秒后抵达。`}</span>
    ${confirm?btn('cancel','取消')+btn('pass-'+look,'确认放弃','pu-short'):btn('ask-'+look,'放弃本批')}</div>`
 }
 function roster(){
  const c=s.colony;
  const counts={profile:c.crew.length,recruit:c.candidates.length};
  const nav=Object.entries(tabs).map(([id,title])=>{
   const count=counts[id]?` <b>${counts[id]}</b>`:'';
   return btn('tab-'+id,title+count,'',pressed(tab===id))
  }).join('');
  const render={profile:resident,talents:resident,priority:matrix,recruit:recruitment};
  return `<section class="pu-panel"><nav class="pu-tabs" aria-label="居民管理">${nav}</nav>
   ${render[tab](c)}${settings(c)}</section>`
 }
 function act(op){
  const [,cmd,arg,key,v]=op.split('-'),id=Number(arg);
  let action;
  focusOp=op;
  switch(cmd){
   case 'orders':return openPanel('orders');
   case 'tab':tab=arg;passing=null;editing='';break;
   case 'detail':case 'learn':case 'person':
    if(cmd!=='person')tab=cmd==='detail'?'profile':'talents';
    editing='';selected=id;focusOp='p-person-'+id;break;
   case 'edit':editing=editing===`${id}-${key}`?'':`${id}-${key}`;break;
   case 'priority':
    action={type:'priority',id,key,value:+v};editing='';focusOp=`p-edit-${id}-${key}`;break;
   case 'preset':action={type:'preset',id};editing='';focusOp='p-detail-'+id;break;
   case 'train':action={type:'train',id,key};break;
   case 'talent':
    action={type:'talent',id,key,value:v==='1'};focusOp=`p-talent-${id}-${key}-${1-v}`;break;
   case 'option':action={type:'option',key:arg,value:key==='1'};focusOp=`p-option-${arg}-${1-key}`;break;
   case 'ask':passing=id;focusOp='p-cancel';break;
   case 'cancel':passing=null;break;
   case 'pass':case 'recruit':
    if(cmd==='pass'&&passing!==id)return;
    action={type:cmd,look:id};passing=null;break;
   default:return
  }
  if(action)Coop.submit(action);
  openPanel('crew')
 }
 // A partner can issue orders while the local player is reading this panel.
 // Only redraw when values visible on the current page actually change.
 function visibleState(c){
  const a=c.crew[selected]||c.crew[0];
  let fields;
  switch(tab){
   case 'priority':fields=c.crew.map(r=>r.priorities);break;
   case 'recruit':fields=[dryBeds(),s.inv.food,c.candidates.length&&Colony.recruitCost()];break;
   default:{
    const stock=[s.inv.food,c.meals,Math.floor(c.power),Colony.capacity()];
    fields=tab==='talents'?[stock,c.crew.map(r=>[r.level,r.talents])]:
     [stock,c.crew.map(r=>[r.points,Colony.status(r)]),a.level,a.xp,a.completed,a.dig,a.build,a.gather,a.service,
      Math.ceil(a.food),Math.ceil(a.energy),Math.ceil(a.air),a.talents]
   }
  }
  return JSON.stringify([c.auto,c.assist,c.mining,c.crew.length,c.orders.length,c.candidates[0]?.look,fields])
 }
 function prepare(){
  if(timer){clearInterval(timer);timer=0}
  const root=document.querySelector('.pu-panel');
  if(!root)return;
  const list=root.querySelector('[data-pu-scroll]');
  if(list){
   const k=list.dataset.puScroll;
   list.scrollTop=scroll[k]||0;
   list.onscroll=()=>{scroll[k]=list.scrollTop}
  }
  if(focusOp){
   const target=root.querySelector(`[data-op="${focusOp}"]`);
   if(target&&!target.disabled)target.focus({preventScroll:true});
   if(focusOp.startsWith('p-edit-')&&editing)root.querySelector('.pu-editor')?.scrollIntoView({block:'nearest'});
   if(focusOp.startsWith('p-person-'))target?.scrollIntoView({block:'nearest'});
   focusOp=''
  }
  const clock=root.querySelector('[data-pu-clock]');
  const original=Coop.live&&visibleState(s.colony);
  if(clock||original)timer=setInterval(()=>{
   if(!root.isConnected||root.closest('[hidden]')||!s?.colony){clearInterval(timer);timer=0;return}
   if(root.matches(':active'))return;
   if((clock&&s.colony.candidates.length)||(original&&visibleState(s.colony)!==original)){
    if(root.contains(document.activeElement))focusOp=document.activeElement.dataset.op||'';
    return openPanel('crew')
   }
   if(clock)clock.textContent=remaining(s.colony)
  },500)
 }
 return {face,roster,starters,act,prepare,reset}
})();
