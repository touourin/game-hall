// Tile IDs are persistent. Insulation is a layer on a wall, and loose
// specimens are gathered props, so those three use their own keys.
const StrataGuide=(()=>{
 const materials=items=>Object.entries(items).map(([k,n])=>names[k]+' ×'+n).join('、');
 const pickTip='建好工坊，按 C 用'+materials(gears.axe[0])+'制作铜芯激光器。';
 const notes=[
  ['1','#ebb284','泥土容易挖开，适合先打出一条通向矿脉的路。',
   '先采走上方的资源，再挖脚下的土。竖井里要给居民留一条木梯。',['rock:10','rock:2']],
  ['10','#b8df86','表层长草的土块，开挖后也能得到石料。',
   '用「采集」收取地表植物，再用「开挖」拓宽通道。',['rock:1','rock:boulder']],
  ['2','#bfcee6','常见的灰色岩层。整块岩壁能隔开相邻的气室和水池。',
   '按 Q 检查岩壁两侧的气压和液面。挖通前可以先筑一道备用石墙。',['rock:9','liquid:water','gas:oxygen']],
  ['6','#b2a9ed','深色的坚硬岩层。纯岩浆冷却到 450°C 时也能凝成玄武岩。',
   pickTip+'开挖前按 Y 检查余热。',['liquid:lava','rock:insulated','rock:4']],
  ['3','#b0c3e7','黑亮的煤层能提供燃料。灶台做饭、建隔热墙都需要煤炭。',
   '前期开采后留些煤炭给供氧机和空气净化器。接入电网后能省下燃料。',['rock:boulder','rock:insulated','gas:oxygen']],
  ['4','#ffad71','橙色的铜脉是电线、工坊和铜芯激光器的原料。硫酸可能把它腐蚀成岩石。',
   '先挖够建工坊需要的铜矿，再留 '+gears.axe[0].copper+' 份做铜芯激光器。液态金属冷却后也能形成铜脉。',['liquid:acid','liquid:metal','rock:5']],
  ['5','#93efe7','青色晶矿藏在岩壁里，晶石能用来制作双气瓶和隔热衣。',
   pickTip+'也可以先采集洞里的晶簇。',['rock:crystal','rock:4','rock:8']],
  ['8','#ffda70','金黄色矿脉。寻迹仪和天穹信标都需要金矿。',
   pickTip+'为天穹信标预留 '+plans.beacon[0].gold+' 份金矿。',['rock:5','rock:4']],
  ['11','#a7e4ff','淡水降至 0°C 时可以结冰，冰层升至 1.5°C 时会融化。',
   '开挖前按 Q 查看冻住的水量，在下方挖好蓄水池，避免融水淹进寝室。',['liquid:water','gas:steam','rock:insulated']],
  ['7','#afaebe','无法挖穿的地层，铜芯激光器也无法破坏它。',
   '沿边缘绕行，把竖井改设在相邻可开挖的岩层中。',['rock:6','rock:2']],
  ['9','#f3bf8a','用石料建成的墙体。居民完工后才能挡住气体和液体。',
   '按 4 拖出筑墙蓝图，给居民留出施工位置。回收墙体前先检查另一侧的水位。',['rock:2','rock:insulated','liquid:water']],
  ['insulated','#ffb076','能隔水、隔气，还能减缓热量传递，适合围住冷室和高温区。',
   '从温度图选择隔热墙。用热管穿墙，把制冷机排出的热量送到室外。',['rock:9','liquid:lava','liquid:lox']],
  ['boulder','#d8b59e','散落在地面的石块，一次采集能同时补充石料和煤炭。',
   '按 2 框选岩块，等居民收走后再开挖它脚下的地层。',['rock:2','rock:3']],
  ['crystal','#adaaff','能直接采集的青紫色晶体。即使还没有铜芯激光器，也能取得晶石。',
   '按 2 框选晶簇。每座弩炮塔需要 '+plans.turret[0].gem+' 份晶石，可以提前留好。',['rock:5','rock:4']]
 ];
 function properties(key){
  if(gatherLoot[key])return {tag:'采集',stat:'地面资源',interaction:materials(gatherLoot[key])};
  const id=key==='insulated'?9:Number(key);
  if(id===7)return {tag:'不可开挖',stat:'永久岩层',interaction:'无法采出材料'};
  const stat='硬度 '+toughness[id];
  if(key==='insulated')return {tag:'开挖回收',stat,interaction:materials(plans.insulated[0])};
  if(id===11)return {tag:'凿开化水',stat,interaction:'释放原有水量，淡水流入所在格'};
  const tag=id===9?'开挖回收':needsLaserUpgrade(id)?gears.axe[1]:'直接开挖';
  return {tag,stat,interaction:materials({[loot[id]]:baseYield(id)})}
 }
 return notes.map(([key,color,summary,tip,related])=>({
  key,name:tiles[key]||names[key],color,summary,tip,related,...properties(key)
 }))
})();
