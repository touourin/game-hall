const fs = require('node:fs');
const read = f => fs.readFileSync(__dirname+'/'+f,'utf8');
const scripts = [
  ...require('./simulation.cjs').modules,
  'laser-art','actors','structures','icons','score','audio','space-art','workers-art','agro-art','facilities',
  'landscape','power-view',
  'render','gas-trial','power-trial','heat-trial','agri-trial','power-ui','planet-ui','people-ui','resident-book',
  'fluid-art','strata-art','fluid-guide','strata-guide','blueprints',
  'facility-art','facility-notes','facility-guide','field-guide','colony-ui','coop','ui',
];
function buildPage(hall=false) {
  const plates = {};
  for(const key of ['title','valley','cave','trees','soil']){
    const data = fs.readFileSync(__dirname+'/art/'+key+'.webp');
    plates[key] = 'data:image/webp;base64,'+data.toString('base64');
  }
  const files = hall ? ['hall-bridge',...scripts] : scripts;
  const laser = fs.readFileSync(__dirname+'/art/mining-laser.wav').toString('base64');
  const code = files.map(k=>read(k+'.js')).join('\n;\n');
  new Function(code);
  const example = name => JSON.stringify(JSON.parse(read(name+'.json'))).replaceAll('<','\\u003c');
  const game = 'const laserSample='+JSON.stringify(laser)+';\nconst plates='+JSON.stringify(plates)+';\nconst villageExample='+example('开拓队示例')
    +',planetExample='+example('苔海星据点示例')+',waterExample='+example('水利演练')+';\n'+code;
  const style = ['theme','colony','people','planet','field-guide','facility-guide'].map(k=>read(k+'.css')).join('\n');
  return read('shell.html').replace('/*STYLE*/',()=>style).replace('/*GAME*/',()=>game);
}
module.exports = {buildPage};
if (require.main === module) fs.writeFileSync(__dirname+'/index.html',buildPage());
