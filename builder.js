import * as THREE from "three";
import { parseRbxm, walk } from "./rbxm.js?v=6";
import { parseMesh } from "./mesh.js?v=6";

const API = "https://assetdelivery.roproxy.com/v2/assetId/";
const BC = {1:"F2F3F3",5:"D7C59A",9:"E8BAC8",18:"CC8E69",21:"C4281C",23:"0D69AC",24:"F5CD30",26:"1B2A35",28:"287F47",37:"4B974B",38:"A05F35",45:"B4D2E4",101:"DA867A",102:"6E99CA",104:"6B327C",105:"E29B40",106:"DA8541",119:"A4BD47",124:"923978",125:"EAB892",192:"694028",194:"A3A2A5",199:"635F62",208:"E5E4DF",217:"7C5C46",226:"FDEA8D",1001:"F8F8F8",1002:"CDCDCD",1003:"111111",1004:"FF0000",1005:"FFAF00",1006:"B480FF",1007:"A34B4B",1008:"C1BE42",1009:"FFFF00",1010:"0000FF",1011:"002060",1012:"2154B9",1013:"04AFEC",1014:"AA5500",1015:"AA00AA",1016:"FF66CC",1017:"FFAF00",1018:"12EED4",1019:"00FFFF",1020:"00FF00",1021:"3A7D15",1022:"7F8E64",1023:"8C5B9F",1024:"AFDDFF",1025:"FFC9C9",1026:"B1A7FF",1027:"9FF3E9",1028:"CCFFCC",1029:"FFFFCC",1030:"FFCC99",1031:"6225D1",1032:"FF00BF"};
const hex = (id) => "#" + (BC[id] || "A3A2A5");

