"use strict";

/* =====================================================================
   Simulador de Física 3D — Three.js
   Cálculos exactos:
     - Proyectil : solución analítica cerrada (sin resistencia del aire)
     - Péndulo   : integración RK4 + periodo por integral elíptica K(k)
     - Colisiones: impulso exacto con conservación de momento
   ===================================================================== */

/* ---------- utilidades matemáticas ---------- */

// Integral elíptica completa de primera especie K(k) vía AGM (media
// aritmético-geométrica). Exacta hasta precisión de punto flotante.
function ellipticK(k) {
  let a = 1;
  let b = Math.sqrt(1 - k * k);
  for (let i = 0; i < 100; i++) {
    if (Math.abs(a - b) < 1e-15) break;
    const an = (a + b) / 2;
    const bn = Math.sqrt(a * b);
    a = an;
    b = bn;
  }
  return Math.PI / (2 * a);
}

const DEG = Math.PI / 180;

/* ---------- escena base ---------- */

const viewport = document.getElementById("viewport");
const hud = document.getElementById("hud");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1020);

const camera = new THREE.PerspectiveCamera(55, 16 / 10, 0.01, 100000);
camera.position.set(6, 4, 8);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
viewport.appendChild(renderer.domElement);

const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;

// luces
scene.add(new THREE.AmbientLight(0xffffff, 0.55));
const dir = new THREE.DirectionalLight(0xffffff, 0.9);
dir.position.set(5, 12, 8);
scene.add(dir);
const dir2 = new THREE.DirectionalLight(0x88aaff, 0.35);
dir2.position.set(-8, 4, -6);
scene.add(dir2);

// grupo donde cada simulación pone sus objetos
const world = new THREE.Group();
scene.add(world);

function clearWorld() {
  for (let i = world.children.length - 1; i >= 0; i--) {
    const obj = world.children[i];
    world.remove(obj);
    obj.traverse((c) => {
      if (c.geometry) c.geometry.dispose();
      if (c.material) {
        if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
        else c.material.dispose();
      }
    });
  }
}

function resize() {
  const w = viewport.clientWidth;
  const h = viewport.clientHeight;
  if (w === 0 || h === 0) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);

function frameCamera(center, radius) {
  controls.target.copy(center);
  const off = new THREE.Vector3(0.7, 0.55, 1).normalize().multiplyScalar(radius * 2.4);
  camera.position.copy(center).add(off);
  camera.near = Math.max(0.01, radius / 500);
  camera.far = radius * 200 + 1000;
  camera.updateProjectionMatrix();
  controls.update();
}

function makeGrid(size, color1 = 0x33406a, color2 = 0x1c2540) {
  const div = Math.min(60, Math.max(10, Math.round(size)));
  const grid = new THREE.GridHelper(size, div, color1, color2);
  grid.material.opacity = 0.55;
  grid.material.transparent = true;
  return grid;
}

function setHud(lines) {
  hud.textContent = lines.join("\n");
}

/* ---------- enlace de sliders a sus <output> ---------- */
function bindRange(id, outId, fmt = (v) => v) {
  const input = document.getElementById(id);
  const out = document.getElementById(outId);
  const sync = () => { out.textContent = fmt(parseFloat(input.value)); };
  input.addEventListener("input", sync);
  sync();
  return input;
}

/* =====================================================================
   1) PROYECTIL — solución analítica exacta
   ===================================================================== */
