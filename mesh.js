import * as THREE from "three";
// Roblox .mesh parser (v1 text, v2-v5 binary) -> THREE.BufferGeometry
export function parseMesh(buf) {
  const u8 = new Uint8Array(buf);
  const head = new TextDecoder().decode(u8.subarray(0, 12));
  if (!head.startsWith("version ")) throw new Error("not a mesh");
  const ver = parseFloat(head.slice(8, 12));
  if (ver < 2) return parseV1(new TextDecoder().decode(u8));
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let p = 13; // after "version x.xx\n"
  let numV, numF, vSize, hdr, lods = null, bones = 0;
  if (ver < 3) { hdr = dv.getUint16(p, true); vSize = dv.getUint8(p + 2); numV = dv.getUint32(p + 4, true); numF = dv.getUint32(p + 8, true); }
  else if (ver < 4) { hdr = dv.getUint16(p, true); vSize = dv.getUint8(p + 2); const nLod = dv.getUint16(p + 6, true); numV = dv.getUint32(p + 8, true); numF = dv.getUint32(p + 12, true); lods = nLod; }
  else { hdr = dv.getUint16(p, true); numV = dv.getUint32(p + 4, true); numF = dv.getUint32(p + 8, true); const nLod = dv.getUint16(p + 12, true); bones = dv.getUint16(p + 14, true); vSize = 40; lods = nLod; }
  p += hdr;
  const pos = new Float32Array(numV * 3), nor = new Float32Array(numV * 3), uv = new Float32Array(numV * 2);
  for (let i = 0; i < numV; i++) {
    const o = p + i * vSize;
    for (let k = 0; k < 3; k++) { pos[i * 3 + k] = dv.getFloat32(o + k * 4, true); nor[i * 3 + k] = dv.getFloat32(o + 12 + k * 4, true); }
    uv[i * 2] = dv.getFloat32(o + 24, true); uv[i * 2 + 1] = 1 - dv.getFloat32(o + 28, true);
  }
  p += numV * vSize;
  if (ver >= 4 && bones > 0) p += numV * 8;
  let facesToUse = numF;
  const idxAll = new Uint32Array(numF * 3);
  for (let i = 0; i < numF * 3; i++) idxAll[i] = dv.getUint32(p + i * 4, true);
  p += numF * 12;
  if (lods && lods > 1) { const l1 = dv.getUint32(p + 4, true); if (l1 > 0 && l1 <= numF) facesToUse = l1; }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idxAll.subarray(0, facesToUse * 3), 1));
  return g;
}

function parseV1(txt) {
  const lines = txt.split("\n"); const nF = parseInt(lines[1]);
  const nums = (lines[2] || "").match(/\[[^\]]+\]/g) || [];
  const scale = ver1Scale(lines[0]);
  const n = nF * 3, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const a = nums[i * 3].slice(1, -1).split(",").map(Number), b = nums[i * 3 + 1].slice(1, -1).split(",").map(Number), c = nums[i * 3 + 2].slice(1, -1).split(",").map(Number);
    pos.set([a[0] * scale, a[1] * scale, a[2] * scale], i * 3); nor.set(b.slice(0, 3), i * 3); uv.set([c[0], c[1]], i * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}
const ver1Scale = (h) => (h.includes("1.00") ? 0.5 : 1);
