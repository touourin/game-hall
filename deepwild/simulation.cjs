'use strict';
const fs = require('node:fs');

// One load order for the browser bundle, the co-op worker and headless tests.
// The scripts share a lexical scope inside each simulation.
const modules = Object.freeze([
  'liquid','gas','thermal','heat','ducts','plumbing','power','world','paths','rooms',
  'game','husbandry','wildlife','capture','expedition','survey','residents','ore',
  'colony','vision','decisions',
]);

function source(files = modules) {
  return files.map(name => fs.readFileSync(__dirname+'/'+name+'.js','utf8')).join('\n;\n');
}

module.exports = { modules, source };