// ---- asset fetching -------------------------------------------------------
const bytesCache = new Map();
let active = 0; const queue = [];
const slot = () => new Promise((res) => { const go = () => { active++; res(); }; active < 4 ? go() : queue.push(go); });
const release = () => { active--; queue.shift()?.(); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function gunzipIfNeeded(buf) {
  const u = new Uint8Array(buf);
  if (u[0] === 0x1f && u[1] === 0x8b) {
    const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"));
    return await new Response(s).arrayBuffer();
  }
  return buf;
}
export function assetBytes(id) {
  if (!bytesCache.has(id)) bytesCache.set(id, (async () => {
    await slot();
    try {
      for (let i = 0; i < 4; i++) {
        const r = await fetch(API + id);
        if (r.status === 429) { await sleep(800 * (i + 1)); continue; }
        const j = await r.json();
        const loc = j.locations?.[0]?.location;
        if (!loc) return null;
        const f = await fetch(loc);
        if (!f.ok) return null;
        return await gunzipIfNeeded(await f.arrayBuffer());
      }
      return null;
    } catch { return null; } finally { release(); }
  })());
  return bytesCache.get(id);
}
export const idOf = (s) => { if (!s || typeof s !== "string") return null; const m = s.match(/rbxassetid:\/\/(\d+)/) || s.match(/[?&]id=(\d+)/); return m ? m[1] : null; };

const imgCache = new Map();
function loadImage(id) {
  if (!id) return Promise.resolve(null);
  if (!imgCache.has(id)) imgCache.set(id, (async () => {
    const b = await assetBytes(id); if (!b) return null;
    try { return await createImageBitmap(new Blob([b])); } catch { return null; }
  })());
  return imgCache.get(id);
}
const meshCache = new Map();
function loadMesh(id) {
  if (!id) return Promise.resolve(null);
  if (!meshCache.has(id)) meshCache.set(id, (async () => { const b = await assetBytes(id); if (!b) return null; try { return parseMesh(b); } catch { return null; } })());
  return meshCache.get(id);
}
async function loadModel(id) {
  const b = await assetBytes(id); if (!b) return null;
  try { return parseRbxm(b); } catch { return null; }
}

// ---- helpers --------------------------------------------------------------
const cfMatrix = (cf) => { const m = new THREE.Matrix4(); if (!cf) return m; const r = cf.r, p = cf.p; m.set(r[0], r[1], r[2], p[0], r[3], r[4], r[5], p[1], r[6], r[7], r[8], p[2], 0, 0, 0, 1); return m; };
const first = (nodes, pred) => { for (const n of walk(nodes)) if (pred(n)) return n; return null; };
const child = (n, pred) => n.children.find(pred);
const partColor = (n) => { const c = n.props.Color3uint8; return c ? new THREE.Color(c[0] / 255, c[1] / 255, c[2] / 255) : new THREE.Color(0xa3a2a5); };

function canvasTex(canvas) { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function bitmapTex(bmp) { const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height; c.getContext("2d").drawImage(bmp, 0, 0); return canvasTex(c); }

// ---- body with clothing ---------------------------------------------------
const W = 585, H = 559;
const RECT = {
  torso: { px: [165, 74, 64, 128], nx: [361, 74, 64, 128], py: [231, 8, 128, 64], ny: [231, 204, 128, 64], pz: [427, 74, 128, 128], nz: [231, 74, 128, 128] },
  rArm: { nx: [19, 355, 64, 128], pz: [85, 355, 64, 128], px: [151, 355, 64, 128], nz: [217, 355, 64, 128], py: [217, 289, 64, 64], ny: [217, 485, 64, 64] },
  lArm: { nz: [308, 355, 64, 128], nx: [374, 355, 64, 128], pz: [440, 355, 64, 128], px: [506, 355, 64, 128], py: [308, 289, 64, 64], ny: [308, 485, 64, 64] },
};
const FACE_ORDER = ["px", "nx", "py", "ny", "pz", "nz"];
function boxWithRects(w, h, d, rects) {
  const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv;
  FACE_ORDER.forEach((f, i) => {
    const [x, y, rw, rh] = rects[f]; const u0 = x / W, u1 = (x + rw) / W, vt = 1 - y / H, vb = 1 - (y + rh) / H;
    uv.setXY(i * 4, u0, vt); uv.setXY(i * 4 + 1, u1, vt); uv.setXY(i * 4 + 2, u0, vb); uv.setXY(i * 4 + 3, u1, vb);
  });
  return g;
}
function limbTexture(baseHex, layers) {
  const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
  g.fillStyle = baseHex; g.fillRect(0, 0, W, H);
  for (const l of layers) if (l) g.drawImage(l.img, 0, 0, W, H);
  return canvasTex(c);
}
const stdMat = (map, color) => new THREE.MeshStandardMaterial({ map, color: map ? 0xffffff : color, roughness: 0.7, metalness: 0 });

function defaultFace() {
  const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
  g.fillStyle = "#1b1b1b"; g.beginPath(); g.ellipse(88, 110, 12, 22, 0, 0, 7); g.ellipse(168, 110, 12, 22, 0, 0, 7); g.fill();
  g.strokeStyle = "#1b1b1b"; g.lineWidth = 11; g.lineCap = "round"; g.beginPath(); g.arc(128, 128, 62, 0.22 * Math.PI, 0.78 * Math.PI); g.stroke();
  return canvasTex(c);
}
function headGeometry() {
  const pts = [], R = 0.6, hh = 0.6, r = 0.3, n = 8;
  pts.push(new THREE.Vector2(0, -hh));
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + (i / n) * (Math.PI / 2); pts.push(new THREE.Vector2(R - r + Math.cos(a) * r, -hh + r + Math.sin(a) * r)); }
  for (let i = 0; i <= n; i++) { const a = (i / n) * (Math.PI / 2); pts.push(new THREE.Vector2(R - r + Math.cos(a) * r, hh - r + Math.sin(a) * r)); }
  pts.push(new THREE.Vector2(0, hh));
  const g = new THREE.LatheGeometry(pts, 40); g.computeVertexNormals(); return g;
}

// R6-style attachment points (relative to part centre)
const ATT = {
  head: { HatAttachment: [0, 0.6, 0], HairAttachment: [0, 0.6, 0], FaceFrontAttachment: [0, 0, -0.6], FaceCenterAttachment: [0, 0, 0] },
  torso: { NeckAttachment: [0, 1, 0], BodyFrontAttachment: [0, 0, -0.5], BodyBackAttachment: [0, 0, 0.5], LeftCollarAttachment: [-1, 1, 0], RightCollarAttachment: [1, 1, 0], WaistFrontAttachment: [0, -1, -0.5], WaistBackAttachment: [0, -1, 0.5], WaistCenterAttachment: [0, -1, 0] },
  lArm: { LeftShoulderAttachment: [0, 1, 0], LeftGripAttachment: [0, -1, 0] },
  rArm: { RightShoulderAttachment: [0, 1, 0], RightGripAttachment: [0, -1, 0] },
  lLeg: { LeftFootAttachment: [0, -1, 0] }, rLeg: { RightFootAttachment: [0, -1, 0] },
};
const PART_POS = { head: [0, 1.5, 0], torso: [0, 0, 0], rArm: [1.5, 0, 0], lArm: [-1.5, 0, 0], rLeg: [0.5, -2, 0], lLeg: [-0.5, -2, 0] };

const ACC_TYPES = new Set(["Hat", "HairAccessory", "FaceAccessory", "NeckAccessory", "ShoulderAccessory", "FrontAccessory", "BackAccessory", "WaistAccessory"]);

async function buildAccessory(assetId) {
  const roots = await loadModel(assetId); if (!roots) return null;
  const acc = first(roots, (n) => n.cls === "Accessory" || n.cls === "Hat") || roots[0];
  const handle = first([acc], (n) => n.props.Name === "Handle" && ["Part", "MeshPart"].includes(n.cls)) || first([acc], (n) => ["MeshPart"].includes(n.cls));
  if (!handle) return null;
  let geo, tex = null, scale = [1, 1, 1], offset = [0, 0, 0];
  if (handle.cls === "MeshPart") {
    geo = await loadMesh(idOf(handle.props.MeshId)); if (!geo) return null;
    const sa = child(handle, (n) => n.cls === "SurfaceAppearance");
    const img = await loadImage(idOf(sa?.props.ColorMap) || idOf(handle.props.TextureID));
    if (img) tex = bitmapTex(img);
    const s = handle.props.Size, i0 = handle.props.InitialSize;
    if (s && i0) scale = [s[0] / (i0[0] || 1), s[1] / (i0[1] || 1), s[2] / (i0[2] || 1)];
  } else {
    const sm = child(handle, (n) => n.cls === "SpecialMesh");
    if (!sm) return null;
    geo = await loadMesh(idOf(sm.props.MeshId)); if (!geo) return null;
    const img = await loadImage(idOf(sm.props.TextureId)); if (img) tex = bitmapTex(img);
    scale = sm.props.Scale || [1, 1, 1]; offset = sm.props.Offset || [0, 0, 0];
  }
  geo = geo.clone(); geo.scale(scale[0], scale[1], scale[2]); geo.translate(offset[0], offset[1], offset[2]);
  const mat = new THREE.MeshStandardMaterial({ map: tex, color: tex ? 0xffffff : partColor(handle), roughness: 0.6, side: THREE.DoubleSide, alphaTest: tex ? 0.4 : 0 });
  const mesh = new THREE.Mesh(geo, mat);
  // find which body attachment it uses
  let target = null;
  for (const a of handle.children.filter((c) => c.cls === "Attachment")) {
    for (const [part, table] of Object.entries(ATT)) if (table[a.props.Name]) { target = { part, local: table[a.props.Name], attCF: cfMatrix(a.props.CFrame) }; break; }
    if (target) break;
  }
  const m = new THREE.Matrix4();
  if (target) {
    const bodyAtt = new THREE.Matrix4().makeTranslation(...PART_POS[target.part]).multiply(new THREE.Matrix4().makeTranslation(...target.local));
    m.copy(bodyAtt).multiply(target.attCF.clone().invert());
  } else {
    const ap = acc.props.AttachmentPoint ? cfMatrix(acc.props.AttachmentPoint) : new THREE.Matrix4();
    m.makeTranslation(0, 1.5 + 0.5 * 1.0 + 0.1, 0).multiply(ap.invert());
  }
  const holder = new THREE.Group(); holder.matrixAutoUpdate = false; holder.matrix.copy(m); holder.add(mesh);
  return holder;
}

export async function buildAvatar(av, progress = () => {}) {
  const g = new THREE.Group();
  const bc = av?.bodyColors || {};
  const assets = av?.assets || [];
  const byType = (t) => assets.filter((a) => a.assetType.name === t);
  const total = assets.filter((a) => ACC_TYPES.has(a.assetType.name) || ["Shirt", "Pants", "TShirt", "Face"].includes(a.assetType.name)).length;
  let done = 0, ok = 0; const tick = (good) => { done++; if (good) ok++; progress(done, total); };

  // clothing textures (parallel)
  const clothing = async (type, cls, prop) => {
    const a = byType(type)[0]; if (!a) return null;
    const roots = await loadModel(a.id); const n = roots && first(roots, (x) => x.cls === cls);
    const img = n ? await loadImage(idOf(n.props[prop])) : null; tick(!!img); return img ? { img } : null;
  };
  const [shirt, pants, tshirt, faceDecal] = await Promise.all([
    clothing("Shirt", "Shirt", "ShirtTemplate"), clothing("Pants", "Pants", "PantsTemplate"),
    clothing("TShirt", "ShirtGraphic", "Graphic"),
    (async () => { const a = byType("Face")[0]; if (!a) return null; const roots = await loadModel(a.id); const n = roots && first(roots, (x) => x.cls === "Decal"); const img = n ? await loadImage(idOf(n.props.Texture)) : null; tick(!!img); return img; })(),
  ]);
  const torsoLayers = [pants, shirt];
  const tsLayer = tshirt ? { img: (() => { const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"); x.drawImage(tshirt.img, 231, 74, 128, 128); return c; })() } : null;
  if (tsLayer) torsoLayers.push(tsLayer);
  const limb = (key, w, h, d, rects, base, layers) => {
    const m = new THREE.Mesh(boxWithRects(w, h, d, rects), stdMat(layers.some(Boolean) ? limbTexture(hex(base), layers) : null, new THREE.Color(hex(base))));
    m.position.set(...PART_POS[key]); g.add(m); return m;
  };
  limb("torso", 2, 2, 1, RECT.torso, bc.torsoColorId ?? 194, torsoLayers);
  limb("rArm", 1, 2, 1, RECT.rArm, bc.rightArmColorId ?? 226, [shirt]);
  limb("lArm", 1, 2, 1, RECT.lArm, bc.leftArmColorId ?? 226, [shirt]);
  limb("rLeg", 1, 2, 1, RECT.rArm, bc.rightLegColorId ?? 194, [pants]);
  limb("lLeg", 1, 2, 1, RECT.lArm, bc.leftLegColorId ?? 194, [pants]);
  // head + face
  const head = new THREE.Mesh(headGeometry(), stdMat(null, new THREE.Color(hex(bc.headColorId ?? 226))));
  head.position.set(...PART_POS.head); g.add(head);
  const faceTex = faceDecal ? bitmapTex(faceDecal) : defaultFace();
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), new THREE.MeshBasicMaterial({ map: faceTex, transparent: true }));
  face.position.set(0, 1.5, -0.612); face.rotation.y = Math.PI; g.add(face);
  progress(done, total);
  // accessories (limited parallelism handled in fetch layer)
  await Promise.all(assets.filter((a) => ACC_TYPES.has(a.assetType.name)).map(async (a) => {
    let h = null; try { h = await buildAccessory(a.id); } catch (e) { console.warn("accessory failed", a.id, e); }
    if (h) g.add(h); tick(!!h);
  }));
  g.userData.stats = { ok, total };
  return g;
}
