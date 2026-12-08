// scratch loader: node tests/sim/<x>.js
const fs = require('fs'), path = require('path'), vm = require('vm');
module.exports = function load(files) {
  const sb = { console, Math, JSON }; sb.window = sb; vm.createContext(sb);
  for (const f of files || ['rng.js', 'world.js', 'weather.js', 'bot.js']) {
    const p = path.join(__dirname, '..', '..', 'game', 'js', f);
    if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: f });
  }
  return sb.PRS;
};
