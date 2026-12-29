/* Sudoku Studio — SDK.RNG: small, fast, seeded PRNG (mulberry32).
 * Same seed => same sequence on every platform, which is what makes the puzzle generator,
 * the bot and the ambient motion deterministic.
 *
 *   const r = SDK.RNG(1234);      // `new SDK.RNG(1234)` works too; strings are hashed (FNV-1a)
 *   r.next()        // float in [0,1)
 *   r.int(n)        // integer in [0,n)          r.int(a, b) = integer in [a,b] (inclusive)
 *   r.range(a, b)   // float in [a,b)
 *   r.pick(arr)     // random element
 *   r.shuffle(arr)  // Fisher–Yates in place, returns arr
 *   r.chance(p)     // true with probability p
 *   r.fork(name)    // independent child generator (same parent seed + name => same child)
 */
(function (SDK) {
  'use strict';
  var M = Math;

  function hashSeed(seed) {
    if (typeof seed === 'number' && isFinite(seed)) return (seed >>> 0) || 0x9e3779b9;
    var s = String(seed), h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = M.imul(h, 0x01000193); }
    return (h >>> 0) || 0x9e3779b9;
  }

  function RNG(seed) {
    if (!(this instanceof RNG)) return new RNG(seed);
    this.seed = hashSeed(seed === undefined ? Date.now() : seed);
    this.state = this.seed;
  }
  RNG.hash = hashSeed;

  RNG.prototype.next = function () {
    var t = (this.state = (this.state + 0x6d2b79f5) >>> 0);
    t = M.imul(t ^ (t >>> 15), t | 1);
    t ^= t + M.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  RNG.prototype.int = function (a, b) {
    if (b === undefined) return M.floor(this.next() * a);
    return a + M.floor(this.next() * (b - a + 1));
  };
  RNG.prototype.range = function (a, b) { return a + (b - a) * this.next(); };
  RNG.prototype.pick = function (arr) { return arr[M.floor(this.next() * arr.length)]; };
  RNG.prototype.chance = function (p) { return this.next() < p; };
  RNG.prototype.shuffle = function (arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = M.floor(this.next() * (i + 1)), t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  };
  RNG.prototype.fork = function (name) {
    return new RNG(M.imul(this.seed ^ hashSeed(name === undefined ? 1 : name), 0x9e3779b1) >>> 0);
  };

  SDK.RNG = RNG;
})(window.SDK = window.SDK || {});
