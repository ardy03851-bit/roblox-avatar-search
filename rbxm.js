// Minimal Roblox model (.rbxm / .rbxmx) parser: returns a tree of {cls, props, children}.
const td = new TextDecoder();

function lz4(src, outLen) {
  const out = new Uint8Array(outLen); let i = 0, o = 0;
  while (i < src.length) {
    const t = src[i++]; let lit = t >> 4;
    if (lit === 15) { let b; do { b = src[i++]; lit += b; } while (b === 255); }
    for (let k = 0; k < lit; k++) out[o++] = src[i++];
    if (i >= src.length) break;
    const off = src[i] | (src[i + 1] << 8); i += 2;
    let ml = t & 15; if (ml === 15) { let b; do { b = src[i++]; ml += b; } while (b === 255); }
    ml += 4; let p = o - off;
    for (let k = 0; k < ml; k++) out[o++] = out[p++];
  }
  return out;
}

class R {
  constructor(u8) { this.u = u8; this.v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); this.p = 0; }
  u32() { const x = this.v.getUint32(this.p, true); this.p += 4; return x; }
  u8_() { return this.u[this.p++]; }
  str() { const n = this.u32(); const s = td.decode(this.u.subarray(this.p, this.p + n)); this.p += n; return s; }
  f32() { const x = this.v.getFloat32(this.p, true); this.p += 4; return x; }
}
// interleaved arrays of 4-byte values (bytes of each value are split across 4 planes)
function inter(r, n) {
  const out = new Uint32Array(n), base = r.p;
  for (let i = 0; i < n; i++) out[i] = ((r.u[base + i] << 24) | (r.u[base + n + i] << 16) | (r.u[base + 2 * n + i] << 8) | r.u[base + 3 * n + i]) >>> 0;
  r.p += 4 * n; return out;
}
const zz = (x) => (x >>> 1) ^ -(x & 1);
const rf = (x) => { const b = new DataView(new ArrayBuffer(4)); b.setUint32(0, ((x >>> 1) | (x << 31)) >>> 0); return b.getFloat32(0); };
const ints = (r, n) => Array.from(inter(r, n), zz);
const floats = (r, n) => Array.from(inter(r, n), rf);
function refs(r, n) { const a = ints(r, n); for (let i = 1; i < n; i++) a[i] += a[i - 1]; return a; }

// rotation ids -> matrices (common ones)
const ROT = {2:[1,0,0,0,1,0,0,0,1],3:[1,0,0,0,0,-1,0,1,0],5:[1,0,0,0,-1,0,0,0,-1],6:[1,0,0,0,0,1,0,-1,0],7:[0,1,0,1,0,0,0,0,-1],9:[0,0,1,1,0,0,0,1,0],10:[0,-1,0,1,0,0,0,0,1],12:[0,0,-1,1,0,0,0,-1,0],13:[0,1,0,0,0,1,1,0,0],14:[0,0,-1,0,1,0,1,0,0],16:[0,-1,0,0,0,1,-1,0,0],18:[0,0,1,0,-1,0,1,0,0],19:[0,1,0,-1,0,0,0,0,1],20:[0,0,-1,-1,0,0,0,1,0],22:[0,-1,0,-1,0,0,0,0,-1],23:[0,0,1,-1,0,0,0,-1,0],
 4:[1,0,0,0,0,-1,0,1,0],8:[0,1,0,0,0,-1,-1,0,0],11:[0,0,1,0,1,0,-1,0,0],15:[0,-1,0,1,0,0,0,0,1],17:[0,0,-1,0,-1,0,-1,0,0],21:[0,0,1,0,1,0,-1,0,0]};

