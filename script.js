"use strict";

const canvas = document.getElementById("scene");
const ctx = canvas.getContext("2d");
const hud = document.getElementById("hud");
const W = canvas.width;
const H = canvas.height;

let currentSim = "projectile";
let animationId = null;

// ----- Tab switching -----
const tabs = document.querySelectorAll(".tab");
const panels = document.querySelectorAll(".controls");

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    tabs.forEach((t) => {
      t.classList.remove("active");
      t.setAttribute("aria-selected", "false");
    });
    tab.classList.add("active");
    tab.setAttribute("aria-selected", "true");

    currentSim = tab.dataset.sim;
    panels.forEach((p) => {
      p.classList.toggle("hidden", p.dataset.panel !== currentSim);
    });
    stopLoop();
    resetCurrent();
  });
});

function stopLoop() {
  if (animationId !== null) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }
}

function clearScene() {
  ctx.clearRect(0, 0, W, H);
}

function setHud(text) {
  hud.textContent = text;
}

// Bind a range input to its <output> label.
function bindRange(id, outId, format = (v) => v) {
  const input = document.getElementById(id);
  const out = document.getElementById(outId);
  const sync = () => { out.textContent = format(parseFloat(input.value)); };
  input.addEventListener("input", sync);
  sync();
  return input;
}

/* ===================================================================
   1) PROJECTILE MOTION
   =================================================================== */
const pSpeed = bindRange("p-speed", "p-speed-out");
const pAngle = bindRange("p-angle", "p-angle-out");
const pGrav = bindRange("p-grav", "p-grav-out", (v) => v.toFixed(1));
const pTrail = document.getElementById("p-trail");

let projectile = null;
const groundY = H - 40;
const originX = 50;
const SCALE = 4; // pixels per meter (display only)

function resetProjectile() {
  stopLoop();
  projectile = null;
  drawProjectileScene([]);
  const ang = parseFloat(pAngle.value);
  const v = parseFloat(pSpeed.value);
  const g = parseFloat(pGrav.value);
  const rad = (ang * Math.PI) / 180;
  const range = (v * v * Math.sin(2 * rad)) / g;
  const maxH = Math.pow(v * Math.sin(rad), 2) / (2 * g);
  const tFlight = (2 * v * Math.sin(rad)) / g;
  setHud(
    `Proyectil (en reposo)\n` +
    `Alcance previsto: ${range.toFixed(1)} m\n` +
    `Altura máx: ${maxH.toFixed(1)} m\n` +
    `Tiempo de vuelo: ${tFlight.toFixed(2)} s`
  );
}

function launchProjectile() {
  stopLoop();
  const v = parseFloat(pSpeed.value);
  const ang = (parseFloat(pAngle.value) * Math.PI) / 180;
  const g = parseFloat(pGrav.value);
  projectile = {
    x: 0,
    y: 0,
    vx: v * Math.cos(ang),
    vy: v * Math.sin(ang),
    g,
    t: 0,
    trail: [],
  };
  loopProjectile();
}

function loopProjectile() {
  const dt = 0.05;
  const p = projectile;
  p.t += dt;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.vy -= p.g * dt;

  if (p.y < 0 && p.vy < 0) {
    p.y = 0;
    drawProjectileScene(p.trail);
    const speed = Math.hypot(p.vx, p.vy);
    setHud(
      `¡Impacto!\n` +
      `Distancia: ${p.x.toFixed(1)} m\n` +
      `Tiempo: ${p.t.toFixed(2)} s\n` +
      `Velocidad final: ${speed.toFixed(1)} m/s`
    );
    stopLoop();
    return;
  }

  p.trail.push({ x: p.x, y: p.y });
  drawProjectileScene(p.trail);
  setHud(
    `En vuelo\n` +
    `x: ${p.x.toFixed(1)} m  y: ${p.y.toFixed(1)} m\n` +
    `t: ${p.t.toFixed(2)} s`
  );
  animationId = requestAnimationFrame(loopProjectile);
}

