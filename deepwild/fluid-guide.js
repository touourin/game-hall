// Keys follow Gas.species and Liquid.keys. Links use the shared atlas IDs.
const FluidGuide=(()=>{
 'use strict';
 const gas={
  oxygen:{
   tag:'呼吸供给',
   summary:'居民呼吸时优先消耗氧气，呼出等量的二氧化碳。',
   interaction:'呼吸至少需 28 份氧气，污染氧也计入。降至 −183°C 时，12 份氧气可凝成液氧。',
   tip:'用气泵抽取混合气体，将气体过滤器设为氧气，再把排气口接进寝室。',
   related:['gas:carbon','gas:polluted','liquid:lox']
  },
  carbon:{
   tag:'低处积聚',
   summary:'比氧气重，常积在坑底。单格达到 38 份就无法呼吸。',
   interaction:'运转中的田圃每秒可将附近 1 份二氧化碳转成 1 份氧气。',
   tip:'在低处安放空气净化器，清除通路 3 格内的积气。深井也可以用气泵外排。',
   related:['gas:oxygen','gas:ammonia']
  },
  methane:{
   tag:'可燃气体',
   summary:'容易向上聚集，靠近篝火或长明灯时有爆燃风险。',
   interaction:'氮气不足一半时，同格氧气至少 12 份、可燃气体合计至少 10 份，明火就能引爆。',
   tip:'在洞顶附近设气泵。多燃料机用 1 份甲烷和 2 份氧气发电 1 kJ，排出二氧化碳。',
   related:['gas:nitrogen','gas:natural','gas:carbon']
  },
  hydrogen:{
   tag:'轻质燃料',
   summary:'所有气体中最轻，容易在洞顶形成可燃气层。',
   interaction:'降至 −253°C 时，每 12 份氢气可凝成 1 份液氢。混入氧气后遇明火可能爆燃。',
   tip:'将气体过滤器设为氢气，送到多燃料机附近。每 1 份氢气配 2 份氧气，排出蒸汽。',
   related:['liquid:lhydrogen','gas:oxygen','gas:steam']
  },
  chlorine:{
   tag:'污水消毒',
   summary:'在低处聚集，能净化污染氧。单格达到 6 份会让居民中毒。',
   interaction:'同格 1 份氯气最多净化 2 份污染氧。接触污水时，2 份氯气能把 1 份污水变成淡水。',
   tip:'将污水池和生活区隔开。处理完污水后，用空气净化器清除残余氯气。',
   related:['gas:polluted','liquid:sewage','liquid:water']
  },
  natural:{
   tag:'高效燃料',
   summary:'比氧气轻。等量燃料下，发电量是甲烷的两倍。',
   interaction:'多燃料机用 1 份天然气和 2 份氧气可发电 2 kJ，排出 1 份二氧化碳。',
   tip:'从气室上部抽气，经气体过滤器送到发电间。避开明火，并从低处抽走废气。',
   related:['gas:methane','gas:oxygen','gas:carbon']
  },
  steam:{
   tag:'热能发电',
   summary:'单格达到 25 份就无法呼吸，高温蒸汽还会烫伤居民。',
   interaction:'低于 95°C 时，每 12 份蒸汽可凝成 1 份淡水，并向所在格放热。',
   tip:'蒸汽轮机可吸入通路 4 格内至少 100°C 的蒸汽。机身下方或两侧要留空排水。',
   related:['liquid:water','liquid:brine','liquid:lava']
  },
  polluted:{
   tag:'呼吸致病',
   summary:'可以供居民呼吸，长期吸入会生病。',
   interaction:'在可呼吸的格子里，污染氧达到 8 份，连续暴露 5 秒就会生病。',
   tip:'空气净化器能将污染氧转成氧气。让生病的居民在空气清洁的寝室睡觉，恢复更快。',
   related:['gas:oxygen','gas:chlorine','liquid:sewage']
  },
  nitrogen:{
   tag:'抑制燃烧',
   summary:'比氧气轻，不能供居民呼吸，占气量一半时可抑制爆燃。',
   interaction:'只要混有氮气，氧气与污染氧的总量还须占全格气量的 28% 以上，居民才能呼吸。',
   tip:'房间气压正常却仍缺氧时，检查氮气占比。用气体过滤器分流氮气，再补氧。',
   related:['gas:oxygen','gas:methane','gas:ammonia']
  },
  sulfide:{
   tag:'剧毒可燃',
   summary:'单格达到 4 份会让居民中毒，爆燃还会产生污染氧和蒸汽。',
   interaction:'同格各有 4 份硫化氢和氧气时，可消耗这两种气体，将接触的 1 份淡水变为硫酸。',
   tip:'开挖前先隔开淡水池，避开明火。在低处布置空气净化器，清除沉积的硫化氢。',
   related:['liquid:acid','liquid:water','gas:polluted']
  },
  ammonia:{
   tag:'有毒轻气',
   summary:'单格达到 8 份会让居民中毒。空气净化器可将它转成氮气。',
   interaction:'4 份氨气可将 1 份硫酸变成盐水。与二氧化碳同格时，两者每秒各消耗至多 2 份。',
   tip:'在气室上部抽走氨气，避免接触淡水。用空气净化器处理后，记得检查氮气占比。',
   related:['gas:nitrogen','gas:carbon','liquid:acid']
  }
 };
 const liquid={
  water:{
   tag:'相变储热',
   summary:'能吸收散热器排出的热量，水位升高时会挤走气体。',
   interaction:'纯淡水降至 0°C 可结冰。升到 100°C 时，每 1 份淡水可变成 12 份蒸汽。',
   tip:'在水池边放水泵，接输水管到蓄水池。将出水口设为淡水，避免其他液体混入。',
   related:['rock:11','gas:steam','liquid:sewage']
  },
  sewage:{
   tag:'污染气源',
   summary:'比淡水略重，暴露的污水会把附近的氧气变成污染氧。',
   interaction:'每秒最多污染 4 份氧气。若接触到 2 份氯气，会优先消耗氯气，将 1 份污水转成淡水。',
   tip:'用专用出水口把污水送进独立水池。也可加热至 100°C，再冷凝蒸汽回收淡水。',
   related:['gas:polluted','gas:chlorine','liquid:water']
  },
  brine:{
   tag:'蒸馏水源',
   summary:'会沉到淡水下方，比淡水需要更高的温度才能沸腾。',
   interaction:'升到 103°C 时，1 份盐水可变成 12 份蒸汽。低于 95°C 时蒸汽凝成淡水。',
   tip:'把散热器放进盐水池，用热管接到集热器。将蒸汽送往较冷的房间，单独收集淡水。',
   related:['gas:steam','liquid:water','liquid:acid']
  },
  oil:{
   tag:'液体燃料',
   summary:'比水轻，会浮到水面。附近有氧气和火源时可能起火。',
   interaction:'石油接触明火、岩浆或液态金属时，若氧气充足且氮气不足一半，可燃烧并释放二氧化碳和蒸汽。',
   tip:'让多燃料机紧邻油池。每消耗 1 份石油和 6 份氧气，可发电 4 kJ，排出二氧化碳。',
   related:['gas:oxygen','gas:carbon','liquid:lava']
  },
  lava:{
   tag:'地热来源',
   summary:'流动缓慢，能加热周围的岩石和空气，接触会灼伤居民。',
   interaction:'接触淡水、污水或盐水会产生蒸汽。纯岩浆冷却至 450°C 时可凝成玄武岩。',
   tip:'在岩浆旁放集热器，用热管把热量送到水池中的散热器，再用蒸汽轮机发电。',
   related:['rock:6','gas:steam','rock:insulated']
  },
  lox:{
   tag:'深冷储氧',
   summary:'由氧气深冷液化而成，比淡水和盐水都重。',
   interaction:'升至 −180°C 时，只要附近有容纳气体的空间，1 份液氧就能汽化成 12 份氧气。',
   tip:'用隔热墙围出冷室。把制冷机调至 −200°C，接好电源和通往室外散热器的热管。',
   related:['gas:oxygen','rock:insulated','liquid:lhydrogen']
  },
  lhydrogen:{
   tag:'深冷燃料',
   summary:'所有液体中最轻，回温后会释放容易上浮的氢气。',
   interaction:'升至 −250°C 时，若有排气空间，每 1 份液氢可变回 12 份氢气。',
   tip:'将制冷机调至 −265°C 保存液氢。回温区远离明火，可在顶部放置气泵回收氢气。',
   related:['gas:hydrogen','liquid:lox','rock:insulated']
  },
  acid:{
   tag:'腐蚀铜脉',
   summary:'接触会伤害居民，流到铜脉旁还可能让铜脉变成普通岩石。',
   interaction:'优先消耗 4 份氨气生成盐水。否则遇淡水，两者各 1 份变成污水，硫酸格升温 8°C。',
   tip:'开挖铜脉前先用水泵单独抽走硫酸。把出水口设为硫酸，远离淡水池。',
   related:['rock:4','gas:ammonia','liquid:brine']
  },
  metal:{
   tag:'凝固成矿',
   summary:'密度最高，会沉到池底。高温时能加热邻格，也会灼伤居民。',
   interaction:'达到 100°C 时可让接触的水汽化。纯液态金属冷却至 650°C 时可凝成铜脉。',
   tip:'在池边放集热器导出热量。让居民撤离，保持凝固位置没有管线或设施，并留出排气通道。',
   related:['rock:4','gas:steam','liquid:lava']
  }
 };
 return {gas,liquid}
})();
