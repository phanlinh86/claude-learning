// Sudoku Studio — loads the classic browser scripts into a node vm sandbox with a fake `window`.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const JS = path.join(__dirname, '..', '..', 'game', 'js');

/** Load game scripts (default: the pure-logic ones) and return window.SDK. `extra` adds globals. */
function load(files, extra) {
  const sandbox = Object.assign({ console, setTimeout, clearTimeout, performance }, extra || {});
  sandbox.window = sandbox;            // window === global, like a browser
  vm.createContext(sandbox);
  for (const f of files || ['rng.js', 'sudoku.js', 'bot.js', 'ambient.js']) {
    const p = path.join(JS, f);
    if (!fs.existsSync(p)) continue;
    vm.runInContext(fs.readFileSync(p, 'utf8'), sandbox, { filename: f });
  }
  return sandbox.SDK;
}
module.exports = { load };
