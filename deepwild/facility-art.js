// Use the same animated structures as the colony. Their origin is the floor,
// so centre each silhouette in the 200 × 200 guide canvas, including its
// moving parts, plumes and sparks. Single-tile fittings use the default frame.
const FacilitySpecimen=(()=>{
  // [longest side, centre height above the floor, optional horizontal offset]
  const frames={
    camp:[76,36],ladder:[18,8],torch:[29,14],fire:[39,13.5],
    farm:[17,8],ranch:[32,16],door:[32,16],bed:[28,7.5],kitchen:[40,19.5],
    locker:[27,13.5],mill:[30,13],battery:[26,13],lamp:[32,16,-1],
    cooler:[25,12.5,1],radiator:[27,12.5],turbine:[36,18,-1],
    desk:[30,14],bench:[31,10.5],vent:[37,18],scrubber:[37,18,-4],
    gasgen:[30,13],pump:[30,13],outlet:[37,10.5],
    turret:[29,14.5,2],beacon:[40,20]
  };
  const fitting=[16,8];
  function draw(ctx,key,time=0){
    const [span,height,x=0]=frames[key]||fitting;
    const scale=176/span;
    ctx.save();
    ctx.translate(100,100);
    ctx.scale(scale,scale);
    if(wallPlanKind(key))InkIcons.icon(ctx,key,0,0);
    else{
      const art=Colony.facilities.includes(key)?FacilityArt:InkProps;
      art.prop(ctx,key,-x,height,time,key==='door'?0:1)
    }
    ctx.restore()
  }
  return {draw}
})();
