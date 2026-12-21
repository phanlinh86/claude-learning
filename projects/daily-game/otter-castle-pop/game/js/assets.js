/* TFT.Assets — loads default SVG art, player-chosen pictures, and caches pre-rasterized sprites.
 * Sprites are rasterized once at (logical size × render scale) so drawing stays fast and crisp. */
(function (TFT) {
  'use strict';
  const SEASONS = ['cellar', 'banquet', 'clock', 'belfry'];   // the four floors of the castle tower
  const LAYERS = ['sky', 'far', 'haze', 'ground'];
  const D = 'assets/default/';
  const files = { icon: D + 'icon.svg', board: D + 'board.svg', bubble: D + 'bubble.svg', box: D + 'box.svg',
    jump: D + 'jump.svg', magnet: D + 'magnet.svg', cauldron: D + 'cauldron.svg', heart_full: D + 'heart_full.svg',
    heart_empty: D + 'heart_empty.svg', pumpkin: D + 'pumpkin.svg', pumpkin_2: D + 'pumpkin_2.svg' };
  ['skate', 'push', 'jump', 'ball', 'happy', 'bonk'].forEach(f => { files['tilly_' + f] = D + 'tilly_' + f + '.svg'; });
  ['gold', 'mint', 'rose'].forEach(m => { files['firefly_' + m] = D + 'firefly_' + m + '.svg'; });
  ['sparkle', 'twinkle', 'dust', 'droplet', 'mote', 'shoot', 'spark', 'star', 'crumb', 'flake', 'leaf', 'fluff', 'bird', 'drip']
    .forEach(p => { files['p_' + p] = D + 'particles/' + p + '.svg'; });
  SEASONS.forEach(s => LAYERS.forEach(l => { files[s + '_' + l] = D + 'zones/' + s + '/' + l + '.svg'; }));
  const LAYER_SIZE = { sky: [960, 540], far: [960, 540], haze: [960, 220], ground: [960, 540] };
  /* fallback palette (zones/palette.json overrides it when present) */
  const PALETTE = {
    cellar: { banner: '#c9843a', accent: '#ffd08a', hud: '#4a2c18', sky: '#7a5a42', skyTop: '#3e2a1e', tint: '#d9a77a' },
    banquet: { banner: '#c8413e', accent: '#ffd36a', hud: '#5a1820', sky: '#6e2a34', skyTop: '#3a1220', tint: '#e0a070' },
    clock: { banner: '#2f9a94', accent: '#ffcf7a', hud: '#1e4a4e', sky: '#3e5a64', skyTop: '#2a2440', tint: '#c8a080' },
    belfry: { banner: '#6a5ad0', accent: '#c8c0ff', hud: '#221c50', sky: '#2a2450', skyTop: '#120e2e', tint: '#b8a8d8' }
  };

  const SLOTS = [
    { id: 'hero', name: 'Tilly', kind: 'char', box: [96, 80] },
    { id: 'firefly', name: 'Firefly', kind: 'char', box: [36, 36] },
    { id: 'pumpkin', name: 'Pumpkin', kind: 'char', box: [40, 40] },
    { id: 'bg_cellar', name: 'Candle Cellar', kind: 'bg', season: 0 },
    { id: 'bg_banquet', name: 'Banquet Hall', kind: 'bg', season: 1 },
    { id: 'bg_clock', name: 'Clockwork Attic', kind: 'bg', season: 2 },
    { id: 'bg_belfry', name: 'Moonlit Belfry', kind: 'bg', season: 3 }
  ];

  function loadImage(src) {
    return new Promise(resolve => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => { console.warn('missing image', src); resolve(null); };
      img.src = src;
    });
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return c;
  }

  /* Turn a player's picture into the sprite source for a slot.
   * shape 'circle' → round sticker with a white border (great for faces / photos). */
  function processCustom(img, shape) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (shape === 'circle') {
      const s = Math.min(iw, ih), R = 512;
      const c = makeCanvas(R, R), g = c.getContext('2d');
      const border = R * 0.045;
      g.save();
      g.beginPath(); g.arc(R / 2, R / 2, R / 2 - border, 0, Math.PI * 2); g.clip();
      g.drawImage(img, (iw - s) / 2, (ih - s) / 2, s, s, 0, 0, R, R);
      g.restore();
      g.lineWidth = border * 2; g.strokeStyle = '#ffffff';
      g.beginPath(); g.arc(R / 2, R / 2, R / 2 - border, 0, Math.PI * 2); g.stroke();
      g.lineWidth = border * 0.45; g.strokeStyle = 'rgba(60,40,20,.55)';
      g.beginPath(); g.arc(R / 2, R / 2, R / 2 - border * 0.25, 0, Math.PI * 2); g.stroke();
      return c;
    }
    const c = makeCanvas(iw, ih);
    c.getContext('2d').drawImage(img, 0, 0);
    return c;
  }

  /* True when all four corners of the picture are opaque (a photo rather than a cut-out). */
  async function isOpaque(src) {
    const img = await loadImage(src);
    if (!img) return false;
    const c = makeCanvas(img.naturalWidth, img.naturalHeight), g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const w = c.width - 1, h = c.height - 1;
    try {
      return [[0, 0], [w, 0], [0, h], [w, h]].every(([x, y]) => g.getImageData(x, y, 1, 1).data[3] > 250);
    } catch (e) { return false; }
  }

  /* Downscale a file the player picked to something small enough to store. */
  function fileToDataURL(file, kind) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type)) { reject(new Error('Please choose a picture file (PNG, JPG, GIF, WebP…).')); return; }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const max = kind === 'bg' ? [1280, 720] : [512, 512];
        const k = Math.min(1, max[0] / img.naturalWidth, max[1] / img.naturalHeight);
        const c = makeCanvas(img.naturalWidth * k, img.naturalHeight * k);
        const g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        // Backgrounds are opaque → JPEG keeps them small. Characters may have transparency → PNG.
        // (WebP keeps transparency at a fraction of PNG's size; fall back to PNG if unsupported.)
        let out = kind === 'bg' ? c.toDataURL('image/jpeg', 0.85) : c.toDataURL('image/webp', 0.9);
        if (kind !== 'bg' && !out.startsWith('data:image/webp')) out = c.toDataURL('image/png');
        resolve(out);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That picture could not be opened.')); };
      img.src = url;
    });
  }

  const A = {
    SEASONS, SLOTS, LAYERS, LAYER_SIZE, files, palette: PALETTE,
    img: {},           // key -> HTMLImageElement (defaults)
    customSrc: {},     // slot -> HTMLImageElement (as stored)
    custom: {},        // slot -> processed canvas
    scale: 1,
    _cache: new Map(),

    /* P4: only what the first screen needs blocks start-up (characters, particles, cellar);
     * banquet/clock/belfry art streams in behind the title screen. */
    async loadAll(onProgress) {
      const keys = Object.keys(files);
      const later = k => /^(banquet|clock|belfry)_/.test(k);
      // zones/palette.json (XHR rather than fetch: also works from file:// in the test runs)
      this.palReady = new Promise(res => {
        try {
          const x = new XMLHttpRequest();
          x.open('GET', D + 'zones/palette.json'); x.timeout = 1500;
          x.onload = () => {
            try { const p = JSON.parse(x.responseText); SEASONS.forEach(n => { if (p && p[n]) PALETTE[n] = Object.assign({}, PALETTE[n], p[n]); }); } catch (e) { /* keep the fallback */ }
            res();
          };
          x.onerror = x.ontimeout = () => res();
          x.send();
        } catch (e) { res(); }
      });
      let done = 0;
      const one = async k => { this.img[k] = await loadImage(files[k]); done++; if (onProgress) onProgress(done / keys.length); };
      this.restLoaded = Promise.all(keys.filter(later).map(one)).then(() => this.warmSeason(1));
      await Promise.all(keys.filter(k => !later(k)).map(one));
      await Promise.race([this.palReady, new Promise(r => setTimeout(r, 800))]);
      await this.loadCustom();
    },

    async loadCustom() {
      const S = TFT.Storage;
      await Promise.all(SLOTS.map(async s => {
        const data = S.get('img_' + s.id);
        if (!data) { delete this.customSrc[s.id]; delete this.custom[s.id]; return; }
        const img = await loadImage(data);
        if (!img) { delete this.custom[s.id]; return; }
        this.customSrc[s.id] = img;
        this.custom[s.id] = processCustom(img, s.kind === 'bg' ? 'fit' : S.get('shape_' + s.id, 'fit'));
      }));
      this._cache.clear(); this._thumbs = {};
    },

    async setCustom(slotId, file) {
      const slot = SLOTS.find(s => s.id === slotId);
      const data = await fileToDataURL(file, slot.kind);
      const ok = await TFT.Storage.set('img_' + slotId, data);
      if (!ok) throw new Error('Not enough room to save that picture. Try resetting another picture first.');
      // photos (opaque corners) look best as a round sticker; cut-outs with transparency stay whole
      if (slot.kind === 'char') TFT.Storage.set('shape_' + slotId, (await isOpaque(data)) ? 'circle' : 'fit');
      await this.loadCustom();
    },
    setShape(slotId, shape) {
      TFT.Storage.set('shape_' + slotId, shape);
      const src = this.customSrc[slotId];
      if (src) this.custom[slotId] = processCustom(src, shape);
      this._cache.clear(); if (this._thumbs) delete this._thumbs[slotId];
    },
    clearCustom(slotId) {
      TFT.Storage.del('img_' + slotId); TFT.Storage.del('shape_' + slotId);
      delete this.customSrc[slotId]; delete this.custom[slotId];
      this._cache.clear(); if (this._thumbs) delete this._thumbs[slotId];
    },
    /* Small preview image (data URL) for the Change Pictures cards — cached, cheap to redraw. */
    thumb(slotId) {
      const src = this.custom[slotId]; if (!src) return '';
      this._thumbs = this._thumbs || {};
      const key = slotId + '|' + (TFT.Storage.get('shape_' + slotId, '') || '') + '|' + src.width + 'x' + src.height;
      if (this._thumbs[slotId] && this._thumbs[slotId].key === key) return this._thumbs[slotId].url;
      const k = Math.min(1, 240 / src.width, 160 / src.height);
      const c = makeCanvas(src.width * k, src.height * k);
      c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
      const url = c.toDataURL('image/png');
      this._thumbs[slotId] = { key, url };
      return url;
    },
    hasCustom(slotId) { return !!this.custom[slotId]; },

    setScale(s) {
      s = Math.max(0.5, Math.min(4, s));
      if (Math.abs(s - this.scale) > 0.01) {
        this.scale = s; this._cache.clear(); this._wq.length = 0;
      }
    },

    /* P1: rasterize sprites ahead of time in idle callbacks (one or two per callback) instead of inside a frame. */
    _wq: [],
    warm(list) {
      for (const [key, w, h] of list) {
        const ck = key + '|' + Math.round(w * 4) + '|' + Math.round(h * 4);
        if (!this._cache.has(ck) && !this._wq.some(q => q[3] === ck)) this._wq.push([key, w, h, ck]);
      }
      this._pump();
    },
    warmSeason(s) {
      const n = SEASONS[s];
      this.warm(LAYERS.map(l => [n + '_' + l, LAYER_SIZE[l][0], LAYER_SIZE[l][1]]));
    },
    _pump() {
      if (this._wt || !this._wq.length) return;
      const ric = window.requestIdleCallback || (f => setTimeout(() => f({ timeRemaining: () => 10 }), 50));
      this._wt = ric(dl => {
        this._wt = 0;
        do {
          const [key, w, h, ck] = this._wq.shift();
          if (this._cache.has(ck)) continue;
          const c = this._raster(key, w, h, ck);
          // force the recorded SVG draw to actually rasterize now (canvas 2D defers work until the canvas is read)
          if (c) { const p = this._probe || (this._probe = makeCanvas(1, 1).getContext('2d')); p.drawImage(c, 0, 0, 1, 1); }
        } while (this._wq.length && dl.timeRemaining() > 12);
        this._pump();
      }, { timeout: 250 });   // a busy machine never goes idle: still finish within ~1-2 s, one layer per frame
    },

    /* Rasterized sprite for a default key or 'custom:<slot>' at logical size w×h. */
    sprite(key, w, h) {
      const ck = key + '|' + Math.round(w * 4) + '|' + Math.round(h * 4);
      let c = this._cache.get(ck);
      if (c) return c;
      return this._raster(key, w, h, ck);
    },
    _raster(key, w, h, ck) {
      const src = key.startsWith('custom:') ? this.custom[key.slice(7)] : this.img[key];
      if (!src) return null;
      const c = makeCanvas(w * this.scale, h * this.scale);
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(src, 0, 0, c.width, c.height);
      this._cache.set(ck, c);
      return c;
    },

    /* Fit a custom picture inside a box keeping its aspect ratio. */
    fit(slotId, bw, bh) {
      const c = this.custom[slotId];
      if (!c) return [bw, bh];
      const k = Math.min(bw / c.width, bh / c.height);
      return [c.width * k, c.height * k];
    },

    /* Drop cached season layers we are not using, to keep memory low. */
    trimSeasons(keep) {
      for (const k of this._cache.keys()) {
        const s = SEASONS.findIndex(n => k.startsWith(n + '_'));
        if (s >= 0 && !keep.includes(s)) this._cache.delete(k);
      }
    }
  };
  TFT.Assets = A;
})(window.TFT = window.TFT || {});
