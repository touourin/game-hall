// The grip is the origin. Both character rigs use 10 units per pixel
// and mirror the entire pose when facing left, including the bore and its ray.
(() => {
  'use strict';
  const ink='#1c2031', paths=new Map();
  function aim(u,v,tx,ty,facing,time,upgraded){
    const dir=Math.sign(tx-u)||facing;
    const dx=10*Math.abs(tx-u),dy=10*(ty-v);
    // Raise the grip beside the helmet on steep shots. Aim at the near edge
    // of that same tile so the beam never starts behind the character's face.
    const steep=Math.min(1,Math.abs(dy+80)/(dx+35));
    const x=35+steep*32, y=-79+Math.sign(dy+80)*steep*19+Math.sin(time*7);
    const along=Math.max(dx,steep*54)-x;
    const angle=Math.atan2(dy-y,along), length=Math.hypot(along,dy-y);
    const end=length-Math.min(51,length*.17);
    return {dir,x,y,angle,end,time,upgraded}
  }

  function halo(c,x,r,color){
    const bloom=c.createRadialGradient(x,0,0,x,0,r);
    bloom.addColorStop(0,color);bloom.addColorStop(1,'#18dcff00');
    c.fillStyle=bloom;c.fillRect(x-r,-r,r*2,r*2)
  }
  function beam(c,start,{end,time,upgraded}){
    const pulse=.5+.5*Math.sin(time*21);
    c.save();
    c.lineCap='round';
    c.beginPath();c.moveTo(start,0);c.lineTo(end,0);
    function strand(width,color){
      c.lineWidth=width;c.strokeStyle=color;c.stroke()
    }
    strand(46+5*pulse,'#04b4ff31');
    strand(24+4*pulse,'#05e4ff9c');
    strand(upgraded?16:13,'#66ffff');
    strand(upgraded?8:6,'#f7ffff');
    if(end-start>180){
      const energy=(time*2.8)%1, x=start+energy*(end-start);
      halo(c,x,15+18*Math.sin(energy*Math.PI),'#edffffff')
    }
    halo(c,start,42+pulse*5,'#5dfffbe0');
    halo(c,end,87+pulse*10,'#16ebffce');
    // Short streaks explode back from the rock face. Time comes from the
    // simulation, never Math.random(), so a paused frame is perfectly still.
    c.translate(end,0);
    for(let i=0;i<7;i++){
      const t=(time*3+i*.618)%1, angle=(i%2?1:-1)*(.35+(i*3%7)*.22);
      const distance=30+(62+i%3*21)*t;
      c.save();c.rotate(angle);c.globalAlpha*=1-t*t;
      c.strokeStyle=i%2?'#dcffff':'#ffd378';c.lineWidth=7-3*t;
      c.beginPath();c.moveTo(-distance,0);c.lineTo(-distance+23*(1-t),0);c.stroke();
      c.restore()
    }
    c.scale(1+pulse*.25,1+pulse*.25);
    c.fillStyle='#ffffff';c.beginPath();c.moveTo(0,-39);
    c.quadraticCurveTo(4,-5,25,0);c.quadraticCurveTo(4,5,0,39);
    c.quadraticCurveTo(-4,5,-27,0);c.quadraticCurveTo(-4,-5,0,-39);c.fill();
    c.restore()
  }

  // Shared with the unpowered belt model and the toolbar icon.
  function emitter(c,shot){
    const size=shot?Math.min(1,shot.end/107):1;
    if(shot)beam(c,77*size,shot);
    c.save();
    c.scale(size,size);c.lineJoin=c.lineCap='round';
    function plate(path,fill,edge=ink,width=4){
      let p=paths.get(path);
      if(!p){p=new Path2D(path);paths.set(path,p)}
      if(fill){c.fillStyle=fill;c.fill(p)}
      if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke(p)}
    }
    const bronze=c.createLinearGradient(0,-20,0,20);
    bronze.addColorStop(0,'#ffea8d');bronze.addColorStop(.48,'#ee9138');bronze.addColorStop(1,'#a4492c');
    const steel=c.createLinearGradient(0,-18,0,16);
    steel.addColorStop(0,'#ffffe6');steel.addColorStop(.5,'#b6d2d4');steel.addColorStop(1,'#43546c');
    plate('M-13 -6 L12 -5 L7 23 L-14 21Z','#45445c');
    plate('M-24 -10 Q-23 -17 -15 -17 H-2 V11 H-17 Q-25 11 -24 -10Z',steel);
    plate('M-11 -19 H26 L39 -10 H64 V10 H41 L27 17 H-5Z',shot?.upgraded?steel:bronze);
    plate('M-5 -14 H23 L29 -10',null,'#fff8ca',3);
    plate('M12 -7 H38 L42 0 L34 9 H12Z','#143655',ink,3);
    plate('M18 -3 H34 L31 4 H17Z','#68fdf1',null);
    plate('M44 -14 H72 V14 H44Z','#215978');
    plate('M50 -12 V11 M59 -12 V11',null,'#75ffff',4.8);
    plate('M65 -19 H75 L80 -11 V11 L75 19 H65Z',bronze);
    plate('M74 -12 Q86 -10 81 9 L75 13Z',shot?'#fff':'#61fffb',ink,2.8);
    if(shot)halo(c,80,21,'#c4fffdff');
    c.restore()
  }
  const firing=r=>r.job?.kind==='dig'&&!r.path.length&&r.progress>0;
  window.LaserArt={aim,emitter,firing};
})();