function drawProjectileScene(trail) {
  clearScene();
  // ground
  ctx.fillStyle = "#1b2540";
  ctx.fillRect(0, groundY, W, H - groundY);
  // launch marker
  ctx.fillStyle = "#4fc3f7";
  ctx.fillRect(originX - 6, groundY - 6, 12, 6);

  // trail
  if (pTrail.checked && trail.length > 1) {
    ctx.strokeStyle = "rgba(124,77,255,0.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    trail.forEach((pt, i) => {
      const sx = originX + pt.x * SCALE;
      const sy = groundY - pt.y * SCALE;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.stroke();
  }

  // projectile
  if (projectile) {
    const sx = originX + projectile.x * SCALE;
    const sy = groundY - projectile.y * SCALE;
    ctx.fillStyle = "#ffd54f";
    ctx.beginPath();
    ctx.arc(sx, sy, 8, 0, Math.PI * 2);
    ctx.fill();
  }
}

document.getElementById("p-launch").addEventListener("click", launchProjectile);
document.getElementById("p-reset").addEventListener("click", resetProjectile);
[pSpeed, pAngle, pGrav].forEach((el) =>
  el.addEventListener("input", () => { if (!animationId) resetProjectile(); })
);

/* ===================================================================
   2) SIMPLE PENDULUM
   =================================================================== */
const peLen = bindRange("pe-len", "pe-len-out");
const peAngle = bindRange("pe-angle", "pe-angle-out");
const peGrav = bindRange("pe-grav", "pe-grav-out", (v) => v.toFixed(1));
const peDamp = bindRange("pe-damp", "pe-damp-out", (v) => v.toFixed(3));

let pendulum = null;
const pivot = { x: W / 2, y: 80 };

function resetPendulum() {
  stopLoop();
  pendulum = {
    theta: (parseFloat(peAngle.value) * Math.PI) / 180,
    omega: 0,
  };
  drawPendulum();
  const L = parseFloat(peLen.value) / 100; // treat px as scaled meters
  const g = parseFloat(peGrav.value);
  const T = 2 * Math.PI * Math.sqrt(L / g);
  setHud(`Péndulo (en reposo)\nPeriodo teórico T ≈ ${T.toFixed(2)} s`);
}

function startPendulum() {
  stopLoop();
  if (!pendulum) resetPendulum();
  loopPendulum();
}

function loopPendulum() {
  const L = parseFloat(peLen.value);
  const g = parseFloat(peGrav.value);
  const damp = parseFloat(peDamp.value);
  const dt = 0.16;
  // angular acceleration: -(g/L)*sin(theta)
  const alpha = -(g / (L / 30)) * Math.sin(pendulum.theta);
  pendulum.omega += alpha * dt;
  pendulum.omega *= 1 - damp;
  pendulum.theta += pendulum.omega * dt;

  drawPendulum();
  const deg = (pendulum.theta * 180) / Math.PI;
  setHud(
    `Oscilando\n` +
    `Ángulo: ${deg.toFixed(1)}°\n` +
    `Vel. angular: ${pendulum.omega.toFixed(3)} rad/s`
  );
  animationId = requestAnimationFrame(loopPendulum);
}

function drawPendulum() {
  clearScene();
  const L = parseFloat(peLen.value);
  const bobX = pivot.x + L * Math.sin(pendulum.theta);
  const bobY = pivot.y + L * Math.cos(pendulum.theta);

  // arc reference
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.beginPath();
  ctx.arc(pivot.x, pivot.y, L, 0, Math.PI, false);
  ctx.stroke();

  // rod
  ctx.strokeStyle = "#9aa6c4";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(pivot.x, pivot.y);
  ctx.lineTo(bobX, bobY);
  ctx.stroke();

  // pivot
  ctx.fillStyle = "#4fc3f7";
  ctx.beginPath();
  ctx.arc(pivot.x, pivot.y, 6, 0, Math.PI * 2);
  ctx.fill();

  // bob
  const grad = ctx.createRadialGradient(bobX - 5, bobY - 5, 4, bobX, bobY, 22);
  grad.addColorStop(0, "#ffe082");
  grad.addColorStop(1, "#ff7043");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(bobX, bobY, 20, 0, Math.PI * 2);
  ctx.fill();
}

document.getElementById("pe-start").addEventListener("click", startPendulum);
document.getElementById("pe-reset").addEventListener("click", resetPendulum);
[peLen, peAngle, peGrav].forEach((el) =>
  el.addEventListener("input", () => { if (!animationId) resetPendulum(); })
);