function parseBinary(u8) {
  const r = new R(u8); r.p = 14; r.p += 2; const nCls = r.u32(), nInst = r.u32(); r.p += 8;
  const classes = {}, insts = {}, props = [];
  while (r.p < u8.length) {
    const name = td.decode(u8.subarray(r.p, r.p + 4)).replace(/\0/g, ""); r.p += 4;
    const cl = r.u32(), ul = r.u32(); r.p += 4;
    let data;
    if (cl === 0) { data = u8.subarray(r.p, r.p + ul); r.p += ul; } else { data = lz4(u8.subarray(r.p, r.p + cl), ul); r.p += cl; }
    if (name === "END") break;
    const c = new R(data);
    if (name === "INST") {
      const id = c.u32(), cls = c.str(); const svc = c.u8_(); const n = c.u32(); const rr = refs(c, n);
      classes[id] = cls; rr.forEach((ref) => (insts[ref] = { cls, props: {}, children: [], ref, parent: null }));
      classes[id] = { cls, refs: rr };
    } else if (name === "PROP") {
      const id = c.u32(), pname = c.str(), type = c.u8_(); const ci = classes[id]; if (!ci) continue;
      const n = ci.refs.length; let vals = null;
      try {
        if (type === 1) { vals = []; for (let i = 0; i < n; i++) vals.push(c.str()); }
        else if (type === 2) { vals = []; for (let i = 0; i < n; i++) vals.push(!!c.u8_()); }
        else if (type === 3) vals = ints(c, n);
        else if (type === 4) vals = floats(c, n);
        else if (type === 5) { vals = []; for (let i = 0; i < n; i++) { vals.push(c.v.getFloat64(c.p, true)); c.p += 8; } }
        else if (type === 0x12 || type === 0xb) vals = Array.from(inter(c, n));
        else if (type === 0xc) { const a = floats(c, n), b = floats(c, n), d = floats(c, n); vals = a.map((_, i) => [a[i], b[i], d[i]]); }
        else if (type === 0xe) { const a = floats(c, n), b = floats(c, n), d = floats(c, n); vals = a.map((_, i) => [a[i], b[i], d[i]]); }
        else if (type === 0x1a) { vals = []; const o = c.p; for (let i = 0; i < n; i++) vals.push([c.u[o + i], c.u[o + n + i], c.u[o + 2 * n + i]]); }
        else if (type === 0x10 || type === 0x1d) {
          const rots = [];
          for (let i = 0; i < n; i++) {
            const rid = c.u8_(); if (rid === 0) { const m = []; for (let k = 0; k < 9; k++) m.push(c.f32()); rots.push(m); } else rots.push(ROT[rid] || [1,0,0,0,1,0,0,0,1]);
          }
          if (type === 0x1d) c.p += 1 + 0;
          const a = floats(c, n), b = floats(c, n), d = floats(c, n);
          vals = rots.map((m, i) => ({ p: [a[i], b[i], d[i]], r: m }));
        }
        else if (type === 0x13) vals = refs(c, n);
      } catch (e) { vals = null; }
      if (vals) props.push([ci.refs, pname, vals, type]);
    } else if (name === "PRNT") {
      c.p += 2; const n = c.u32(); const ch = refs(c, n), pa = refs(c, n);
      ch.forEach((cref, i) => { const a = insts[cref], b = insts[pa[i]]; if (a) { if (b) { b.children.push(a); a.parent = b; } } });
    }
  }
  for (const [rr, pname, vals] of props) rr.forEach((ref, i) => { if (insts[ref]) insts[ref].props[pname] = vals[i]; });
  return Object.values(insts).filter((x) => !x.parent);
}

function parseXml(text) {
  const doc = new DOMParser().parseFromString(text, "text/xml");
  const num = (e, t) => parseFloat(e.getElementsByTagName(t)[0]?.textContent ?? "0");
  const conv = (e) => {
    const n = e.tagName;
    if (n === "CoordinateFrame" || n === "CFrame") return { p: [num(e, "X"), num(e, "Y"), num(e, "Z")], r: ["R00","R01","R02","R10","R11","R12","R20","R21","R22"].map((k) => num(e, k)) };
    if (n === "Vector3") return [num(e, "X"), num(e, "Y"), num(e, "Z")];
    if (n === "Color3uint8") { const v = parseInt(e.textContent) >>> 0; return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; }
    if (n === "Content") return e.getElementsByTagName("url")[0]?.textContent ?? "";
    if (n === "bool") return e.textContent.trim() === "true";
    if (["int", "token", "BrickColor"].includes(n)) return parseInt(e.textContent);
    if (["float", "double"].includes(n)) return parseFloat(e.textContent);
    return e.textContent;
  };
  const item = (e) => {
    const o = { cls: e.getAttribute("class"), props: {}, children: [] };
    for (const ch of Array.from(e.children)) {
      if (ch.tagName === "Properties") for (const p of Array.from(ch.children)) o.props[p.getAttribute("name")] = conv(p);
      else if (ch.tagName === "Item") { const c = item(ch); c.parent = o; o.children.push(c); }
    }
    return o;
  };
  return Array.from(doc.documentElement.children).filter((e) => e.tagName === "Item").map(item);
}

export function parseRbxm(buf) {
  const u8 = new Uint8Array(buf);
  if (td.decode(u8.subarray(0, 8)) === "<roblox!") return parseBinary(u8);
  return parseXml(td.decode(u8));
}
export function* walk(nodes) { for (const n of nodes) { yield n; yield* walk(n.children); } }
