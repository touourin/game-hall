// A guide entry and its construction button always live in the same group.
const BlueprintGroups=(()=>{
 const housing={title:'土木与居住',label:'土木',keys:['wall','ladder','door','torch','bed','camp']};
 const production={title:'生产与生活',label:'生产',keys:['farm','ranch','kitchen','locker','bench','fire','desk']};
 const planet=[
  housing,
  {title:'温度控制',label:'温控',hotkey:'Y',keys:['insulated','cooler','heatpipe','radiator','collector','turbine']},
  production,
  {title:'气体输送',label:'气路',hotkey:'L',keys:['gaspump','duct','insulatedduct','radiantduct','gasfilter','gasout']},
  {title:'水利工程',label:'水利',hotkey:'P',keys:['pump','pipe','insulatedpipe','radiantpipe','outlet']},
  {title:'电力工程',label:'电力',hotkey:'K',keys:['wire','heavywire','mill','gasgen','battery','lamp']},
  {title:'生命保障与防卫',label:'保障',keys:['vent','scrubber','turret','beacon']}
 ];
 const valley=[housing,{...production,keys:production.keys.filter(k=>k!=='ranch')},
  {title:'能源与机械',keys:['mill','battery','lamp','vent','pump','turret','beacon']}];
 return {planet,valley}
})();