const Projectile = (() => {
  const pSpeed = bindRange("p-speed", "p-speed-out");
  const pAngle = bindRange("p-angle", "p-angle-out");
  const pAzim = bindRange("p-azim", "p-azim-out");
  const pGrav = bindRange("p-grav", "p-grav-out", (v) => v.toFixed(2));
  const pTrail = document.getElementById("p-trail");

  let ball = null;
  let groundGroup = null;
  let trailLine = null;
  let params = null; // {v, th, az, g, vx, vy, vz, T, R, H}
  let t = 0;
  let flying = false;

  function computeParams() {
    const v = parseFloat(pSpeed.value);
    const th = parseFloat(pAngle.value) * DEG;
    const az = parseFloat(pAzim.value) * DEG;
    const g = parseFloat(pGrav.value);
    const vh = v * Math.cos(th);
    const vx = vh * Math.cos(az);
    const vz = vh * Math.sin(az);
    const vy = v * Math.sin(th);
    const T = (2 * vy) / g;            // tiempo de vuelo exacto
    const R = vh * T;                  // alcance exacto = v² sin(2θ)/g
    const H = (vy * vy) / (2 * g);     // altura máxima exacta
    return { v, th, az, g, vx, vy, vz, T, R, H };
  }

  function pos(p, time) {
    return new THREE.Vector3(
      p.vx * time,
      p.vy * time - 0.5 * p.g * time * time,
      p.vz * time
    );
  }

  function buildScene() {
    clearWorld();
    params = computeParams();
    const span = Math.max(params.R, 5);

    groundGroup = new THREE.Group();
    groundGroup.add(makeGrid(span * 1.2));
    world.add(groundGroup);

    // marcador de lanzamiento
    const padGeo = new THREE.CylinderGeometry(span * 0.012, span * 0.012, span * 0.01, 24);
    const pad = new THREE.Mesh(padGeo, new THREE.MeshStandardMaterial({ color: 0x4fc3f7 }));
    pad.position.set(0, 0, 0);
    world.add(pad);

    // proyectil
    const r = Math.max(span * 0.012, 0.08);
    ball = new THREE.Mesh(
      new THREE.SphereGeometry(r, 24, 18),
      new THREE.MeshStandardMaterial({ color: 0xffd54f, metalness: 0.2, roughness: 0.4 })
    );
    ball.position.set(0, 0, 0);
    world.add(ball);

    buildTrail();
    frameCamera(new THREE.Vector3(params.R / 2, params.H * 0.6, params.R * 0.05), span * 0.75);
    showResting();
  }

  function buildTrail() {
    if (trailLine) { world.remove(trailLine); trailLine.geometry.dispose(); trailLine.material.dispose(); trailLine = null; }
    if (!pTrail.checked) return;
    const pts = [];
    const N = 120;
    for (let i = 0; i <= N; i++) {
      pts.push(pos(params, (params.T * i) / N));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    trailLine = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x7c4dff }));
    world.add(trailLine);
  }

  function showResting() {
    setHud([
      "PROYECTIL — valores exactos (analíticos)",
      `Alcance R     = ${params.R.toFixed(3)} m`,
      `Altura máx H  = ${params.H.toFixed(3)} m`,
      `Tiempo vuelo T= ${params.T.toFixed(3)} s`,
      `v = ${params.v} m/s · θ = ${(params.th / DEG).toFixed(0)}° · g = ${params.g} m/s²`,
    ]);
  }

  function reset() {
    flying = false;
    t = 0;
    buildScene();
  }

  function launch() {
    params = computeParams();
    buildTrail();
    t = 0;
    flying = true;
  }

  function update(dt) {
    if (!flying || !ball) return;
    t += dt;
    if (t >= params.T) {
      t = params.T;
      flying = false;
      const final = pos(params, t);
      const speed = Math.sqrt(params.vx ** 2 + (params.vy - params.g * t) ** 2 + params.vz ** 2);
      ball.position.copy(final);
      setHud([
        "PROYECTIL — ¡impacto!",
        `Distancia recorrida = ${Math.hypot(final.x, final.z).toFixed(3)} m`,
        `Alcance teórico R   = ${params.R.toFixed(3)} m`,
        `Tiempo              = ${t.toFixed(3)} s  (T=${params.T.toFixed(3)})`,
        `Rapidez final       = ${speed.toFixed(3)} m/s`,
      ]);
      return;
    }
    ball.position.copy(pos(params, t));
    const cur = ball.position;
    const speed = Math.sqrt(params.vx ** 2 + (params.vy - params.g * t) ** 2 + params.vz ** 2);
    setHud([
      "PROYECTIL — en vuelo",
      `x=${cur.x.toFixed(2)}  y=${cur.y.toFixed(2)}  z=${cur.z.toFixed(2)} m`,
      `t = ${t.toFixed(3)} s / ${params.T.toFixed(3)} s`,
      `rapidez = ${speed.toFixed(3)} m/s`,
    ]);
  }

  document.getElementById("p-launch").addEventListener("click", launch);
  document.getElementById("p-reset").addEventListener("click", reset);
  [pSpeed, pAngle, pAzim, pGrav, pTrail].forEach((el) =>
    el.addEventListener("input", () => { if (!flying) reset(); })
  );

  return { activate: reset, update };
})();

