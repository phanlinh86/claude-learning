/* DDO.Storage — tiny key/value store.
 * In the Windows app it is backed by files in %APPDATA%\DrizzlesDeepOrchard\data (via functions the
 * Go host binds: ddStoreAll / ddStoreSet / ddStoreDel). In a plain browser it falls back to
 * localStorage. Values are strings; helpers for JSON. All reads come from an in-memory cache. */
(function (DDO) {
  'use strict';
  const PREFIX = 'ddo:';
  const S = {
    native: false,
    cache: {},
    _seq: {},
    async init() {
      this.native = typeof window.ddStoreSet === 'function' && typeof window.ddStoreAll === 'function';
      if (this.native) {
        try { this.cache = (await window.ddStoreAll()) || {}; }
        catch (e) { console.warn('native store failed, using localStorage', e); this.native = false; }
      }
      if (!this.native) {
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith(PREFIX)) this.cache[k.slice(PREFIX.length)] = localStorage.getItem(k);
          }
        } catch (e) { /* storage blocked: memory only */ }
      }
    },
    get(k, def) { return Object.prototype.hasOwnProperty.call(this.cache, k) ? this.cache[k] : def; },
    getJSON(k, def) { try { const v = this.get(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
    /* Save a value. Returns a Promise<boolean>; on failure the value is NOT kept in memory either,
     * so what the player sees always matches what will be there after a restart. */
    set(k, v) {
      v = String(v);
      const prev = this.cache[k];
      this.cache[k] = v;
      const seq = (this._seq[k] = (this._seq[k] || 0) + 1);
      // roll back only if this is still the latest write for that key (an older write failing late
      // must not wipe a newer, successful value)
      const fail = () => {
        if (this._seq[k] === seq) { if (prev === undefined) delete this.cache[k]; else this.cache[k] = prev; }
        return false;
      };
      if (this.native) {
        return Promise.resolve(window.ddStoreSet(k, v))
          .then(ok => ok === false ? fail() : true)
          .catch(e => { console.warn('store set', k, e); return fail(); });
      }
      try { localStorage.setItem(PREFIX + k, v); return Promise.resolve(true); }
      catch (e) { console.warn('localStorage full or blocked', e); return Promise.resolve(fail()); }
    },
    setJSON(k, v) { return this.set(k, JSON.stringify(v)); },
    /* Delete a value. Returns a Promise<boolean>. */
    del(k) {
      const prev = this.cache[k];
      delete this.cache[k];
      const seq = (this._seq[k] = (this._seq[k] || 0) + 1);
      // like set(): a failed delete puts the old value back, unless a newer write for that key happened since
      const fail = () => {
        if (this._seq[k] === seq && prev !== undefined) this.cache[k] = prev;
        return false;
      };
      if (this.native) {
        return Promise.resolve(window.ddStoreDel(k)).then(ok => ok === false ? fail() : true)
          .catch(e => { console.warn('store del', k, e); return fail(); });
      }
      try { localStorage.removeItem(PREFIX + k); return Promise.resolve(true); } catch (e) { return Promise.resolve(fail()); }
    }
  };
  DDO.Storage = S;
})(window.DDO = window.DDO || {});
