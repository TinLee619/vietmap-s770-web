// VIETMAP S770 · mô hình 3D cho landing: chỉ khung tương tác 360° (12/12: bỏ khung xoay theo cuộn ở khối "Ba kênh" vì giật trên một số máy).
// Dựa trên S770_web_handoff/interactive_dark.html (three.js 0.169). Một renderer duy nhất, canvas chuyển qua lại giữa 2 khung.
const V = '0.169.0';
const CDN = `https://cdn.jsdelivr.net/npm/three@${V}`;
const [THREE, { OrbitControls }, { GLTFLoader }, { DRACOLoader }, { RGBELoader }] = await Promise.all([
  import(`${CDN}/+esm`),
  import(`${CDN}/examples/jsm/controls/OrbitControls.js/+esm`),
  import(`${CDN}/examples/jsm/loaders/GLTFLoader.js/+esm`),
  import(`${CDN}/examples/jsm/loaders/DRACOLoader.js/+esm`),
  import(`${CDN}/examples/jsm/loaders/RGBELoader.js/+esm`),
]);

const B = window.__B || '';
const boxB = document.getElementById('m3dB');
const TOUCH = matchMedia('(pointer: coarse)').matches;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (e) { throw new Error('WebGL'); }
renderer.setPixelRatio(Math.min(devicePixelRatio, TOUCH ? 1.5 : 1.75));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.4;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.domElement.setAttribute('aria-label', 'Mô hình 3D camera hành trình VIETMAP S770');
renderer.domElement.style.touchAction = 'pan-y';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.005, 10);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.enablePan = false; controls.enableZoom = false; controls.enabled = false; // không bắt con lăn: trang vẫn cuộn khi chuột nằm trên khung 3D
let dirty = true; const invalidate = () => { dirty = true; };
controls.addEventListener('change', invalidate);

new RGBELoader().load(B + 'env_studio_dark.hdr', (hdr) => { hdr.mapping = THREE.EquirectangularReflectionMapping; scene.environment = hdr; invalidate(); });

const draco = new DRACOLoader().setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
let model = null, center = new THREE.Vector3(), radius = 0.07, screenMat = null;

const K = { play: { th: 30, ph: 72, d: 0.82 } };
function fitDistance() {
  const v = THREE.MathUtils.degToRad(camera.fov), h = 2 * Math.atan(Math.tan(v / 2) * camera.aspect);
  return radius / Math.sin(Math.min(v, h) / 2) * 1.08;
}
function placeCam(th, ph, d) {
  const R = fitDistance() * d, t = THREE.MathUtils.degToRad(th), p = THREE.MathUtils.degToRad(ph);
  camera.position.set(center.x + R * Math.sin(p) * Math.sin(t), center.y + R * Math.cos(p), center.z + R * Math.sin(p) * Math.cos(t));
  camera.lookAt(center); invalidate();
}

// ---- màn hình: ô 1 là ảnh 3 kênh theo nhóm xe, rồi 3 giao diện gốc
const tl = new THREE.TextureLoader();
const texCache = {};
function tex(url, cb) {
  if (texCache[url]) return cb(texCache[url]);
  tl.load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; texCache[url] = t; cb(t); });
}
let uiIdx = 0;
const uiList = () => [B + 'ai_screen_family.webp', B + 'gd2.webp', B + 'gd3.webp', B + 'gd4.webp'];
function showUI(i) {
  const L = uiList(); uiIdx = (i + L.length) % L.length; const want = uiIdx;
  const out = document.getElementById('uiNo'); if (out) out.textContent = (uiIdx + 1) + ' / ' + L.length;
  tex(L[want], (t) => { if (want !== uiIdx || !screenMat) return; screenMat.emissiveMap = t; screenMat.needsUpdate = true; invalidate(); });
}

new GLTFLoader().setDRACOLoader(draco).load(B + 'S770_web.glb?v=14', (gltf) => {
  model = gltf.scene; scene.add(model);
  const b = new THREE.Box3().setFromObject(model); b.getCenter(center);
  radius = b.getSize(new THREE.Vector3()).length() / 2 * 1.04;
  controls.target.copy(center); controls.minDistance = radius * 0.8;
  // bóng mềm dưới máy
  const g = document.createElement('canvas'); g.width = g.height = 128; const x = g.getContext('2d');
  const grd = x.createRadialGradient(64, 64, 0, 64, 64, 64); grd.addColorStop(0, 'rgba(0,0,0,0.6)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = grd; x.fillRect(0, 0, 128, 128);
  const s = b.getSize(new THREE.Vector3());
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(s.x * 1.5, s.z * 1.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(g), transparent: true, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.set(center.x, b.min.y + 0.0005, center.z); scene.add(sh);
  model.traverse((o) => { if (o.isMesh && o.material && o.material.name === 'GLB_screen_ui') screenMat = o.material; });
  if (screenMat) screenMat.emissiveIntensity = 0.75;
  showUI(0);
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 500));
  idle(() => uiList().slice(1).forEach((u) => tex(u, () => {})));
  resize(); placeCam(K.play.th, K.play.ph, K.play.d);
  boxB.classList.add('ready');
}, undefined, (e) => console.warn('GLB', e));

// ---- một khung tương tác, tự xoay tới khi khách chạm
boxB.appendChild(renderer.domElement);
controls.enabled = true; controls.autoRotate = true; controls.autoRotateSpeed = 2.4;
function resize() {
  const w = boxB.clientWidth, h = boxB.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  if (model) { controls.maxDistance = fitDistance() * 2.5; placeCam(K.play.th, K.play.ph, K.play.d); controls.update(); }
  invalidate();
}
new ResizeObserver(resize).observe(boxB);
let visB = false;
new IntersectionObserver((es) => { es.forEach((e) => { visB = e.isIntersecting; }); invalidate(); }, { threshold: 0.05 }).observe(boxB);
resize();

// ---- nút ▲ ▼ HTML + chạm vào khung thì dừng tự xoay
document.querySelectorAll('[data-ui]').forEach((b) => b.addEventListener('click', () => { controls.autoRotate = false; showUI(uiIdx + (+b.dataset.ui)); }));
renderer.domElement.addEventListener('pointerdown', () => { controls.autoRotate = false; });
['contextmenu', 'selectstart', 'dragstart'].forEach((ev) => boxB.addEventListener(ev, (e) => e.preventDefault()));

renderer.setAnimationLoop(() => {
  if (!visB) return;
  if (controls.update()) dirty = true;
  if (dirty) { renderer.render(scene, camera); dirty = false; }
});

window.__s770 = {
  showUI, camera, controls, renderer,
};