/* =====================================================================
   2) PÉNDULO — RK4 + periodo exacto (integral elíptica)
   ===================================================================== */
const Pendulum = (() => {
  const peLen = bindRange("pe-len", "pe-len-out", (v) => v.toFixed(2));
  const peAngle = bindRange("pe-angle", "pe-angle-out");
  const peGrav = bindRange("pe-grav", "pe-grav-out", (v) => v.toFixed(2));
  const peDamp = bindRange("pe-damp", "pe-damp-out", (v) => v.toFixed(2));

  const m = 1.0; // kg
  let theta = 0;
  let omega = 0;
  let running = false;
  let L, g, b, E0, Texact;
  let pivot, rod, bob, arc;
  let acc = 0;
  const SUB = 1 / 480; // paso fijo RK4

  function deriv(state) {
    // state = [theta, omega]
    const dtheta = state[1];
    const domega = -(g / L) * Math.sin(state[0]) - b * state[1];
    return [dtheta, domega];
  }

  function rk4(dt) {
    const s = [theta, omega];
    const k1 = deriv(s);
    const k2 = deriv([s[0] + 0.5 * dt * k1[0], s[1] + 0.5 * dt * k1[1]]);
    const k3 = deriv([s[0] + 0.5 * dt * k2[0], s[1] + 0.5 * dt * k2[1]]);
    const k4 = deriv([s[0] + dt * k3[0], s[1] + dt * k3[1]]);
    theta += (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    omega += (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
  }

  function energy() {
    return 0.5 * m * L * L * omega * omega + m * g * L * (1 - Math.cos(theta));
  }

  function readParams() {
    L = parseFloat(peLen.value);
    g = parseFloat(peGrav.value);
    b = parseFloat(peDamp.value);
    const k = Math.sin((parseFloat(peAngle.value) * DEG) / 2);
    Texact = 4 * Math.sqrt(L / g) * ellipticK(k); // periodo exacto (sin amortiguar)
  }

  function build() {
    clearWorld();
    readParams();
    theta = parseFloat(peAngle.value) * DEG;
    omega = 0;
    E0 = energy();

    world.add(makeGrid(Math.max(4, L * 2.5)));

    const pivotY = L * 1.15;
    pivot = new THREE.Mesh(
      new THREE.SphereGeometry(L * 0.04, 20, 16),
      new THREE.MeshStandardMaterial({ color: 0x4fc3f7 })
    );
    pivot.position.set(0, pivotY, 0);
    world.add(pivot);

    // soporte
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(L * 1.2, L * 0.05, L * 0.05),
      new THREE.MeshStandardMaterial({ color: 0x6b7693 })
    );
    beam.position.set(0, pivotY, 0);
    world.add(beam);

    rod = new THREE.Mesh(
      new THREE.CylinderGeometry(L * 0.012, L * 0.012, L, 12),
      new THREE.MeshStandardMaterial({ color: 0x9aa6c4 })
    );
    world.add(rod);

    bob = new THREE.Mesh(
      new THREE.SphereGeometry(L * 0.10, 28, 22),
      new THREE.MeshStandardMaterial({ color: 0xff7043, metalness: 0.25, roughness: 0.35 })
    );
    world.add(bob);

    // arco de referencia (trayectoria circular)
    const arcPts = [];
    for (let a = -Math.PI; a <= Math.PI; a += 0.05) {
      arcPts.push(new THREE.Vector3(L * Math.sin(a), pivotY - L * Math.cos(a), 0));
    }
    arc = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(arcPts),
      new THREE.LineBasicMaterial({ color: 0x2c3658 })
    );
    world.add(arc);

    placeBob();
    frameCamera(new THREE.Vector3(0, pivotY - L * 0.5, 0), L * 1.4);
    render(true);
  }

  function placeBob() {
    const pivotY = pivot.position.y;
    const x = L * Math.sin(theta);
    const y = pivotY - L * Math.cos(theta);
    bob.position.set(x, y, 0);
    rod.position.set(x / 2, (pivotY + y) / 2, 0);
    const dirv = new THREE.Vector3(x, y - pivotY, 0).normalize();
    rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirv);
  }

  function render(resting) {
    const E = energy();
    const drift = E0 > 1e-9 ? ((E - E0) / E0) * 100 : 0;
    setHud([
      resting ? "PÉNDULO — en reposo" : "PÉNDULO — oscilando (RK4)",
      `Periodo exacto T = ${Texact.toFixed(4)} s`,
      `T pequeñas osc.  = ${(2 * Math.PI * Math.sqrt(L / g)).toFixed(4)} s`,
      `Ángulo  = ${(theta / DEG).toFixed(2)}°`,
      `ω       = ${omega.toFixed(4)} rad/s`,
      `Energía = ${E.toFixed(5)} J  (deriva ${drift.toFixed(3)}%)`,
    ]);
  }

  function reset() { running = false; acc = 0; build(); }
  function start() { if (!bob) build(); running = true; }

  function update(dt) {
    if (!running) return;
    acc += Math.min(dt, 0.05);
    while (acc >= SUB) { rk4(SUB); acc -= SUB; }
    placeBob();
    render(false);
  }

  document.getElementById("pe-start").addEventListener("click", start);
  document.getElementById("pe-reset").addEventListener("click", reset);
  [peLen, peAngle, peGrav, peDamp].forEach((el) =>
    el.addEventListener("input", () => { if (!running) reset(); })
  );

  return { activate: reset, update };
})();

