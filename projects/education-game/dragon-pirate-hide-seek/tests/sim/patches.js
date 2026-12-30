// Kai's Pirate Island Hide & Seek — candidate CODE changes, applied to the loaded PK in the sim process only (never to game/js), so the
// playtest can measure a proposal before the team adopts it.   --patch realTap,noRepeat  (hs_extra.js / hs_playtest.js)
//   realTap  : a tap on an already-found (empty) place or on Pip no longer resets the idle clock (world.js pointerDown:
//              call this._touch() only for a peek / the squirrel). Pip still repeats the prompt; the idle nudge + hint still come.
//   emptyHint: like realTap, and the 3rd empty/Pip tap in one ask glows the answer (this._doHint(true)).
//   noRepeat : a round's FIRST ask never repeats the previous round's LAST ask (same promptKey + params), except p.countUp
//              (content.js makeRound: o.avoid → reject the attempt; world.js passes its last ask).
//   noSameLook: a round never shows the same picture (topic + set of friend:clue) as an earlier round of the chapter, whatever
//              the ask order (content.js makeRound: also reject when look(r) is in o.avoidLooks; world.js keeps the chapter's looks
//              next to _roundSigs). Today roundSig includes the ask order, so "big parrot + small parrot" may come back.
//   viCun    : content.js PK.WORDS.vi gets a 6th word Wd('cún', 'dog', 'C') (content.js is re-evaluated in the sim with that
//              one line changed; i18n already lists 'cún' as a dog word). Today VI has 5 words, so a 6-place 'initial' round
//              (ages 6–7) always asks the same 5 animals and dog / mouse / monkey are never asked in Vietnamese.
//   glowRefresh: world.js _doHint: when the answer place ALREADY glows, a non-idle hint (2nd miss / soft taps / manual) tops the glow
//              back up to hintGlowTime instead of doing nothing (today a 2nd miss that lands near the end of an earlier glow gets only
//              what is left of it — sometimes < 1 frame; hs_rules 'miss2NoGlow').
'use strict';
function apply(PK, names) {
  names = (names || '').split(',').filter(Boolean);
  if (names.includes('viCun')) {
    const fs = require('fs'), path = require('path'), vm = require('vm');
    const f = path.join(__dirname, '..', '..', 'game', 'js', 'content.js');
    const src = fs.readFileSync(f, 'utf8'), old = "Wd('dê', 'goat', 'D')]";
    if (src.indexOf(old) < 0) throw new Error('viCun: anchor not found');
    vm.runInThisContext(src.replace(old, "Wd('dê', 'goat', 'D'), Wd('cún', 'dog', 'C')]"), { filename: 'content.js(viCun)' });
  }
  const P = PK.World.prototype;
  if (names.includes('realTap') || names.includes('emptyHint')) {
    const hintToo = names.includes('emptyHint'), down = P.pointerDown;
    P.pointerDown = function (x, y) {
      const t = this._idleT, g = this._idleGap, ask = this.ask, ph = this.phase;
      const r = down.call(this, x, y);
      if ((r === 'empty' || r === 'pip') && ph === 'ask') {
        this._idleT = t; this._idleGap = g;
        if (hintToo) { const k = this.round + ':' + ask; if (this._softKey !== k) { this._softKey = k; this._soft = 0; } if (++this._soft === 3) this._doHint(true); }
      }
      return r;
    };
  }
  if (names.includes('noRepeat')) {
    const mk = PK.Content.makeRound, key = a => a.promptKey + JSON.stringify(a.params);
    const begin = P._beginRound;
    P._beginRound = function () {
      const self = this, orig = PK.Content.makeRound;
      PK.Content.makeRound = function (topic, o) {
        let r = mk(topic, o);
        for (let i = 0; i < 12 && self._lastAskKey && r.asks[0].promptKey !== 'p.countUp' && key(r.asks[0]) === self._lastAskKey; i++) r = mk(topic, o);
        return r;
      };
      try { begin.call(this); } finally { PK.Content.makeRound = orig; }
      this._lastAskKey = key(this.cur.asks[this.cur.asks.length - 1]);
    };
  }
  if (names.includes('noSameLook')) {
    const look = r => r.topic + '|' + r.places.map(p => p.friend + ':' + PK.Content.clueKey(p.clue)).sort().join(',');
    const begin = P._beginRound;
    P._beginRound = function () {
      const self = this, orig = PK.Content.makeRound;
      if (this._lookLevel !== this.sessions + ':' + this.level) { this._lookLevel = this.sessions + ':' + this.level; this._looks = []; }
      PK.Content.makeRound = function (topic, o) {
        let r = orig(topic, o);
        for (let i = 0; i < 20 && self._looks.includes(look(r)); i++) r = orig(topic, o);
        return r;
      };
      try { begin.call(this); } finally { PK.Content.makeRound = orig; }
      this._looks.push(look(this.cur));
    };
  }
  if (names.includes('glowRefresh')) {
    const dh = P._doHint;
    P._doHint = function (fromIdle) {
      const f = this._answerF(), a = f && this.placeById(f.home);
      if (a && a._glowT > 0 && !fromIdle) { a._glowT = Math.max(a._glowT, this.cfg.hintGlowTime); return null; }
      return dh.call(this, fromIdle);
    };
  }
  return names;
}
module.exports = { apply };
