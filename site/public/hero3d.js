// Scena 3D della home: voxel veri (three.js) disegnati a bassa risoluzione e ingranditi a pixel netti.
import * as THREE from '/vendor/three/three.module.min.js';
import { candy, island, FLOATERS, PALETTE } from '/assets/voxels.js';

const FPS_CAP = 30;

// Mostra la caramella 2D se WebGL non c'è
function fallback(canvas, stage) {
  canvas.hidden = true;
  const img = document.createElement('img');
  img.className = 'hero-fallback';
  img.src = '/assets/candy.svg';
  img.alt = canvas.getAttribute('aria-label') || '';
  stage.appendChild(img);
  return { dispose() { img.remove(); canvas.hidden = false; } };
}

// Un solo InstancedMesh per modello, colore per istanza
function voxelMesh(list, geo, mat) {
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  list.forEach((v, i) => {
    o.position.set(v[0], v[1], v[2]);
    o.scale.setScalar(v[4] || 1);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, c.set(v[3]));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

export function initHero(target) {
  const canvas = target instanceof HTMLCanvasElement ? target : (() => {
    const c = document.createElement('canvas');
    target.appendChild(c);
    return c;
  })();
  const stage = canvas.parentElement;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'low-power' });
    if (!renderer.getContext()) throw new Error('no webgl');
  } catch (e) {
    return fallback(canvas, stage);
  }
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  camera.position.set(28, 22, 28);
  camera.lookAt(0, -1, 0);

  // luci dure, aspetto "piatto"
  scene.add(new THREE.AmbientLight(0xffffff, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 2.5);
  sun.position.set(12, 24, 8);
  scene.add(sun);

  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });

  const candyMesh = voxelMesh(candy(), geo, mat);
  const candyGroup = new THREE.Group();
  candyGroup.add(candyMesh);
  scene.add(candyGroup);

  const islandMesh = voxelMesh(island(), geo, mat);
  scene.add(islandMesh);

  // cubetti che galleggiano: un solo mesh, matrici aggiornate a ogni frame
  const floaters = voxelMesh(FLOATERS.map((f) => [0, 0, 0, f[3], f[4]]), geo, mat);
  scene.add(floaters);
  const fl = FLOATERS.map((f, i) => ({
    r: Math.hypot(f[0], f[2]), a0: Math.atan2(f[2], f[0]), y: f[1], s: f[4],
    sp: (i % 2 ? 1 : -1) * (0.18 + (i % 3) * 0.06), ph: i * 1.7, bob: 1.4 + (i % 4) * 0.35,
  }));
  const dummy = new THREE.Object3D();

  // strato per i pixel dello "scoppio" al tocco
  const layer = document.createElement('div');
  layer.className = 'burst-layer';
  stage.appendChild(layer);

  // ---------------------------------------------------------------- dimensioni
  let px = 3;
  function resize() {
    const w = stage.clientWidth || 360;
    const h = stage.clientHeight || 270;
    px = Math.min(4, Math.max(2, Math.round(w / 190)));
    renderer.setSize(Math.max(1, Math.floor(w / px)), Math.max(1, Math.floor(h / px)), false);
    const aspect = w / h;
    const H = 32;
    camera.left = -H * aspect / 2; camera.right = H * aspect / 2;
    camera.top = H / 2; camera.bottom = -H / 2;
    camera.updateProjectionMatrix();
    draw(0);
  }

  // ---------------------------------------------------------------- stato animazione
  const baseSpin = reduce ? 0.25 : 0.7;
  let spin = baseSpin;
  let t = 0;
  let hopY = 0, hopV = 0;

  function draw(dt) {
    t += dt;
    // caramella: rotazione + sospensione + salto
    if (!dragging) candyGroup.rotation.y += spin * dt;
    if (!dragging) spin += (baseSpin - spin) * Math.min(1, dt * 1.6);
    hopV -= 46 * dt; hopY += hopV * dt;
    if (hopY < 0) { hopY = 0; hopV = 0; }
    candyGroup.position.y = 1.5 + Math.sin(t * 1.8) * 0.9 + hopY;
    // isola: controrotazione lenta
    islandMesh.rotation.y -= (reduce ? 0.08 : 0.2) * dt;
    // cubetti
    for (let i = 0; i < fl.length; i++) {
      const f = fl[i];
      const a = f.a0 + t * f.sp * (reduce ? 0.5 : 1);
      dummy.position.set(Math.cos(a) * f.r, f.y + Math.sin(t * f.bob + f.ph) * 1.2, Math.sin(a) * f.r);
      dummy.rotation.set(t * 0.6 + f.ph, t * 0.9, 0);
      dummy.scale.setScalar(f.s);
      dummy.updateMatrix();
      floaters.setMatrixAt(i, dummy.matrix);
    }
    floaters.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
  }

  // ---------------------------------------------------------------- interazione
  let dragging = false, lastX = 0, lastT = 0, downX = 0, downY = 0, downT = 0, pid = null;

  function burst(clientX, clientY) {
    if (reduce) return;
    const r = stage.getBoundingClientRect();
    const x = clientX - r.left, y = clientY - r.top;
    const colors = [PALETTE.pink, PALETTE.yellow, PALETTE.mint, PALETTE.cyan, PALETTE.violet, PALETTE.cream];
    for (let i = 0; i < 12; i++) {
      const b = document.createElement('span');
      b.className = 'burst-bit';
      b.style.left = x - 4 + 'px';
      b.style.top = y - 4 + 'px';
      b.style.background = colors[i % colors.length];
      layer.appendChild(b);
      const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.5;
      const dist = 36 + Math.random() * 44;
      const an = b.animate(
        [{ transform: 'translate(0,0)', opacity: 1 },
         { transform: `translate(${Math.round(Math.cos(ang) * dist / 8) * 8}px,${Math.round((Math.sin(ang) * dist - 16) / 8) * 8}px)`, opacity: 0 }],
        { duration: 600, easing: 'steps(6)', fill: 'forwards' });
      an.onfinish = () => b.remove();
    }
  }

  function onDown(e) {
    dragging = true; pid = e.pointerId;
    lastX = downX = e.clientX; downY = e.clientY; lastT = downT = performance.now();
    try { canvas.setPointerCapture(pid); } catch (err) { /* ignora */ }
  }
  function onMove(e) {
    if (!dragging || e.pointerId !== pid) return;
    const now = performance.now();
    const dx = e.clientX - lastX;
    candyGroup.rotation.y += dx * 0.014;
    const dts = Math.max(0.008, (now - lastT) / 1000);
    spin = spin * 0.5 + (dx * 0.014 / dts) * 0.5;
    lastX = e.clientX; lastT = now;
  }
  function onUp(e) {
    if (!dragging || e.pointerId !== pid) return;
    dragging = false;
    try { canvas.releasePointerCapture(pid); } catch (err) { /* ignora */ }
    spin = Math.max(-9, Math.min(9, spin));
    const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
    if (moved < 8 && performance.now() - downT < 500) {
      hopV = 17; // salto
      burst(e.clientX, e.clientY);
      if (!running) draw(0.016);
    }
  }
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);

  // ---------------------------------------------------------------- ciclo di disegno
  let raf = 0, last = 0, visible = true, running = false;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (now - last < 1000 / FPS_CAP - 1) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    draw(dt);
  }
  function update() {
    const should = visible && !document.hidden;
    if (should && !raf) { last = performance.now(); running = true; raf = requestAnimationFrame(frame); }
    else if (!should && raf) { cancelAnimationFrame(raf); raf = 0; running = false; }
  }
  const io = new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; update(); });
  io.observe(stage);
  document.addEventListener('visibilitychange', update);
  const ro = new ResizeObserver(resize);
  ro.observe(stage);
  resize();
  update();

  return {
    dispose() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0; running = false;
      io.disconnect(); ro.disconnect();
      document.removeEventListener('visibilitychange', update);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      layer.remove();
      geo.dispose(); mat.dispose();
      candyMesh.dispose(); islandMesh.dispose(); floaters.dispose();
      renderer.dispose();
    },
  };
}
