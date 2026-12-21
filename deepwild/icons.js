// Hand-inked equipment and journal miniatures. Artwork uses a 64-unit square.
(() => {
  const paths = new Map();
  function path(data) {
    if (typeof data !== 'string') return data;
    if (!paths.has(data)) paths.set(data, new Path2D(data));
    return paths.get(data);
  }
  const ink='#241e2d', umber='#66312f', chalk='#fff7d5', gold='#ffcc5d', teal='#67ecdc';
  function icon(c, kind, x, y) {
    // Keep the material sleeves identical in the toolbox, guide and work orders.
    if(kind==='insulatedpipe'||kind==='radiantpipe'||kind==='insulatedduct'||kind==='radiantduct')
      return InkProps.prop(c,kind,x,y+8);
    c.save();
    c.translate(x-8,y-8);
    c.scale(.25,.25);
    c.lineJoin=c.lineCap='round';
    const line=(d,w=2,col=ink)=>{ c.lineWidth=w; c.strokeStyle=col; c.stroke(path(d)) };
    const fill=(d,col)=>{ c.fillStyle=col; c.fill(path(d)) };
    function shape(d,col,w=3,edge=ink) {
      fill(d,col);
      if (w) line(d,w,edge);
    }
    function oval(u,v,a,b,col,w=0,edge=ink,angle=0) {
      const p=new Path2D();
      p.ellipse(u,v,a,b,angle,0,Math.PI*2);
      shape(p,col,w,edge);
    }
    function wash(u,v,s,t,...colors) {
      const g=c.createLinearGradient(u,v,s,t);
      colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));
      return g;
    }
    function flare(u,v,r,col=chalk) {
      c.save();
      c.translate(u,v); c.scale(r/8,r/8);
      fill('M0-9Q1-1 7 0Q1 1 0 9Q-1 1-7 0Q-1-1 0-9Z',col);
      c.restore();
    }
    const steel=()=>wash(19,9,42,39,'#f7fff7','#99cadb','#537696','#395271');
    const brass=()=>wash(20,12,41,53,'#ffed95','#efac4f','#bb6042');
    const bark=()=>wash(12,22,32,44,'#ffd48a','#db8448','#834539');
    const jade=()=>wash(12,9,29,45,'#dcfc8a','#69c678','#21867b','#144755');
    switch(kind){
      case 'pick':
        shape('M7 51L43 8Q47 4 52 11L14 60Q3 61 7 51Z',bark(),3.6);
        line('M11 50L37 19',2.8,'#ffcf89');
        line('M9 48l7 6m-3-11l7 6m-4-10l7 6',2.6,umber);
        shape('M5 15Q21-5 44 12Q63 27 57 52Q51 35 35 24Q19 12 5 15Z',steel(),3.7);
        fill('M10 13Q30-2 49 21L39 16L32 16L26 11Z','#fbffef');
        fill('M42 24Q52 30 56 42Q50 34 42 30Z','#466c89');
        line('M49 21Q55 28 56 36',2.3,'#bedde1');
        line('M20 14l5-3m0 5l3-2m20 13l5-1m-3 5l5 0',1.3,'#486184');
        shape('M39 7L50 15L39 30L28 21Z',brass(),2.6);
        line('M32 20l8-10',2.4,chalk);
        oval(39,18,3.4,3.4,'#72403a',1.4);
        oval(38,17,1.8,1.8,chalk);
        flare(15,10,6);
        break;
      case 'sword':
        shape('M9 50L29 30L36 37L17 57Z',wash(15,42,21,49,'#e7774b','#a03238','#591f38'));
        line('M12 48l8 1m-3-6l8 1m-3-6l8 2',2,gold);
        shape('M19 34L46 7L60 4L57 19L31 46Z',wash(29,22,44,36,'#fffee1','#b4f9f4','#41b6c5','#246786'),3.5);
        fill('M22 34L48 9L57 7L27 38Z','#ffffe9');
        fill('M56 11L55 18L31 42L29 39Z','#77e5e1');
        line('M56 9L28 38',1.7,'#43859a');
        line('M32 31l4 1m0-6l4 1m1-5l3 1',1.1,'#226182');
        shape('M10 24Q12 21 17 25L31 34L40 48Q43 52 39 55Q28 40 10 31Z',brass(),3.3);
        line('M14 26L25 33M34 42l5 8',2,chalk);
        shape('M21 37L28 30L35 37L28 44Z',teal,2.4);
        oval(11,54,7,6.4,gold,3.3);
        oval(11,54,3.1,3.2,'#c26532');
        flare(47,14,6,'#fff');
        break;
      case 'milk':
        shape('M23 15H41V24Q51 30 51 37V53Q51 59 45 59H19Q13 59 13 53V37Q13 30 23 24Z',
          wash(13,17,51,55,'#99dae1','#eaefdb','#65b5d6'),3.8);
        shape('M17 35Q24 39 32 35Q41 31 47 35V53Q47 55 44 55H20Q17 55 17 53Z',
          wash(18,36,46,55,'#fffdda','#fff6cc','#e3b985'),1.5,'#387292');
        shape('M21 6Q32 2 43 6L45 16Q32 20 19 16Z',wash(24,7,41,17,'#ffb358','#e64335','#942638'),3.5);
        line('M25 9L31 8M28 21L28 25L21 32',2.8,chalk);
        fill('M32 52Q20 46 27 41Q30 39 32 43Q37 37 39 43Q42 47 32 52','#ce5234');
        flare(49,23,6);
        break;
      case 'egg':
        shape('M9 40C10 24 22 5 32 5C47 5 57 31 55 43Q51 60 31 59Q10 58 9 40Z',
          wash(16,11,43,55,'#ffffeb','#fff3c6','#ffc478','#be6b3d'),3.6);
        for(const [u,v,r] of [[38,21,3],[19,44,3],[34,51,2],[29,40,2],[44,35,4],[35,28,1.8]])
          oval(u,v,r,r*1.12,'#b75d39');
        line('M19 31Q21 21 29 15',4.3,'#fff');
        flare(49,16,7);
        break;
      case 'food':
        shape('M30 23Q31 5 52 4Q50 22 30 23Z',jade());
        line('M33 20Q41 11 47 9',1.8,'#d3ed80');
        line('M32 25C31 14 27 11 23 7',6,ink);
        line('M32 23Q31 14 24 7',2.9,'#b3723d');
        shape('M31 21C10 8 1 27 9 45Q16 63 30 58C44 66 58 48 58 32Q55 9 31 21Z',wash(18,14,40,58,'#ffb563','#ff5040','#dd2642','#881b3d'),3.5);
        fill('M12 26Q18 15 32 24Q22 24 19 32L13 38Z','#ff9962');
        fill('M23 54Q45 53 54 30Q53 46 40 55L30 54Z','#b12736');
        line('M26 24q5 4 12-1',2.2,'#992538');
        line('M42 49l5-7m-1 9l5-8',1.3,'#7d2637');
        oval(17,31,3.2,6.1,chalk,0,ink,.38);
        oval(18,40,1.5,1.5,'#ffdb99');
        oval(43,25,3,1.7,'#ffaf7e');
        break;
      case 'ladder':
        c.translate(32,32); c.rotate(.23); c.scale(.96,.96); c.translate(-32,-32);
        for(const u of [11,44]){
          c.save(); c.translate(u,0);
          shape('M0 7L6 4L8 6L8 56L2 59L0 56Z',wash(0,0,8,0,'#ffe1a5','#df9356','#9a5038'),3.4);
          line('M2 8L2 18M2 25L2 53',1.5,chalk);
          c.restore();
        }
        for(let i=0;i<4;i++){
          c.save(); c.translate(0,10+i*12);
          shape('M12 0Q32 1 51 0L52 7Q28 6 12 7Z',wash(0,0,0,7,'#ffd47d','#bd6c42'),2.4);
          line('M21 2L42 2',1.3,'#ffe0a5');
          for(let u of [16,48])oval(u,3.5,1.45,1.45,'#5b2830');
          c.restore();
        }
        break;
      case 'torch':
        shape('M16 56L29 22L41 26L25 60Q18 62 16 56Z',bark(),3.5);
        line('M20 55L28 35',2.4,'#ffcf84');
        line('M20 47l7 5m-5-10l7 5',2.5,umber);
        shape('M32 37Q12 30 23 13Q24 20 29 19Q27 8 42 3Q38 14 47 16Q49 14 49 10Q62 36 32 37Z',wash(35,7,35,37,'#ff5c29','#ff9f28','#ffe23c'),3.5);
        fill('M33 34Q24 28 30 22L34 25L39 13Q39 21 44 24L47 19Q48 32 33 34Z','#ffeb70');
        fill('M34 35Q29 30 37 23Q42 31 34 35Z','#fffbe6');
        shape('M21 28Q33 33 47 34L40 42L23 37Z',brass(),3);
        line('M25 32L43 37',2,chalk);
        oval(32,36,2.2,2.2,'#7d3540');
        flare(15,19,4.5,gold);flare(55,32,3,'#ffab39');
        break;
      case 'wall':
        shape('M4 17L42 5L59 11L60 49L22 60L4 51Z',wash(19,12,37,56,'#b7d8e6','#8ea8bb','#526581'),3.6);
        fill('M6 18L39 7L56 11L22 22Z','#d7e9e4');
        fill('M6 19L22 24L22 58L6 49Z','#526078');
        line('M5 17L22 23L58 12M22 24L22 58M6 28L22 35L59 24M6 40L22 47L59 36M24 11L40 17L40 29M31 33L31 44M51 27L51 38M40 42L40 54M14 32L14 43',2.9);
        line('M24 26L37 22M24 38L28 37M34 35L46 31M25 50L35 47M43 44L55 40M8 16L20 12',2,'#f9f2d6');
        line('M9 26L12 23m1 5l3-3m-4 24l4-4m-1 6l4-4m17-7l3-4m1 3l3-4',1.4,'#3f5266');
        break;
      case 'insulated':
        shape('M4 16L42 5L59 12V48L21 59L4 51Z',steel(),3.5);
        fill('M6 16L42 7L56 12L21 23Z','#eeffef');
        fill('M6 18L21 24V57L6 50Z','#3f5267');
        shape('M5 24L21 31L59 20V40L21 51L5 44Z',wash(26,23,31,49,'#2f7688','#80f7e1','#239ab0','#17566d'),2.9);
        line('M6 17L21 24L58 13M21 24V58',2.6);
        line('M23 41L31 31L40 36L49 26L57 31M7 35L12 31L18 39',2.8,'#155460');
        line('M24 38L31 29L40 34L49 24L56 29',1.8,'#d4ffed');
        for(const y of [25,53]){
          oval(27,y,2.17,2.17,gold,1.36);
          oval(53,y-7.31,2.17,2.17,gold,1.36)
        }
        flare(13,14,6);
        break;
      case 'camp':
        shape('M44 26L43 8L53 8L53 30Z',bark());
        shape('M41 6L54 6L55 11L41 12Z','#839bb5',2.4);
        shape('M8 31L24 12L55 31L55 54L9 57Z',bark(),3.6);
        fill('M39 34L53 34L53 52L39 54Z','#68333a');
        line('M11 38L54 37M11 46L54 45M35 32L36 54',2.6,'#794039');
        shape('M3 35L22 8L42 9Q50 23 61 33L39 34L23 17L9 36Z',wash(30,8,34,32,'#ffa456','#f46038','#c52e32','#902738'),3.3);
        line('M6 33L23 11L38 29M28 12L41 13',2.5,'#ffd180');
        line('M32 18L44 18M37 24L49 24M42 30L55 30M39 18L44 24',1.7,'#a73327');
        shape('M17 56L17 40Q21 34 28 39L29 55Z','#4d2833',2.4);
        oval(25,46,1.6,1.6,gold);
        shape('M39 39L51 38L51 49L39 50Z','#ffe07d',2);
        line('M45 39L45 49M39 45L51 44',1.5,umber);
        oval(23,28,4.2,4.1,'#ffdd6b',2.5);
        line('M6 57L58 55',4,ink);
        break;
      case 'bag':
        line('M22 15Q19 3 35 6Q42 6 42 18',8,ink);
        line('M22 15Q19 3 35 6Q42 6 42 18',3.5,'#f4bd7a');
        shape('M8 30Q1 34 5 52L15 52L51 53Q63 53 59 31L50 29Z','#994634',3.3);
        shape('M12 18C10 6 53 6 52 20L54 53Q51 61 28 59Q8 60 10 49Z',wash(17,13,40,57,'#edaa52','#ad5935','#713336'),3.5);
        shape('M10 14Q31 8 52 14L53 27Q34 38 11 28Z',wash(20,10,24,34,'#f9c574','#d66e38','#a5462e'),3);
        line('M14 17Q26 12 40 15',2,'#ffdf9d');
        shape('M17 41Q32 37 47 40L47 52L17 53Z',bark(),2.6);
        line('M19 45Q32 43 44 44',1.8,umber);
        for(let u of [19,41]){
          c.save(); c.translate(u,0);
          shape('M-2 14L3 13L4 34Q0 40-3 34Z','#623039',1.8);
          shape('M-4 24L5 24L5 32L-4 32Z',gold,1.7);
          line('M0 27L0 29',1.9,umber);
          c.restore();
        }
        oval(32,45,2.6,2.5,gold,1);
        break;
      case 'craft': {
        // A cast brass wheel, with a milled recess and a cut aquamarine hub.
        const p=new Path2D();
        for(let i=0;i<8;i++){
          for(let [r,da] of [[23,-.39],[23,-.24],[29,-.17],[29,.17],[23,.24]]){
            const a=i*Math.PI/4+da;
            p.lineTo(32+r*Math.cos(a),32+r*Math.sin(a));
          }
        }
        p.closePath();
        shape(p,brass(),3.5);
        oval(32,32,19.5,19.5,'#9b4e39',2.5,umber);
        oval(32,32,15.6,15.6,wash(26,20,37,47,'#ffefa2','#e69c43','#b15a32'),2);
        shape('M32 21L42 27L42 37L32 43L22 37L22 27Z',wash(28,19,36,43,'#d3fff8','#4bd6c4','#245975'),2.5);
        line('M6 32L11 32M14 16L19 13M29 6L36 6M48 12L52 16M19 31Q20 23 27 20',2.6,chalk);
        line('M26 29L32 25',2.5,'#fff');
        break;
      }
      case 'wood':
        for(let [u,v] of [[25,44],[15,30],[34,30]]){
          c.save(); c.translate(u,v);
          shape('M-9-6L10-22C21-30 33-15 26-7L8 9Z',wash(0,-15,14,3,'#f6b966','#c46c37','#783739','#552d3d'),3);
          line('M2-10L13-20M9-7L15-13M13-3L23-12',2,'#853738');
          line('M-4-10L11-21M13-6L20-13',1.7,'#ffce7c');
          oval(-1,0,11.5,12,'#ffdc93',3);
          oval(-1,0,7.5,8,'#d7874a',1.4,'#794235');
          line('M-6-1Q-5-7 1-5Q6-3 2 3Q-3 6-3 0Q-2-2 0-1M5 5L8 9',1.5,'#884533');
          c.restore();
        }
        break;
      case 'stone':
      case 'boulder':
        shape('M4 38L12 20L27 9L44 12L57 27L59 40L43 49L14 50Z',steel(),3.6);
        fill('M7 36L13 21L27 11L42 14L30 23L18 24Z','#dbe2e0');
        fill('M18 24L30 23L42 14L44 31L24 44L10 39Z','#94abba');
        fill('M27 47L44 31L56 29L57 40L42 47Z','#435172');
        line('M7 36L18 24L30 23L41 14M30 23L33 31L27 33M43 30L55 28',1.7,'#48627a');
        line('M12 25L16 20L27 13M20 27L28 26',2.5,'#fff9dc');
        shape('M24 53L34 40L46 37L56 43L57 52L47 57L31 58Z',wash(38,37,42,55,'#cdd6d8','#697c98','#44546d'),3);
        line('M34 43L45 39L48 40',2.2,chalk);
        line('M47 54l6-6M50 55l5-4',1.7,ink);
        break;
      case 'coal':
        for(let [u,v,size] of [[36,24,1.12],[18,37,.97],[43,43,.99]]){
          c.save(); c.translate(u,v);c.scale(size,size);
          shape('M-16 5L-13-6L-4-15L8-12L16-3L15 8L7 15L-11 13Z',wash(-5,-15,1,12,'#6f7392','#373449','#171a2d'),3.2,'#121020');
          fill('M-15 3L-5-5L2-1L14-3L7 8L-4 11Z','#23213b');
          fill('M-12-5L-4-14L6-11L-3-6Z','#959ab2');
          line('M-13-2L-6-12L1-12M4-5L8-8L13-3',1.9,'#bacfe2');
          line('M-15 4L-11 12L-5 13M9 13L14 7',1.3,'#72859f');
          c.restore();
        }
        break;
      case 'copper':
      case 'gold': {
        const bright=kind==='gold';
        const top=bright?'#ffda42':'#ff9b61', mid=bright?'#f69d27':'#ce5838', dark=bright?'#a94c24':'#803739';
        shape('M5 39L32 12L53 11L60 28L33 54L5 54Z',wash(21,25,43,42,mid,top,dark),3.6);
        shape('M7 39L32 13L52 12L29 39Z',wash(25,18,40,36,'#fff6bd',top,mid),2,umber);
        shape('M6 40L29 39L33 53L6 53Z',wash(15,39,15,52,mid,dark),1.8,umber);
        fill('M25 36L39 16L46 14L29 36Z',bright?'#fffcac':'#ffcc81');
        line('M8 39L28 39L32 49M31 37L51 15',2.3,chalk);
        line('M48 33L54 26M48 37L56 29M12 49L15 45M17 49L19 46',1.6,dark);
        flare(17,17,bright?9:6,bright?'#fff799':'#fff0cb');flare(47,17,5);
        break;
      }
      case 'gem':
      case 'crystal':
        shape('M7 25L19 10L44 8L59 22L35 57Z',wash(22,6,46,51,'#c5fffe','#42eae0','#2696ac','#354b8b'),3.6);
        fill('M10 24L19 12L29 23Z','#7eeae0');
        fill('M19 12L43 10L34 23Z','#e3fff9');
        fill('M36 23L44 11L55 21Z','#7de2eb');
        fill('M12 27L23 26L34 51Z','#1da3bd');
        fill('M25 26L43 24L35 52Z','#62f6e9');
        fill('M55 24L45 25L38 49Z','#20619e');
        line('M9 25L57 22M19 11L34 23L44 10M19 11L23 25L35 55L44 24L44 11',1.8,'#13628c');
        line('M14 19L20 12L34 11M25 28L33 45',2.2,'#fff');
        flare(19,16,8,'white');flare(52,38,5,'#b1ffff');
        break;
      case 'seed':
        shape('M26 43Q1 44 5 16Q25 18 26 43Z',jade());
        shape('M24 32Q20 5 57 4Q54 30 24 32Z',jade());
        line('M24 46Q24 25 40 16',5.7,'#395739');
        line('M23 40Q23 25 49 10M23 40L11 24',2.3,'#daf782');
        line('M33 24L35 14M39 19L47 19',1.4,'#d9ed83');
        shape('M10 54Q12 39 30 39Q45 40 48 54Q32 64 10 54Z',brass());
        line('M17 52Q20 42 30 43',2.9,chalk);
        line('M34 54L39 49M39 54L42 51',1.7,umber);
        break;
      case 'flag':
        line('M16 56L16 9',7,ink);
        line('M16 54L16 10',3.4,gold);
        oval(16,8,5,5,gold,2.7);
        shape('M19 12Q29 6 39 11Q51 16 58 11L51 23L57 35Q48 40 39 35Q29 30 19 36Z',wash(20,9,47,33,'#ffb869','#ff4f3d','#a12537'),3.1);
        line('M23 15Q30 10 41 16',2.1,'#ffc693');
        flare(32,23,7);
        shape('M6 58L10 51L23 52L28 59Z',steel(),2.7);
        break;
      case 'seal':
        oval(32,32,28,28,brass(),3.5);
        oval(32,32,21,21,wash(22,10,40,51,'#2f5673','#102338','#28858e'),2.6,umber);
        line('M10 26Q13 12 28 9',2.4,chalk);
        line('M35 56Q49 54 55 39',2,'#87452c');
        shape('M31 14L44 31L33 49L20 33Z',wash(22,16,41,46,'#edfff6','#67fcde','#26abbc','#365f9e'),2);
        fill('M31 17L32 32L22 33Z','#edffff');
        fill('M32 32L42 31L33 45Z','#187b9c');
        line('M17 32L12 32M47 32L52 32',2.5,gold);
        flare(26,24,6);
        break;
      case 'heart':
        shape('M32 57C22 48 2 36 4 20C6 4 25 4 32 17C41 2 59 6 60 22C61 35 42 50 32 57Z',wash(22,6,40,56,'#ffad92','#ff5361','#e32b50','#9a2242'),3.5);
        fill('M7 24Q10 4 25 13L18 14L9 29Z','#ffb098');
        fill('M20 42Q39 52 57 23Q54 37 32 54Z','#b52043');
        oval(16,20,3.6,6,chalk,0,ink,.61);
        oval(14,29,1.9,1.8,'#ffdab4');
        line('M39 17Q44 12 49 14',2.7,'#ffb197');
        line('M33 46l4-5M38 44l4-6M44 40l3-5',1.3,'#a32a4e');
        break;
      case 'hunger':
        shape('M9 45Q10 39 17 42L26 31L34 38L22 50Q25 59 17 60Q12 60 11 55Q1 53 5 47Q6 45 9 45Z',wash(9,43,20,56,'#fffce5','#f0dec6','#ad8c8b'),3.5);
        line('M9 48L12 47L15 49',2,'#fffbdf');
        shape('M17 38C12 26 23 7 37 5C53 2 65 21 56 34Q46 48 28 46Z',wash(26,5,49,43,'#ffd580','#ff993f','#e45330','#912938'),3.5);
        fill('M20 35Q15 25 30 13Q24 20 30 29L24 26Z','#ffba57');
        fill('M23 38Q46 47 56 18Q57 41 32 44Z','#bf3c30');
        line('M27 18Q32 11 40 11',3.5,chalk);
        line('M28 34l6-4m1 7l8-6m0 6l6-6',1.7,'#922d2b');
        oval(41,21,1.5,1.6,'#b45d2b');oval(47,18,1.6,1.4,'#c36730');
        oval(24,23,1.9,2.4,chalk);
        break;
      case 'air':
        oval(29,35,24.4,24.4,wash(19,8,40,58,'#c9ffff','#58e2ef','#2084bf','#244784'),3.4);
        oval(28,34,19,19,wash(15,12,36,54,'#6098c3','#36b9df','#66e7ed'));
        line('M10 36Q11 17 27 16',3.1,'#e7ffff');
        line('M28 55Q40 55 47 43',2.3,'#aefbff');
        oval(21,25,3.7,6.3,'#fff',0,ink,.75);
        oval(17,34,2.5,2.2,'#c6fafa');
        oval(49,14,10,10,wash(44,6,55,21,'#e5fffe','#72e6f4','#327ab7'),2.7);
        oval(46,11,2.8,2.4,'#fff');
        flare(40,43,4,'#b7fcff');
        break;
      case 'book':
        shape('M7 45L15 9L55 8L56 54L16 58Q8 58 7 45Z','#6e3340',3.5);
        shape('M10 47L19 39L55 39L54 52L15 55Q9 54 10 47Z','#ffe2ac',2.5);
        line('M15 50L49 47',1.8,'#bc8a69');
        shape('M29 45L37 44L38 60L33 57L29 61Z','#ea4e41',2.5);
        shape('M8 48L8 15Q8 7 16 6L55 5L52 42L16 44Q11 44 8 48Z',wash(19,5,45,45,'#f37e43','#b93a38','#7c2840'),3.3);
        fill('M10 43L10 16Q11 9 17 9L16 41Z','#88362e');
        line('M19 9L18 41M11 16L16 15M11 35L16 34M25 11L49 10L47 36L23 38',2.3,gold);
        shape('M36 14L44 23L35 33L28 24Z',brass(),1.6,umber);
        oval(36,23,3.5,3.6,teal,1.6);
        break;
      case 'map':
        shape('M5 14L23 6L41 13L56 6L60 49L44 56L23 49L5 57Z',wash(8,8,48,59,'#fff3c0','#ffda90','#dca06d'),3.5);
        fill('M24 8L41 15L43 54L24 47Z','#dfa567');
        fill('M8 17L21 11L21 26L10 31Z','#7da76b');
        fill('M29 33L40 29L48 36L42 47L31 44Z','#98b876');
        line('M24 9L23 48M41 14L44 54',2.1,'#ab694e');
        line('M12 15Q13 26 26 24T37 36Q37 43 48 42L57 46',3.2,'#479eae');
        line('M13 43l4-5M21 35l5 0M30 31l2-4M36 24l4-1',2.7,umber);
        line('M45 18L54 27M54 17L45 28',3.6,'#c43139');
        break;
      case 'tree':
        shape('M27 44L36 42L38 59L26 59Z',bark());
        shape('M31 4Q24 18 14 24L21 24Q16 32 9 37L16 37L5 49Q20 56 31 51Q46 57 59 50L45 36L54 38L42 24L49 25Q38 14 31 4Z',jade(),3.3);
        fill('M32 11L36 26L32 23L39 37L32 34L41 51L54 49L41 34L49 35L38 21L43 22Z','#21624d');
        line('M22 23L30 11M16 34L25 27M12 47L22 41',2.5,'#cfeda3');
        line('M27 26L35 31M24 39L33 43M18 38L26 36',1.9,'#275d4f');
        break;
      case 'pet':
        shape('M15 43Q7 59 29 56L39 61L44 55Q55 57 52 44Z',wash(16,40,48,59,'#ffb054','#e84934','#a62939'),3);
        shape('M6 31Q3 19 7 4Q19 7 24 17Q32 14 39 17Q44 7 56 4Q61 15 57 30L61 35L57 36L60 41Q49 50 32 52Q18 51 5 42L8 37L3 38Z',wash(20,5,33,53,'#fff6c8','#fffef0','#e7eeec','#99c5cf'),3.1);
        fill('M10 10Q17 13 20 20L11 26Z','#ef9a86');
        fill('M54 10Q45 14 44 20L53 26Z','#ef9a86');
        fill('M9 30Q20 23 26 37Q17 42 9 30M55 30Q43 25 38 37Q45 42 55 30Z','#d0dce0');
        for(let u of [21,43]){
          oval(u,33,3.7,5,ink);
          oval(u-1,31,1.4,1.4,'#fff');
          oval(u<32?14:50,39,4.8,2.3,'#f6ada1');
        }
        fill('M28 39Q31 37 36 39Q36 41 32 43Q28 42 28 39Z',ink);
        line('M32 42Q30 46 27 44M32 42Q33 46 37 44',1.65);
        shape('M32 51L38 55L32 61L26 55Z',gold,2.1);
        break;
      case 'fire':
        shape('M11 36L56 49L53 59L7 46Z',bark(),3.3);
        oval(53,54,5.5,5.5,gold,2.7);
        shape('M8 49L52 36L57 46L13 59Z',bark(),3.2);
        oval(11,54,5.7,5.7,'#ffb65c',2.5);
        line('M19 48L42 42',2,gold);
        shape('M27 45Q1 41 18 14Q18 25 23 24Q30 20 27 4Q41 8 43 24Q49 22 47 16Q63 39 37 45Z',
          wash(30,8,32,44,'#ff5427','#ff9428','#ffca30'),3.1);
        fill('M31 44Q19 40 21 28Q31 35 33 16Q44 23 37 33Q43 33 46 28Q46 42 31 44Z','#ffec59');
        fill('M31 43Q26 41 32 30Q42 42 31 43Z',chalk);
        flare(11,12,4,gold);flare(48,9,4,'#ff8a28');
        break;
      case 'ranch':
        AgroArt.animal(c,'puff',31,54,.334,1.02);
        shape('M6 42H58V52H6Z',bark(),3.2);
        for(const x of [11,32,53]){
          c.save();c.translate(x,0);
          shape('M-5 39L0 34L5 39V58H-5Z',brass(),2.6);
          oval(0,46,1.8,1.8,umber);
          c.restore()
        }
        break;
      case 'farm':
        shape('M5 36Q27 20 55 32L60 47L46 57L8 56Z',bark(),3.1);
        shape('M5 36L16 28L55 32L46 42L7 42Z','#67322c',2.3);
        line('M8 48L46 49L57 41M46 43L46 54',2.3,umber);
        line('M12 45L27 45M14 51L31 52',2.1,'#ffcd8c');
        for(let [u,v,r] of [[17,39,.73],[46,36,.71],[32,41,1.08]]){
          c.save();c.translate(u,v);c.scale(r,r);
          shape('M0 0Q-11-3-13-15Q-2-15 0-8Q4-19 13-20Q12-6 0 0Z',jade(),2.8);
          shape('M0-5Q-13-20 0-30Q12-20 0-5Z',wash(-7,-27,3,-11,'#faf582','#f3a539','#c35328'),2.5);
          line('M0-3L0-24M0-16L4-20M0-13L-5-18',1.6,'#8e5732');
          c.restore();
        }
        break;
      case 'bench':
        for(let u of [9,44]){
          c.save();c.translate(u,0);
          shape('M0 37L10 36L13 56L2 57Z',bark());
          line('M4 44L5 52',1.8,'#ffc362');
          c.restore();
        }
        shape('M6 30L58 30L60 42L5 43Z',wash(32,28,32,42,'#ffc880','#c26c3f','#824536'),3.3);
        line('M9 34L54 33',2.1,chalk);
        shape('M4 14L14 14L14 10L38 10L37 19Q23 21 34 30L13 30Q23 22 13 22Z',steel(),3);
        line('M17 13L33 13',2.6,chalk);
        shape('M42 30L49 14L56 16L50 30Z',bark(),2);
        shape('M41 13L44 5L59 10L57 18Z',steel(),2.6);
        line('M45 8L56 12',1.9,chalk);
        oval(13,38,1.7,1.7,ink);oval(50,38,1.7,1.7,ink);
        break;
      case 'vent':
        shape('M9 48L53 47L59 57L5 57Z',brass(),3);
        oval(32,29,25,25,brass(),3.6);
        oval(32,29,19.5,19.5,'#20415b',3);
        line('M11 23Q15 11 26 8',2.7,chalk);
        for(let i=0;i<4;i++){
          c.save();c.translate(32,29);c.rotate(i*Math.PI/2);
          shape('M0 1Q-15-14 1-17Q10-17 6-11Q1-8 3-2Z',wash(-4,-18,2,-2,'#c8fff1','#43d7c5','#2682a4'),1.8);
          line('M-4-11Q-4-15 3-15',1.6,'#efffff');
          c.restore();
        }
        oval(32,29,5.2,5.2,gold,2.2);
        break;
      case 'scrubber':
        shape('M13 48H54L59 57H9Z',steel(),3);
        line('M29 23H44Q50 23 50 16V10',12);
        line('M29 23H44Q50 23 50 16V10',6,teal);
        shape('M41 10H59L56 17H44Z',brass());
        oval(50,10,9,2.7,teal,2);oval(45,4,2.5,2.5,teal);
        shape('M15 21Q15 12 26 12Q39 12 39 21V50H15Z',wash(26,15,26,49,'#a4fff8','#29969d','#664f79','#ffa3bd'));
        shape('M13 13H41V19H13Z M13 30H41V36H13Z',brass(),2.5);
        line('M20 21V27',2.5,chalk);
        shape('M9 32L24 39V48L9 55Z',wash(13,33,14,51,'#ffdfc4','#ea7895','#7e3544'),2.5);
        oval(9,43,4.7,11,'#ffadcb',3);line('M9 39V47',2.3,chalk);
        break;
      case 'gasgen':
        shape('M8 49H54L59 57H5Z',steel());
        line('M17 19V10H46V34',9);line('M17 19V10H46V34',4,gold);
        shape('M6 23Q6 14 18 14Q31 14 31 23V50H6Z',wash(5,32,31,31,'#ba6729','#fff08c','#ffb824','#b65724'));
        shape('M5 19H32V24H5Z M5 46H32V51H5Z',steel(),2.4);
        shape('M17 26H25L20 33H26L14 45L16 37H10Z','#fff9a3',2.6);
        oval(44,37,15,15,brass(),3);oval(44,37,10,10,'#203d59',2);
        line('M35 37H53M44 28V46M38 31L50 43M38 43L50 31',2.3,gold);
        oval(44,37,4,4,gold,2);flare(53,14,6,gold);
        break;
      case 'heatpipe':
      case 'unheatpipe': {
        const conduit='M11 48H23Q34 48 34 37V27Q34 16 45 16H53';
        line(conduit,21);line(conduit,15,'#d68756');line(conduit,9,'#942f3c');
        line(conduit,5,'#ff6540');line(conduit,1.86,'#fff2b9');
        shape('M6 36H16V60H6Z M48 4H58V28H48Z',brass(),3.1);
        line('M9 40V47M51 8V15',2.35,chalk);
        if(kind==='unheatpipe'){
          line('M39 36L58 55M58 36L39 55',11);
          line('M39 36L58 55M58 36L39 55',6.5,'#ff7f72')
        }else line('M21 26Q15 21 20 16T20 7M11 30Q6 26 11 21',3,'#ffb371');
        break
      }
      case 'collector':
        oval(32,32,27,27,brass(),3.5);oval(32,32,21,21,'#402a3b',2.1);
        for(let j=0;j<4;j++){
          c.save();c.translate(32,32);c.rotate(j*Math.PI/2);
          shape('M-24 -13L-27 -22Q-27 -27 -22 -27L-13 -24L-10 -17L-13 -10Z',
            wash(-20,-26,-15,-12,'#fff2b0','#df863e','#a24c3d'),2.75);
          oval(-20,-20,3,3,steel(),1.7);
          line('M-5 -22L0 -18L5 -22',2.6,gold);
          c.restore()
        }
        shape('M32 13L48 32L32 51L16 32Z',wash(28,16,35,50,'#fff0ae','#ff6841','#cc2844'),2.6);
        fill('M32 16L35 28L32 48L18 32Z','#ffad3c');
        fill('M32 17L27 32H21Z',chalk);flare(35,29,8);
        break;
      case 'radiator':
        shape('M6 25H58V52H6Z',brass(),3);
        for(let j=-2;j<=2;j++){
          c.save();c.translate(32+j*10,0);
          shape('M-4.76 24Q-4.76 15 0 15Q4.76 15 4.76 24V51Q4.76 59 0 59Q-4.76 59-4.76 51Z',
            wash(0,16,0,58,'#fff4ab','#ff983d','#f85d3e','#ac3042'),2.43);
          line('M-1.3 23V39',2.1,chalk);
          if(j%2===0)line('M0 10C-5 7 4 4 0 2',3.25,'#ffbb78');
          c.restore()
        }
        shape('M5 44H59V52H5Z',steel(),2.7);
        oval(11,48,2,2,gold,1.5);oval(53,48,2,2,gold,1.5);
        break;
      case 'turbine':
        shape('M6 51H56L60 59H3Z',steel());
        line('M15 10V25L27 29',13);line('M15 10V25L27 29',7,'#77cfce');
        shape('M7 7H24V15H7Z M40 10H55V35H40Z',brass(),2.6);
        line('M39 14H56M39 20H56',3.6);
        oval(31,34,23.5,23.5,wash(13,13,48,53,'#e2ffe5','#62cfcc','#166181'),3.5);
        oval(31,34,18.7,18.7,'#153249',2.5);
        for(let j=0;j<8;j++){
          c.save();c.translate(31,34);c.rotate(j*Math.PI/4);
          shape('M0 -6Q-13 -15 0 -18L5 -17Q-1 -13 3 -7Z','#a9fdeb',1.36);c.restore()
        }
        oval(31,34,9,9,gold,2);
        shape('M29 25H36L32 32H37L28 43L30 36H25Z',chalk,1.5);
        flare(45,7,7);
        break;
      case 'cooler':
        shape('M7 44H56L60 54H4Z',brass(),3.2);
        shape('M8 20Q8 13 16 13H54Q60 13 60 20V42Q60 48 54 48H13Q8 48 8 43Z',steel(),3.3);
        shape('M41 18H56V43H41Z','#20415b',2.4);
        line('M46 23H52M46 28H52M46 33H52M46 38H52',2.66,'#9dfdfd');
        oval(24,29,20,20,brass(),3.7);
        oval(24,29,15.4,15.4,'#143f60',2.3);
        for(let j=0;j<5;j++){
          c.save();c.translate(24,29);c.rotate(j*Math.PI*.4);
          shape('M-2 -2Q-11 -12 -2 -14Q4 -15 6 -11Q1 -9 2 -2Z',wash(0,-14,0,-1,'#effffd','#5de7ff','#2b94ce'),1.2);
          c.restore()
        }
        oval(24,29,4.75,4.75,gold,2);
        flare(51,12,8,'#caffff');flare(59,7,4);
        break;
      case 'gaspump':
        shape('M8 49H55L58 58H5Z',steel());
        line('M17 25V16Q17 11 26 11H44',8);line('M17 25V16Q17 11 26 11H44',3.4,gold);
        shape('M41 5H51V16H41Z',steel(),2.6);
        shape('M34 24Q34 13 46 13Q58 13 58 24V45Q58 52 48 52H34Z',
          wash(34,26,58,26,'#146768','#a4ffcd','#30ba94','#15635e'),3.3);
        shape('M33 18H59V24H33Z M33 43H59V49H33Z',brass(),2.4);
        line('M48 29H54 M48 34H54 M48 39H54',2.5);
        oval(23,36,19.5,19.5,brass(),3.3);oval(23,36,15,15,'#123343',2.4);
        for(let i=0;i<3;i++){
          c.save();c.translate(23,36);c.rotate(i*2*Math.PI/3);
          shape('M-2 1Q-14-7-6-12Q-2-15 5-12Q-1-8 2 0Z',wash(0,-14,0,0,'#e4ffd8','#5bffbb','#168973'),1.7);
          c.restore()
        }
        oval(23,36,4,4,gold,2);
        break;
      case 'wire':
      case 'heavywire': {
        const heavy=kind==='heavywire';
        for(const cable of heavy?['M9 21H55','M9 43H55']:['M9 28Q32 41 55 28']){
          line(cable,16);line(cable,11,heavy?'#ff8122':'#ffcf22');
          c.save();c.translate(0,-2.6);line(cable,2.9,heavy?'#ffce59':'#fff8ad');c.restore()
        }
        for(const x of [7.6,56.4]){
          c.save();c.translate(x,0);c.scale(.8,1);
          shape(heavy?'M-5 11H5V53H-5Z':'M-5 17H5V39H-5Z',brass(),2.8);
          for(const y of heavy?[21,43]:[28]){
            c.save();c.translate(0,y);
            shape('M-5.5 -5H5.5V5H-5.5Z','#4b3941',2);
            line('M-2 -2V1',2.3,chalk);c.restore()
          }
          c.restore()
        }
        c.save();c.translate(5.76,0);c.scale(.82,1);
        if(heavy)shape('M15 19L32 9L49 19V45L32 55L15 45Z',wash(32,9,32,55,'#ffac42','#9e3b24','#ef7023'),3.3);
        else oval(32,32,17,17,brass(),3);
        oval(32,32,13.6,13.6,'#2f2334',1.8);
        shape('M31 14H42L34 28H43L24 50L29 36H21Z',heavy?'#ffb22e':'#fff273',2.1);
        line('M33 18L29 26',2.3,chalk);c.restore();
        break;
      }
      case 'breaker':
        shape('M10 8H46L54 15V52L49 58H12L6 52V13Z',brass(),3.3);
        shape('M11 16H45V50H11Z',wash(12,16,37,50,'#473649','#202236','#45506a'),2.6);
        for(const x of [12,43])for(const y of [12,54])oval(x,y,1.9,1.9,ink);
        shape('M21 20H30L23 30H30L15 46L20 35H14Z','#ffe960',2);
        line('M37 41V23',7);line('M37 41V23',3,'#131022');
        line('M37 40L48 17',11);line('M37 40L48 17',5,gold);
        oval(37,41,6.4,6.4,'#e09d46',2.6);oval(37,41,2.8,2.8,chalk);
        shape('M40 5L58 13Q63 15 59 21L56 25L35 16L36 9Q37 5 40 5Z',
          wash(46,8,40,21,'#ffa052','#ee452a','#a91e21'),3.3);
        line('M41 9L54 15',2.1,chalk);
        break;
      case 'duct':
        shape('M10 19H54V45H10Z',wash(30,19,30,45,'#135558','#98ffde','#3ac395','#185362'),3.3);
        for(const x of [17,28,39]){
          c.save();c.translate(x,0);
          line('M0 19Q6 31 0 45',5.7);line('M0 19Q6 31 0 45',2.7,'#a7e2a8');
          c.restore()
        }
        shape('M4 14H14V50H4Z M50 14H60V50H50Z',brass(),3.2);
        for(const x of [9,55])for(const y of [20,44])oval(x,y,1.8,1.8,umber);
        break;
      case 'gasfilter':
        line('M16 18V11H48V18M32 5V17',7);line('M16 18V11H48V18M32 5V17',3,gold);
        for(const [x,col] of [[16,'#56fbc2'],[32,'#ff799a'],[48,'#ffae37']]){
          c.save();c.translate(x,0);
          shape('M-7 20H7V47H-7Z',wash(-7,0,7,0,'#413349',col,col,'#3f3447'),2.6);
          shape('M-8 16H8V22H-8Z M-8 45H8V51H-8Z',brass(),2.4);
          line('M-3 26V32',2.1,chalk);oval(2,38,1.85,1.85,chalk);c.restore()
        }
        shape('M9 51H55L59 58H5Z',steel(),2.9);
        break;
      case 'gasout':
        shape('M7 26H57Q61 26 61 30V54Q61 58 57 58H7Q3 58 3 54V30Q3 26 7 26Z',brass(),3.5);
        shape('M10 31H54V53H10Z','#16303b',2.3);
        line('M15 36H49 M15 42H49 M15 48H49',3.6,'#78f7c3');
        for(const x of [17,32,47]){
          c.save();c.translate(x,x===32?0:4);
          const jet='M0 22C-10 13 9 10 1 4';
          line(jet,7.5);line(jet,3.8,'#99ffdb');c.restore()
        }
        break;
      case 'pipe': {
        const elbow='M11 45H28Q45 45 45 27V11';
        line(elbow,23);line(elbow,17,'#41637a');line(elbow,12,'#1ca4d2');line(elbow,5,'#89f7ff');
        shape('M5 31H16V59H5Z',brass(),3.2);
        shape('M31 5H59V16H31Z',brass(),3.2);
        line('M9 36V48 M36 9H47',2.5,chalk);
        oval(10.5,54,1.75,1.75,umber);oval(54,10.5,1.75,1.75,umber);
        break;
      }
      case 'outlet':
        shape('M20 43H44L48 57H16Z',steel(),3);
        for(const dir of [-1,1]){
          c.save();c.translate(32,0);c.scale(dir,1);
          line('M10 31Q21 28 21 39',14);line('M10 31Q21 28 21 39',8,'#67c1db');
          shape('M14 37L27 35L29 42L15 44Z',brass(),2.6);
          shape('M22 45Q33 59 23 60Q13 59 22 45Z',wash(21,44,23,61,'#d2ffff','#33cdfc','#226ab7'),2.5);
          oval(21,54,1.5,2.3,chalk);c.restore()
        }
        line('M32 8V21',10);line('M32 8V21',5,gold);
        shape('M21 4H43Q49 8 43 12H21Q15 8 21 4Z','#f0633c',3.2);
        oval(32,31,16,16,brass(),3.5);oval(32,31,12,12,'#143951',2.6);
        fill('M32 21C35 27 40 29 39 35C37 43 24 41 25 34Q25 30 32 21Z',wash(29,21,32,40,'#d4ffff','#64edff','#2f9dea'));
        line('M28 32Q26 36 31 37',2.2,chalk);
        break;
      case 'pump':
        shape('M10 44L42 44L47 56L6 56Z',steel(),3.1);
        shape('M13 17L36 16L37 23L51 23Q59 23 59 36L49 36L47 32L37 32L37 47L13 47Z',brass(),3.2);
        shape('M9 13L38 12L41 21L9 22Z',steel(),2.8);
        shape('M19 6L57 4L58 10L31 10L29 14L18 14Z',bark(),2.7);
        oval(25,34,10,10,'#21526b',2.5);
        line('M25 40V29M20 34L25 29L30 34',3.6,teal);
        line('M45 26L52 26L55 29M10 51L21 51',2.2,chalk);
        shape('M54 38Q66 54 54 56Q43 54 54 38Z',wash(50,42,56,55,'#bdf6ff','#49ccea','#2662ae'),2.5);
        oval(52,49,1.8,2.9,'#e1feff');
        break;
      case 'turret':
        shape('M19 28L40 28L49 57L10 57Z',bark(),3.4);
        line('M17 53L38 35M20 35L43 53',5.4,umber);
        line('M16 54L38 35M20 35L43 53',2.7,'#e69556');
        shape('M11 29L45 29L46 36L10 37Z',brass(),2.8);
        shape('M23 13L50 9L52 23L24 26Z',steel(),3.1);
        shape('M47 7L56 6L60 25L51 26Z',brass(),3);
        line('M38 14L46 13M51 9L54 9L56 18',2.2,chalk);
        oval(22,19,13.5,13.5,brass(),3.3);
        oval(22,19,8,8,'#a83333',2.5);
        oval(20,17,4.5,4.5,'#ff8c54');
        flare(19,15,4);
        break;
      case 'beacon':
      case 'relic':
        if(kind==='relic'){
          shape('M16 49L17 17L31 5L45 17L46 50Z',steel(),3.4);
          shape('M22 48L23 21L31 13L39 21L39 48Z','#2a3853',2.2);
        }else{
          oval(32,29,18.8,18.8,'#19394e',4.9);
          oval(32,29,18.8,18.8,'#16334a',2.2,gold);
        }
        for(const dir of [-1,1]){
          c.save();c.translate(32,0);c.scale(dir,1);
          shape('M9 50Q26 35 21 18L27 15Q32 26 20 51Z',brass(),2.9);
          shape('M19 15L22 6L29 12L25 20Z',teal,2.2);
          c.restore();
        }
        shape('M32 11L43 28L32 43L21 28Z',wash(25,14,36,40,'#ecfff9','#5effea','#2994a7'),2.7);
        fill('M31 16L32 28L24 28Z','#fff');
        fill('M32 28L41 28L32 40Z','#1e7494');
        flare(32,9,6);
        shape('M13 45L51 45L53 51L58 52L59 59L5 59L6 52L11 51Z',steel(),3.2);
        line('M12 52L52 52',2.1,ink);
        for(let u of [19,32,45])oval(u,52,2.7,2.7,gold,1.4);
        break;
      case 'chest':
        shape('M6 51L5 21Q7 12 17 11L49 11Q59 12 59 21L58 51Q35 56 6 51Z',bark(),3.4);
        line('M10 22L55 21M11 41L54 41',2.3,umber);
        for(let u of [12,46]){
          c.save();c.translate(u,0);
          shape('M0 13L7 12L7 52L0 52Z',brass(),2.3);
          c.restore();
        }
        line('M6 30L58 30',3.6);
        shape('M24 24L40 24L39 38L24 38Z',gold,2.7);
        oval(32,30,2.9,3.1,ink);
        line('M32 31L32 35',3,ink);
        break;
      case 'berry':
      case 'fern':
        for(let i=-2;i<=2;i++){
          c.save();c.translate(32,55);c.rotate(i*.45);c.scale(1,1-Math.abs(i)*.18);
          shape('M0 0Q-26-19-1-48Q20-28 0 0Z',wash(-8,-45,8,-9,'#d1ef73','#58af61','#17685e'),2.7);
          line('M0-3L0-40M0-17L6-22M0-26L-6-31',2.3,'#235754');
          c.restore();
        }
        if(kind==='berry')for(let [u,v] of [[17,32],[33,24],[46,35],[30,42]]){
          oval(u,v,8,8,wash(u-5,v-7,u+4,v+6,'#ffb053','#f5494c','#921a44'),2.4);
          oval(u-2,v-3,2.5,1.8,chalk);
        }
        break;
      case 'mushroom':
        shape('M24 28Q31 38 19 54Q33 65 44 54Q34 40 40 29Z',wash(23,31,38,56,'#437790','#d3ffdf','#4aa9bc'),3.2);
        shape('M5 32C5 18 16 5 32 5C47 5 58 15 59 32Q32 44 5 32Z',wash(25,2,38,38,'#97ffe8','#22babf','#285789'),3.3);
        oval(32,32,24,5,'#194162',2.4);
        line('M10 31Q32 36 53 31M18 14Q26 7 36 9',2.5,chalk);
        oval(17,22,3.8,3.3,teal);oval(33,16,3.1,3.1,teal);oval(46,21,4.1,4.1,teal);
        break;
    }
    c.restore();
  }
  window.InkIcons={icon};
})();
