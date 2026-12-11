// Bibi's Rain Trails — loads the classic browser scripts into a node `vm` sandbox with a fake `window` (no document:
// headless). Mechanics scripts only (rng, trace, content, world, bot — weather.js is the environment artist's and has its own test).
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const JS = path.join(__dirname, '..', '..', 'game', 'js');
const DEFAULT = ['rng.js', 'trace.js', 'content.js', 'world.js', 'bot.js'];

/** Path of a game script. */
function resolve(f) { return path.isAbsolute(f) ? f : path.join(JS, f); }

function load(files) {
  const sandbox = { console, Math, Date, JSON };
  sandbox.window = sandbox;            // window === global, like a browser
  vm.createContext(sandbox);
  for (const f of files || DEFAULT) {
    const p = resolve(f);
    vm.runInContext(fs.readFileSync(p, 'utf8'), sandbox, { filename: path.basename(p) });
  }
  return sandbox.RT;
}
module.exports = { load, DEFAULT, JS, resolve };
