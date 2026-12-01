import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { buildAvatar } from "./builder.js?v=6";

export function mountViewer(el) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 3, -19);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x5a5f80, 2.2));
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

  let figure = null, token = 0;
  async function load(av, progress) {
    clear(); const my = ++token;
    const g = await buildAvatar(av, progress);
    if (my !== token) return null;
    figure = g; figure.position.y = 0.5; scene.add(figure); controls.autoRotate = true; return g.userData.stats;
  }
  function clear() { token++; if (figure) { scene.remove(figure); figure.traverse((o) => { o.geometry?.dispose(); const m = o.material; if (m) { m.map?.dispose(); m.dispose(); } }); figure = null; } }
  function resize() {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
    renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(el);
  renderer.setAnimationLoop(() => { if (el.hidden) return; controls.update(); ring.rotation.z += 0.004; renderer.render(scene, camera); });
  resize();
  return { load, clear, resize };
}
