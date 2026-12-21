// The three MedEvac missions and their world markers: distress-signal rings to
// thread, a buoyed drop zone for medical crates, and a flare-lit water landing
// strip. Each mission is a small state machine the main loop advances.

import { clamp } from './util.js';
import { channelX } from './terrain.js';

export const MISSIONS = [
  {
    id: 'rings',
    title: 'Mission 1 · Distress Rings',
    brief: 'A fishing boat is taking on water. Thread every signal ring down the fjord to pinpoint her before dark.',
    detail: '6 rings · gentle turns · watch your speed in the bends',
  },
  {
    id: 'drop',
    title: 'Mission 2 · Medical Drop',
    brief: 'The village clinic is cut off by ice. Drop three medical crates into the buoyed zone — lead the target, mind your height.',
    detail: '3 crates on target · 5 aboard · Space to drop',
  },
  {
    id: 'landing',
    title: 'Mission 3 · Fjord Landing',
    brief: 'Bring the patient home. Line up on the flare-lit water strip, flare gently and settle the floats on the fjord.',
    detail: 'Touch down 65–120 kt · sink under 900 fpm · wings level',
  },
];

// Build the objective layout for a mission. North is negative z, down the fjord.
export function buildObjectives(missionId) {
  if (missionId === 'rings') {
    const offsets = [0, -70, 60, -45, 75, 0];
    const heights = [118, 96, 132, 88, 122, 104];
    return offsets.map((off, i) => {
      const z = -420 - i * 430;
      return { kind: 'ring', x: channelX(z) + off, y: heights[i], z, radius: 34, done: false };
    });
  }
  if (missionId === 'drop') {
    const z = -1150;
    return [{ kind: 'dropzone', x: channelX(z), y: 0, z, radius: 95, done: false }];
  }
  // Landing strip: a long rectangle of water marked by flare buoys.
  const zNear = -620, zFar = -1560;
  return [{
    kind: 'strip',
    x: channelX((zNear + zFar) / 2), y: 0, z: (zNear + zFar) / 2,
    zNear, zFar, halfWidth: 58, done: false,
  }];
}

export function startPose(missionId) {
  if (missionId === 'landing') {
    return { x: channelX(260), y: 150, z: 260, heading: 0, speed: 52, throttle: 0.42 };
  }
  if (missionId === 'drop') {
    return { x: channelX(420), y: 165, z: 420, heading: 0, speed: 58, throttle: 0.55 };
  }
  return { x: channelX(320), y: 122, z: 320, heading: 0, speed: 56, throttle: 0.55 };
}

// Draw every objective marker, far to near, plus falling crates and splashes.
export function drawObjectives(ctx, cam, objectives, crates, splashes, time, activeIndex) {
  const items = objectives
    .map((obj, i) => ({ obj, i, depth: Math.hypot(obj.x - cam.x, obj.z - cam.z) }))
    .sort((a, b) => b.depth - a.depth);
  for (const { obj, i } of items) {
    if (obj.kind === 'ring') drawRing(ctx, cam, obj, time, i === activeIndex, obj.done);
    else if (obj.kind === 'dropzone') drawDropZone(ctx, cam, obj, time);
    else if (obj.kind === 'strip') drawLandingStrip(ctx, cam, obj, time);
  }
  for (const crate of crates) drawCrate(ctx, cam, crate, time);
  for (const splash of splashes) drawSplash(ctx, cam, splash);
}