/* ===================================================================
   3) GRAVITY + COLLISIONS
   =================================================================== */
const gCount = bindRange("g-count", "g-count-out");
const gGrav = bindRange("g-grav", "g-grav-out", (v) => v.toFixed(2));
const gRest = bindRange("g-rest", "g-rest-out", (v) => v.toFixed(2));

let balls = [];
const PALETTE = ["#4fc3f7", "#7c4dff", "#ff7043", "#ffd54f", "#66bb6a", "#ec407a"];

function makeBalls() {
  const n = parseInt(gCount.value, 10);
  balls = [];
  for (let i = 0; i < n; i++) {
    const r = 10 + Math.random() * 14;
    balls.push({
      x: r + Math.random() * (W - 2 * r),
      y: r + Math.random() * (H / 2),
      vx: (Math.random() - 0.5) * 8,
      vy: (Math.random() - 0.5) * 4,
      r,
      m: r * r,
      color: PALETTE[i % PALETTE.length],
    });
  }
}

function resetGravity() {
  stopLoop();
  makeBalls();
  drawBalls();
  setHud(`Gravedad y colisiones (en reposo)\nPelotas: ${balls.length}`);
}

function startGravity() {
  stopLoop();
  if (!balls.length) makeBalls();
  loopGravity();
}

function loopGravity() {
  const g = parseFloat(gGrav.value);
  const rest = parseFloat(gRest.value);

  for (const b of balls) {
    b.vy += g;
    b.x += b.vx;
    b.y += b.vy;

    // walls
    if (b.x - b.r < 0) { b.x = b.r; b.vx = -b.vx * rest; }
    if (b.x + b.r > W) { b.x = W - b.r; b.vx = -b.vx * rest; }
    if (b.y - b.r < 0) { b.y = b.r; b.vy = -b.vy * rest; }
    if (b.y + b.r > H) { b.y = H - b.r; b.vy = -b.vy * rest; b.vx *= 0.99; }
  }

  // pairwise collisions
  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) {
      resolveCollision(balls[i], balls[j], rest);
    }
  }

  drawBalls();
  let ke = 0;
  for (const b of balls) ke += 0.5 * b.m * (b.vx * b.vx + b.vy * b.vy);
  setHud(`Simulando\nPelotas: ${balls.length}\nEnergía cinética: ${(ke / 1000).toFixed(1)} kJ*`);
  animationId = requestAnimationFrame(loopGravity);
}

function resolveCollision(a, b, rest) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = a.r + b.r;
  if (dist === 0 || dist >= minDist) return;

  // normalize
  const nx = dx / dist;
  const ny = dy / dist;

  // separate overlap
  const overlap = minDist - dist;
  const totalM = a.m + b.m;
  a.x -= nx * overlap * (b.m / totalM);
  a.y -= ny * overlap * (b.m / totalM);
  b.x += nx * overlap * (a.m / totalM);
  b.y += ny * overlap * (a.m / totalM);

  // relative velocity along normal
  const dvx = b.vx - a.vx;
  const dvy = b.vy - a.vy;
  const vn = dvx * nx + dvy * ny;
  if (vn > 0) return; // separating

  const impulse = (-(1 + rest) * vn) / (1 / a.m + 1 / b.m);
  const ix = impulse * nx;
  const iy = impulse * ny;
  a.vx -= ix / a.m;
  a.vy -= iy / a.m;
  b.vx += ix / b.m;
  b.vy += iy / b.m;
}

function drawBalls() {
  clearScene();
  for (const b of balls) {
    const grad = ctx.createRadialGradient(b.x - b.r / 3, b.y - b.r / 3, b.r / 4, b.x, b.y, b.r);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.25, b.color);
    grad.addColorStop(1, "#0c1020");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

document.getElementById("g-start").addEventListener("click", startGravity);
document.getElementById("g-reset").addEventListener("click", resetGravity);
gCount.addEventListener("input", () => { if (!animationId) resetGravity(); });

/* ===================================================================
   Dispatcher
   =================================================================== */
function resetCurrent() {
  if (currentSim === "projectile") resetProjectile();
  else if (currentSim === "pendulum") resetPendulum();
  else if (currentSim === "gravity") resetGravity();
}

// Initial render
resetProjectile();
