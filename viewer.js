import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// Roblox BrickColor id -> hex (common palette)
const BC = {1:"F2F3F3",5:"D7C59A",9:"E8BAC8",18:"CC8E69",21:"C4281C",23:"0D69AC",24:"F5CD30",26:"1B2A35",28:"287F47",37:"4B974B",38:"A05F35",45:"B4D2E4",101:"DA867A",102:"6E99CA",104:"6B327C",105:"E29B40",106:"DA8541",119:"A4BD47",124:"923978",125:"EAB892",192:"694028",194:"A3A2A5",199:"635F62",208:"E5E4DF",217:"7C5C46",226:"FDEA8D",
1001:"F8F8F8",1002:"CDCDCD",1003:"111111",1004:"FF0000",1005:"FFAF00",1006:"B480FF",1007:"A34B4B",1008:"C1BE42",1009:"FFFF00",1010:"0000FF",1011:"002060",1012:"2154B9",1013:"04AFEC",1014:"AA5500",1015:"AA00AA",1016:"FF66CC",1017:"FFAF00",1018:"12EED4",1019:"00FFFF",1020:"00FF00",1021:"3A7D15",1022:"7F8E64",1023:"8C5B9F",1024:"AFDDFF",1025:"FFC9C9",1026:"B1A7FF",1027:"9FF3E9",1028:"CCFFCC",1029:"FFFFCC",1030:"FFCC99",1031:"6225D1",1032:"FF00BF"};
const col = (id) => new THREE.Color("#" + (BC[id] || "A3A2A5"));

export function mountViewer(el) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 3, 19);
  scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x1a1a40, 1.4));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(4, 8, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fa0ff, 1.6); rim.position.set(-6, 3, -5); scene.add(rim);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.enablePan = false; controls.minDistance = 9; controls.maxDistance = 28;
  controls.target.set(0, 1, 0); controls.autoRotate = true; controls.autoRotateSpeed = 2.2;
  controls.maxPolarAngle = Math.PI * 0.62;
  renderer.domElement.addEventListener("pointerdown", () => (controls.autoRotate = false));

  // glass pedestal
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 0.18, 64),
    new THREE.MeshPhysicalMaterial({ color: 0x9bb0ff, transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0.2, clearcoat: 1 }));
  ped.position.y = -2.65; scene.add(ped);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.03, 12, 96), new THREE.MeshBasicMaterial({ color: 0xb8c6ff }));
  ring.rotation.x = Math.PI / 2; ring.position.y = -2.55; scene.add(ring);

  let figure = null;
  const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.05 });
  const box = (w, h, b, c, y, x = 0) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, b, 4, 0.08), mat(c)); m.position.set(x, y, 0); return m; };

  function faceTexture() {
    const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
    g.fillStyle = "#1b1b1b"; g.beginPath(); g.ellipse(42, 54, 7, 11, 0, 0, 7); g.ellipse(86, 54, 7, 11, 0, 0, 7); g.fill();
    g.strokeStyle = "#1b1b1b"; g.lineWidth = 6; g.lineCap = "round"; g.beginPath(); g.arc(64, 70, 28, 0.25 * Math.PI, 0.75 * Math.PI); g.stroke();
    return new THREE.CanvasTexture(c);
  }

  function build(av) {
    const bc = av?.bodyColors || {}; const sc = av?.scales || {};
    const w = sc.width ?? 1, h = sc.height ?? 1, hd = sc.head ?? 1;
    const g = new THREE.Group();
    const head = box(2 * hd, 2 * hd, 2 * hd, col(bc.headColorId ?? 226), 0);
    head.geometry = new RoundedBoxGeometry(1.9 * hd, 1.9 * hd, 1.9 * hd, 5, 0.35 * hd);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.5 * hd, 1.5 * hd), new THREE.MeshBasicMaterial({ map: faceTexture(), transparent: true }));
    face.position.z = 0.96 * hd; head.add(face);
    // Standard R6 proportions: torso 2x2x1, arms 1x2x1, legs 1x2x1 (scaled)
    const T = new THREE.Mesh(new RoundedBoxGeometry(2 * w, 2 * h, 1 * w, 4, 0.1), mat(col(bc.torsoColorId ?? 194)));
    const la = new THREE.Mesh(new RoundedBoxGeometry(1 * w, 2 * h, 1 * w, 4, 0.1), mat(col(bc.leftArmColorId ?? 226)));
    const ra = new THREE.Mesh(new RoundedBoxGeometry(1 * w, 2 * h, 1 * w, 4, 0.1), mat(col(bc.rightArmColorId ?? 226)));
    const ll = new THREE.Mesh(new RoundedBoxGeometry(1 * w, 2 * h, 1 * w, 4, 0.1), mat(col(bc.leftLegColorId ?? 194)));
    const rl = new THREE.Mesh(new RoundedBoxGeometry(1 * w, 2 * h, 1 * w, 4, 0.1), mat(col(bc.rightLegColorId ?? 194)));
    T.position.y = 0; la.position.set(-1.5 * w, 0, 0); ra.position.set(1.5 * w, 0, 0);
    ll.position.set(-0.5 * w, -2 * h, 0); rl.position.set(0.5 * w, -2 * h, 0);
    head.position.y = 1 * h + 0.95 * hd + 0.05;
    g.add(T, la, ra, ll, rl, head);
    g.position.y = 0.5;
    return g;
  }

  function load(av) { clear(); figure = build(av); scene.add(figure); controls.autoRotate = true; }
  function clear() { if (figure) { scene.remove(figure); figure.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); figure = null; } }
  function resize() {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
    renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(el);
  renderer.setAnimationLoop(() => { if (el.hidden) return; controls.update(); ring.rotation.z += 0.004; renderer.render(scene, camera); });
  resize();
  return { load, clear, resize };
}