/* =====================================================================
   3) GRAVEDAD Y COLISIONES 3D — impulso exacto, conservación de momento
   ===================================================================== */
const Gravity = (() => {
  const gCount = bindRange("g-count", "g-count-out");
  const gGrav = bindRange("g-grav", "g-grav-out", (v) => v.toFixed(2));
  const gRest = bindRange("g-rest", "g-rest-out", (v) => v.toFixed(2));

  const HALF = 3; // semilado de la caja (m)
  let balls = [];
  let g, e;
  let running = false;
  let acc = 0;
  const SUB = 1 / 240;

  function build() {
    clearWorld();
    g = parseFloat(gGrav.value);
    e = parseFloat(gRest.value);

    // caja transparente (paredes)
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(HALF * 2, HALF * 2, HALF * 2),
      new THREE.MeshBasicMaterial({ color: 0x4fc3f7, wireframe: true, transparent: true, opacity: 0.25 })
    );
    box.position.set(0, 0, 0);
    world.add(box);
    world.add(makeGrid(HALF * 2));

    const n = parseInt(gCount.value, 10);
    const palette = [0x4fc3f7, 0x7c4dff, 0xff7043, 0xffd54f, 0x66bb6a, 0xec407a];
    balls = [];
    for (let i = 0; i < n; i++) {
      const r = 0.18 + Math.random() * 0.22;
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(r, 24, 18),
        new THREE.MeshStandardMaterial({ color: palette[i % palette.length], metalness: 0.2, roughness: 0.4 })
      );
      const b = {
        pos: new THREE.Vector3(
          rand(-HALF + r, HALF - r),
          rand(-HALF + r, HALF - r),
          rand(-HALF + r, HALF - r)
        ),
        vel: new THREE.Vector3(rand(-3, 3), rand(-3, 3), rand(-3, 3)),
        r,
        m: (4 / 3) * Math.PI * r * r * r * 1000, // masa = densidad·volumen (densidad 1000)
        mesh,
      };
      mesh.position.copy(b.pos);
      world.add(mesh);
      balls.push(b);
    }
    frameCamera(new THREE.Vector3(0, 0, 0), HALF * 1.6);
    render(true);
  }

  function rand(a, b) { return a + Math.random() * (b - a); }

  function step(dt) {
    // integración + paredes
    for (const b of balls) {
      b.vel.y -= g * dt;
      b.pos.addScaledVector(b.vel, dt);
      // paredes (reflexión con restitución)
      for (const ax of ["x", "y", "z"]) {
        if (b.pos[ax] - b.r < -HALF) { b.pos[ax] = -HALF + b.r; if (b.vel[ax] < 0) b.vel[ax] = -b.vel[ax] * e; }
        if (b.pos[ax] + b.r > HALF) { b.pos[ax] = HALF - b.r; if (b.vel[ax] > 0) b.vel[ax] = -b.vel[ax] * e; }
      }
    }
    // colisiones por pares (impulso exacto)
    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        collide(balls[i], balls[j]);
      }
    }
  }

  function collide(a, b) {
    const n = new THREE.Vector3().subVectors(b.pos, a.pos);
    const dist = n.length();
    const min = a.r + b.r;
    if (dist === 0 || dist >= min) return;
    n.multiplyScalar(1 / dist); // normal unitaria

    // separación posicional repartida por masa
    const overlap = min - dist;
    const totalM = a.m + b.m;
    a.pos.addScaledVector(n, -overlap * (b.m / totalM));
    b.pos.addScaledVector(n, overlap * (a.m / totalM));

    const rel = new THREE.Vector3().subVectors(b.vel, a.vel);
    const vn = rel.dot(n);
    if (vn > 0) return; // ya se separan
    const jImp = (-(1 + e) * vn) / (1 / a.m + 1 / b.m); // impulso escalar exacto
    a.vel.addScaledVector(n, -jImp / a.m);
    b.vel.addScaledVector(n, jImp / b.m);
  }

  function momentum() {
    const p = new THREE.Vector3();
    for (const b of balls) p.addScaledVector(b.vel, b.m);
    return p;
  }

  function mechEnergy() {
    let E = 0;
    for (const b of balls) {
      E += 0.5 * b.m * b.vel.lengthSq();
      E += b.m * g * (b.pos.y + HALF); // energía potencial respecto al suelo
    }
    return E;
  }

  let E0 = null;
  function render(resting) {
    const p = momentum();
    const E = mechEnergy();
    if (resting || E0 === null) E0 = E;
    const drift = E0 > 1e-9 ? ((E - E0) / E0) * 100 : 0;
    setHud([
      resting ? "COLISIONES 3D — en reposo" : "COLISIONES 3D — simulando",
      `Esferas = ${balls.length}   e = ${e.toFixed(2)}`,
      `|Momento| = ${p.length().toFixed(2)} kg·m/s`,
      `E mecánica = ${(E / 1000).toFixed(3)} kJ  (deriva ${drift.toFixed(3)}%)`,
      e >= 0.999 ? "e=1 ⇒ energía debe conservarse" : "e<1 ⇒ choques inelásticos",
    ]);
  }

  function reset() { running = false; acc = 0; E0 = null; build(); }
  function start() { if (!balls.length) build(); E0 = mechEnergy(); running = true; }

  function update(dt) {
    if (!running) return;
    acc += Math.min(dt, 0.05);
    while (acc >= SUB) { step(SUB); acc -= SUB; }
    for (const b of balls) b.mesh.position.copy(b.pos);
    render(false);
  }

  document.getElementById("g-start").addEventListener("click", start);
  document.getElementById("g-reset").addEventListener("click", reset);
  [gCount, gGrav, gRest].forEach((el) =>
    el.addEventListener("input", () => { if (!running) reset(); })
  );

  return { activate: reset, update };
})();

/* =====================================================================
   Pestañas + bucle de render
   ===================================================================== */
const sims = { projectile: Projectile, pendulum: Pendulum, gravity: Gravity };
let current = "projectile";

const tabs = document.querySelectorAll(".tab");
const panels = document.querySelectorAll(".controls");
tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    tabs.forEach((t) => { t.classList.remove("active"); t.setAttribute("aria-selected", "false"); });
    tab.classList.add("active");
    tab.setAttribute("aria-selected", "true");
    current = tab.dataset.sim;
    panels.forEach((p) => p.classList.toggle("hidden", p.dataset.panel !== current));
    sims[current].activate();
  });
});

const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  sims[current].update(dt);
  controls.update();
  renderer.render(scene, camera);
}

resize();
Projectile.activate();
loop();