function drawRing(ctx, cam, ring, time, active, done) {
  const centre = cam.project(ring.x, ring.y, ring.z);
  if (!centre) return;
  const r = ring.radius * centre.scale;
  if (r < 2) return;
  const pulse = active ? 1 + Math.sin(time * 3.4) * 0.035 : 1;
  // Beacon of light rising from the water so the next ring reads at distance.
  if (active && !done) {
    const base = cam.project(ring.x, 0, ring.z);
    if (base) {
      const grad = ctx.createLinearGradient(0, centre.y, 0, base.y);
      grad.addColorStop(0, 'rgba(120,255,190,0.20)');
      grad.addColorStop(1, 'rgba(120,255,190,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(centre.x - r * 0.5, centre.y);
      ctx.lineTo(centre.x + r * 0.5, centre.y);
      ctx.lineTo(base.x + r * 0.16, base.y);
      ctx.lineTo(base.x - r * 0.16, base.y);
      ctx.closePath(); ctx.fill();
    }
  }
  const color = done ? 'rgba(110,140,160,0.45)' : active ? '#4dff9d' : 'rgba(255,190,90,0.85)';
  ctx.save();
  ctx.translate(centre.x, centre.y);
  ctx.scale(pulse, pulse);
  ctx.strokeStyle = color;
  ctx.lineWidth = clamp(r * 0.09, 2.5, 15);
  ctx.shadowColor = color;
  ctx.shadowBlur = active ? 22 : 8;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.shadowBlur = 0;
  // Segment lights around the rim, chasing when active.
  const lights = 14;
  for (let i = 0; i < lights; i++) {
    const a = (i / lights) * Math.PI * 2 + (active ? time * 0.9 : 0);
    ctx.fillStyle = done ? 'rgba(160,190,210,0.5)' : (i % 2 ? '#ffffff' : color);
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, clamp(r * 0.045, 1.6, 6), 0, Math.PI * 2);
    ctx.fill();
  }
  if (active && !done) {
    // Direction chevrons inside the hoop.
    ctx.fillStyle = 'rgba(190,255,220,0.9)';
    for (const dy of [-0.34, 0, 0.34]) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.2, r * dy - r * 0.1);
      ctx.lineTo(0, r * dy + r * 0.08);
      ctx.lineTo(r * 0.2, r * dy - r * 0.1);
      ctx.lineTo(r * 0.2, r * dy - r * 0.2);
      ctx.lineTo(0, r * dy - r * 0.02);
      ctx.lineTo(-r * 0.2, r * dy - r * 0.2);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

function drawDropZone(ctx, cam, zone, time) {
  // Concentric target rings painted on the water, buoy lights, a clinic raft.
  for (const [frac, color] of [[1, 'rgba(255,90,70,0.85)'], [0.66, 'rgba(255,210,90,0.9)'], [0.34, 'rgba(90,255,150,0.95)']]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= 44; i++) {
      const a = (i / 44) * Math.PI * 2;
      const p = cam.project(zone.x + Math.cos(a) * zone.radius * frac, 0.6, zone.z + Math.sin(a) * zone.radius * frac);
      if (!p) { started = false; continue; }
      if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  // Red cross at the bullseye.
  const c = cam.project(zone.x, 1, zone.z);
  if (c) {
    const s = clamp(c.scale * 17, 3, 44);
    ctx.fillStyle = 'rgba(255,70,60,0.92)';
    ctx.fillRect(c.x - s * 0.22, c.y - s * 0.3, s * 0.44, s * 0.6);
    ctx.fillRect(c.x - s * 0.55, c.y - s * 0.13, s * 1.1, s * 0.26);
  }
  // Buoys bobbing around the rim with blinking lamps.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const bx = zone.x + Math.cos(a) * zone.radius;
    const bz = zone.z + Math.sin(a) * zone.radius;
    const bob = Math.sin(time * 1.8 + i * 1.3) * 0.7;
    const p = cam.project(bx, 2.2 + bob, bz);
    if (!p) continue;
    const s = clamp(p.scale * 3.2, 1.4, 10);
    ctx.fillStyle = '#e8eef4';
    ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d0342c';
    ctx.fillRect(p.x - s, p.y - s * 0.3, s * 2, s * 0.55);
    const blink = (time * 0.9 + i * 0.37) % 1 < 0.45;
    if (blink) {
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath(); ctx.arc(p.x, p.y - s * 1.5, s * 0.55, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Smoke column from the village so the zone can be found from afar.
  for (let i = 0; i < 7; i++) {
    const rise = ((time * 0.14 + i / 7) % 1);
    const p = cam.project(zone.x + 150 + rise * 40, 6 + rise * 120, zone.z + 60);
    if (!p) continue;
    ctx.fillStyle = `rgba(200,210,225,${0.20 * (1 - rise)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, clamp(p.scale * (6 + rise * 20), 2, 40), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLandingStrip(ctx, cam, strip, time) {
  // Flare buoys in two lines, threshold bar, centreline dashes and PAPI lights.
  const rows = 15;
  for (let i = 0; i <= rows; i++) {
    const z = strip.zNear + (strip.zFar - strip.zNear) * (i / rows);
    const cx = channelX(z);
    for (const side of [-1, 1]) {
      const p = cam.project(cx + side * strip.halfWidth, 1.6, z);
      if (!p) continue;
      const s = clamp(p.scale * 2.6, 1.2, 9);
      const flicker = 0.75 + 0.25 * Math.sin(time * 9 + i * 2.1 + side);
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, s * 4.6);
      glow.addColorStop(0, `rgba(255,166,60,${0.75 * flicker})`);
      glow.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(p.x - s * 4.6, p.y - s * 4.6, s * 9.2, s * 9.2);
      ctx.fillStyle = '#ffe6b8';
      ctx.beginPath(); ctx.arc(p.x, p.y, s * 0.62, 0, Math.PI * 2); ctx.fill();
    }
    // Centreline dash.
    if (i % 2 === 0 && i < rows) {
      const z2 = strip.zNear + (strip.zFar - strip.zNear) * ((i + 0.55) / rows);
      const a = cam.project(channelX(z), 0.5, z);
      const b = cam.project(channelX(z2), 0.5, z2);
      if (a && b) {
        ctx.strokeStyle = 'rgba(235,245,255,0.75)';
        ctx.lineWidth = clamp(a.scale * 1.6, 1, 7);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
  }
  // Threshold bar across the near end.
  const t0 = cam.project(channelX(strip.zNear) - strip.halfWidth, 0.7, strip.zNear);
  const t1 = cam.project(channelX(strip.zNear) + strip.halfWidth, 0.7, strip.zNear);
  if (t0 && t1) {
    ctx.strokeStyle = 'rgba(120,255,170,0.95)';
    ctx.lineWidth = clamp(t0.scale * 2.4, 2, 10);
    ctx.beginPath(); ctx.moveTo(t0.x, t0.y); ctx.lineTo(t1.x, t1.y); ctx.stroke();
  }
  // Glide-path lights beside the threshold: two white, two red when on slope.
  for (let i = 0; i < 4; i++) {
    const p = cam.project(channelX(strip.zNear) - strip.halfWidth - 16 - i * 9, 3, strip.zNear);
    if (!p) continue;
    const s = clamp(p.scale * 2.2, 1.2, 8);
    ctx.fillStyle = i < 2 ? '#ffffff' : '#ff5040';
    ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, Math.PI * 2); ctx.fill();
  }
  // Approach beacon tower on the shore.
  const towerX = channelX(strip.zNear) + strip.halfWidth + 52;
  const base = cam.project(towerX, 0, strip.zNear + 40);
  const top = cam.project(towerX, 21, strip.zNear + 40);
  if (base && top) {
    ctx.strokeStyle = 'rgba(190,205,225,0.85)';
    ctx.lineWidth = clamp(base.scale * 1.4, 1, 5);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    const sweep = (time * 0.7) % 1 < 0.12;
    ctx.fillStyle = sweep ? '#b8ffd2' : 'rgba(120,255,170,0.55)';
    ctx.beginPath(); ctx.arc(top.x, top.y, clamp(top.scale * 1.9, 1.6, 7), 0, Math.PI * 2); ctx.fill();
  }
}

function drawCrate(ctx, cam, crate, time) {
  const p = cam.project(crate.x, crate.y, crate.z);
  if (!p) return;
  const s = clamp(p.scale * 3.4, 2, 30);
  // Parachute canopy.
  const sway = Math.sin(time * 2.2 + crate.seed) * s * 0.16;
  ctx.fillStyle = '#e04438';
  ctx.beginPath();
  ctx.arc(p.x + sway, p.y - s * 1.7, s * 1.25, Math.PI, 0);
  ctx.quadraticCurveTo(p.x + sway, p.y - s * 1.15, p.x + sway - s * 1.25, p.y - s * 1.7);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(p.x + sway, p.y - s * 1.7, s * 0.62, Math.PI, 0);
  ctx.quadraticCurveTo(p.x + sway, p.y - s * 1.3, p.x + sway - s * 0.62, p.y - s * 1.7);
  ctx.closePath(); ctx.fill();
  // Lines and crate with red cross.
  ctx.strokeStyle = 'rgba(230,240,250,0.8)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(p.x + sway - s * 1.2, p.y - s * 1.65); ctx.lineTo(p.x - s * 0.5, p.y - s * 0.5);
  ctx.moveTo(p.x + sway + s * 1.2, p.y - s * 1.65); ctx.lineTo(p.x + s * 0.5, p.y - s * 0.5);
  ctx.stroke();
  ctx.fillStyle = '#c8a468';
  ctx.fillRect(p.x - s * 0.62, p.y - s * 0.55, s * 1.24, s * 1.1);
  ctx.strokeStyle = 'rgba(90,64,32,0.8)';
  ctx.strokeRect(p.x - s * 0.62, p.y - s * 0.55, s * 1.24, s * 1.1);
  ctx.fillStyle = '#d0342c';
  ctx.fillRect(p.x - s * 0.14, p.y - s * 0.42, s * 0.28, s * 0.84);
  ctx.fillRect(p.x - s * 0.42, p.y - s * 0.14, s * 0.84, s * 0.28);
}

function drawSplash(ctx, cam, splash) {
  const p = cam.project(splash.x, 1, splash.z);
  if (!p) return;
  const t = splash.age / splash.life;
  const r = clamp(p.scale * (4 + t * 30), 2, 90);
  ctx.strokeStyle = `rgba(215,240,252,${0.75 * (1 - t)})`;
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.3, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.6, r * 0.18, 0, 0, Math.PI * 2); ctx.stroke();
  if (t < 0.45) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const d = r * 0.5 * (t / 0.45);
      ctx.fillStyle = `rgba(230,246,255,${0.8 * (1 - t / 0.45)})`;
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * d, p.y - Math.abs(Math.sin(a)) * d * 0.7 - t * 22, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Screen-space marker pointing at the current objective, clamped to the frame.
export function drawObjectiveMarker(ctx, w, h, cam, target, label) {
  if (!target) return;
  const p = cam.project(target.x, target.y, target.z);
  const margin = 74;
  let x, y, onScreen = true;
  if (!p) {
    // Behind the camera: point down toward the bottom edge.
    x = w / 2; y = h - 190; onScreen = false;
  } else {
    x = clamp(p.x, margin, w - margin);
    y = clamp(p.y, 120, h - 210);
    onScreen = x === p.x && y === p.y;
  }
  const dist = Math.round(Math.hypot(target.x - cam.x, target.z - cam.z));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = '#4dff9d';
  ctx.lineWidth = 2.6;
  ctx.strokeRect(-13, -13, 26, 26);
  ctx.restore();
  ctx.fillStyle = '#d9ffe8';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(onScreen ? `${label} ${dist} m` : `${label} — turn ${dist} m`, x, y - 24);
  ctx.textAlign = 'left';
}
