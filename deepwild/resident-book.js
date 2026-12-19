// A local field guide. Looking through the roster never changes either seat's draft.
const ResidentBook=(()=>{
 const groups=[
  {key:'legend',label:'传说',match:Residents.legendary},
  {key:'rare',label:'稀有',match:Residents.rare},
  {key:'common',label:'普通',match:a=>!Residents.legendary(a)&&!Residents.rare(a)}
 ];
 const people=Residents.roster.map(id=>Residents.pioneer(id));
 for(const group of groups)group.members=people.filter(group.match);
 let group=groups[0],selected=group.members.at(-1),nextFrame=0;
 function body(){
  const tabs=groups.map(g=>
   `<button data-op="book-group-${g.key}" aria-pressed="${g===group}">${g.label} <b>${g.members.length}</b></button>`
  ).join('');
  const joined=new Set(page==='run'?s.colony.crew.map(a=>a.pioneer):[]);
  const cards=group.members.map(a=>`<button class="rb-person" aria-pressed="${selected===a}" data-op="book-person-${a.pioneer}">
   ${joined.has(a.pioneer)?'<i aria-label="已加入">✓</i>':''}
   <span>${PeopleUI.face(a)}</span><strong>${Residents.nameOf(a)}</strong><small>${Residents.jobs[a.specialty]}</small>
  </button>`).join('');
  const [trait,bio,effect]=Residents.traits[selected.trait],skill=Residents.signature(selected);
  return `<section class="rb-book rb-${group.key}">
   <div class="rb-index">
    <nav aria-label="角色品质">${tabs}</nav>
    <div class="rb-cards">${cards}</div>
   </div>
   <article class="rb-profile" aria-live="polite">
    <div class="rb-scene"><canvas id="rbActor" width="480" height="360" aria-hidden="true"></canvas></div>
    <div class="rb-name"><strong>${Residents.nameOf(selected)}</strong><b>${Residents.jobs[selected.specialty]} +25%</b></div>
    <div class="rb-quote">${bio}</div>
    <div class="rb-perks">
     <div><strong>${trait}</strong>${effect}</div>
     <div><strong>✦ ${skill.name}</strong>${skill.desc}</div>
    </div>
   </article>
  </section>`
 }
 function choose(op){
  const [,type,key]=op.split('-');
  if(type==='group'){
   if(group.key===key)return;
   group=groups.find(g=>g.key===key);
   selected=group.members[0]
  }else selected=group.members.find(a=>a.pioneer===+key);
  openPanel('book');
  document.querySelector(`[data-op="${op}"]`)?.focus({preventScroll:true})
 }
 function draw(now){
  if(now<nextFrame&&now!==0)return;
  nextFrame=now+1000/24;
  const canvas=$('rbActor'),g=canvas.getContext('2d');
  g.clearRect(0,0,canvas.width,canvas.height);
  const scale=10.4;
  g.save();g.translate(canvas.width/2,canvas.height-26);g.scale(scale,scale);
  CrewArt.actor(g,Residents.art(selected),0,0,now/1000);
  g.restore()
 }
 return {body,choose,draw}
})();
