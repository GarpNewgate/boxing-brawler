// Save file and updates for the PC app. Plain Node, so it can be tested without a window.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { unzipSync, strFromU8 } = require('fflate');
const read = f => { try { return fs.readFileSync(f); } catch (e) { return null; } }, number = b => b ? parseInt(String(b).trim(), 10) || 0 : 0;
const good = b => { try { const o = JSON.parse(String(b)); return !!o && typeof o === 'object' && !Array.isArray(o) && 'bounty' in o; } catch (e) { return false; } };

// save.json, plus the one before it (save.bak). Written beside the old one and swapped in, so a crash never leaves half a file.
class Saves {
  constructor(dir) { this.dir = dir; this.live = path.join(dir, 'save.json'); this.old = path.join(dir, 'save.bak'); fs.mkdirSync(dir, { recursive: true }); }
  read() { for (const f of [this.live, this.old]) { const b = read(f); if (b && good(b)) return String(b); } return ''; }
  script() { const s = this.read(); return s ? `window.SAVED = ${s};` : ''; }
  write(s) {
    if (typeof s !== 'string' || s.length > 1 << 20 || !good(s)) return false; const n = path.join(this.dir, 'save.new'), h = fs.openSync(n, 'w'); try { fs.writeSync(h, s); fs.fsyncSync(h); } finally { fs.closeSync(h); }
    if (good(read(this.live))) fs.copyFileSync(this.live, this.old); fs.renameSync(n, this.live); return true;
  }
}

class Updates {
  constructor(packed, root, key) { this.packed = packed; this.root = root; this.live = path.join(root, 'game'); this.key = key; }
  version(d) { return fs.existsSync(path.join(d, 'index.html')) ? number(read(path.join(d, 'version.txt'))) : 0; }
  dir() { return this.version(this.live) > this.version(this.packed) ? this.live : this.packed; }
  have() { return this.version(this.dir()); }
  address() { const s = String(read(path.join(this.dir(), 'update-url.txt')) || '').trim(); return s.startsWith('https://') ? s : ''; }
  drop() { fs.rmSync(this.live, { recursive: true, force: true }); }
  install(zip, sig) { // returns the new version, or throws with a message for the player. The old game stays until the new one is complete
    if (!crypto.verify('sha256', zip, this.key, sig)) throw new Error('This update is damaged or was not made by the game\'s maker');
    const all = unzipSync(zip), next = path.join(this.root, 'game.new'); fs.rmSync(next, { recursive: true, force: true }); fs.mkdirSync(next, { recursive: true });
    try {
      for (const [n, b] of Object.entries(all)) { if (n.endsWith('/') || n.startsWith('META-INF/')) continue; if (!/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(n)) throw new Error('That is not a game update'); fs.writeFileSync(path.join(next, n), b); }
      const v = this.version(next); if (!v) throw new Error('That is not a game update'); if (v <= this.have()) throw new Error(`You already have version ${this.have()}`);
      this.drop(); fs.renameSync(next, this.live); return v;
    } finally { fs.rmSync(next, { recursive: true, force: true }); }
  }
}
module.exports = { Saves, Updates, good, number };
