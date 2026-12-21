// The fjord itself: a winding water channel between snow-capped walls, drawn as a
// projected height-field grid. Dusk sky, aurora ribbons, stars, moon, village
// lights along the shore and fog toward the horizon give the scene its mood.

import { clamp, lerp, seeded, mixColor } from './util.js';

// Centre line of the water channel as it snakes north (negative z).
export function channelX(z) {
  return 190 * Math.sin(z * 0.0015) + 95 * Math.sin(z * 0.00062 + 2.1);
}

// Terrain height in metres. Water sits at 0; the walls climb steeply past the shore.
export function terrainHeight(x, z) {
  const dist = Math.abs(x - channelX(z));
  if (dist < 165) return -6 + dist * 0.02;              // open water
  const t = (dist - 165) / 520;
  const wall = 330 * (1 - Math.exp(-t * 2.4));
  const ridge = 46 * Math.sin(x * 0.011 + z * 0.004) * Math.sin(z * 0.009 - x * 0.003);
  const detail = 18 * Math.sin(x * 0.045) * Math.sin(z * 0.038 + 1.7);
  const shoulder = 60 * Math.exp(-Math.pow((dist - 230) / 90, 2)); // forested bench
  return Math.max(0, wall + (ridge + detail) * Math.min(1, t * 2) + shoulder * 0.5 - 4);
}

export function isWater(x, z) { return terrainHeight(x, z) <= 0.5; }

// Camera basis from the aircraft heading. Forward points north at heading 0.
export function makeCamera(plane, width, height) {
  const fx = Math.sin(plane.heading), fz = -Math.cos(plane.heading);
  const rx = Math.cos(plane.heading), rz = Math.sin(plane.heading);
  const camX = plane.x - fx * 36, camZ = plane.z - fz * 36;
  const camY = plane.y + 11;
  // Look slightly down so the fjord fills the lower frame and the horizon sits high.
  const lookDown = 0.16 + plane.pitch * 0.25;
  const fwd = [fx, -lookDown, fz];
  const right = [rx, 0, rz];
  // up = right x fwd (approx, renormalised by projection use)
  const up = [
    right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0],
  ];
  const focal = height * 1.05;
  return {
    x: camX, y: camY, z: camZ, fx, fz, rx, rz,
    project(x, y, z) {
      const dx = x - camX, dy = y - camY, dz = z - camZ;
      const cz = dx * fwd[0] + dy * fwd[1] + dz * fwd[2];
      if (cz < 3) return null;
      const cx = dx * right[0] + dy * right[1] + dz * right[2];
      const cy = dx * up[0] + dy * up[1] + dz * up[2];
      return { x: width / 2 + (cx / cz) * focal, y: height * 0.46 - (cy / cz) * focal, depth: cz, scale: focal / cz };
    },
  };
}

const FOG = [38, 52, 84];
function groundColor(h, slope, depth, sparkle) {
  let c;
  if (h <= 0.5) c = sparkle > 0.93 ? [86, 140, 170] : [16, 52, 78];        // fjord water
  else if (h < 14) c = [44, 66, 58];                                       // shore scrub
  else if (h < 95) c = [30, 62, 52];                                       // pine forest
  else if (h < 190) c = slope > 0.55 ? [96, 92, 104] : [52, 76, 70];       // rock / alpine
  else c = [214, 226, 240];                                                // snow
  // Warm dusk light from the west, then fog with distance.
  const lit = clamp(0.82 + slope * 0.35, 0.7, 1.18);
  c = [c[0] * lit + 14, c[1] * lit + 4, c[2] * lit];
  const fogT = clamp((depth - 260) / 1250, 0, 0.88);
  return mixColor(c, FOG, fogT);
}

export function drawSky(ctx, w, h, time, heading) {
  const grad = ctx.createLinearGradient(0, 0, 0, h * 0.62);
  grad.addColorStop(0, '#060d24');
  grad.addColorStop(0.38, '#12264d');
  grad.addColorStop(0.68, '#3d4a7d');
  grad.addColorStop(0.88, '#b35c4e');
  grad.addColorStop(1, '#e8905a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Stars, thinning toward the sunset glow.
  for (let i = 0; i < 210; i++) {
    const sx = seeded(i * 3 + 1) * w;
    const sy = seeded(i * 3 + 2) * h * 0.5;
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(time * 0.7 + i));
    ctx.fillStyle = `rgba(230,240,255,${(0.75 - sy / h) * tw})`;
    const r = seeded(i * 3 + 3) > 0.92 ? 1.8 : 1.1;
    ctx.fillRect(sx, sy, r, r);
  }

  // Moon with a soft halo, drifting slowly against the heading.
  const moonX = w * 0.8 - Math.sin(heading) * 60, moonY = h * 0.13;
  const halo = ctx.createRadialGradient(moonX, moonY, 4, moonX, moonY, 90);
  halo.addColorStop(0, 'rgba(240,246,255,0.55)');
  halo.addColorStop(1, 'rgba(240,246,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(moonX - 90, moonY - 90, 180, 180);
  ctx.fillStyle = '#eef3fb';
  ctx.beginPath(); ctx.arc(moonX, moonY, 21, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(180,196,220,0.5)';
  ctx.beginPath(); ctx.arc(moonX - 7, moonY - 4, 4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(moonX + 6, moonY + 8, 3, 0, Math.PI * 2); ctx.fill();

  drawAurora(ctx, w, h, time);
}

function drawAurora(ctx, w, h, time) {
  // Three translucent ribbons with hanging rays, breathing over the fjord.
  const bands = [
    { base: 0.10, amp: 26, hue: '80,255,170', alpha: 0.20, speed: 0.16 },
    { base: 0.17, amp: 34, hue: '70,220,200', alpha: 0.14, speed: 0.11 },
    { base: 0.05, amp: 18, hue: '150,120,255', alpha: 0.10, speed: 0.21 },
  ];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const band of bands) {
    ctx.beginPath();
    const steps = 48;
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * w;
      const y = h * band.base
        + Math.sin(i * 0.32 + time * band.speed * 4) * band.amp
        + Math.sin(i * 0.09 - time * band.speed * 2) * band.amp * 0.7;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let i = steps; i >= 0; i--) {
      const x = (i / steps) * w;
      const y = h * band.base + 92
        + Math.sin(i * 0.32 + time * band.speed * 4) * band.amp
        + Math.sin(i * 0.5 + time * 0.6) * 16;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(0, h * band.base - 30, 0, h * band.base + 130);
    g.addColorStop(0, `rgba(${band.hue},0)`);
    g.addColorStop(0.35, `rgba(${band.hue},${band.alpha})`);
    g.addColorStop(1, `rgba(${band.hue},0)`);
    ctx.fillStyle = g;
    ctx.fill();
    // Vertical rays shimmering inside the curtain.
    ctx.strokeStyle = `rgba(${band.hue},${band.alpha * 0.32})`;
    ctx.lineWidth = 3;
    for (let i = 0; i < 26; i++) {
      const x = seeded(i * 7 + band.base * 100) * w;
      const top = h * band.base + Math.sin(x * 0.004 + time * band.speed * 4) * band.amp;
      const len = 34 + seeded(i * 11) * 44 + Math.sin(time * 0.8 + i * 1.7) * 8;
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x + 6, top + len); ctx.stroke();
    }
  }
  ctx.restore();
}

// Far silhouette ridges so the horizon never looks empty between grid rows.
function drawFarRidges(ctx, w, h, heading) {
  const layers = [
    { y: 0.40, amp: 74, color: 'rgba(52,66,106,0.85)', seed: 41 },
    { y: 0.45, amp: 56, color: 'rgba(34,48,82,0.95)', seed: 97 },
  ];
  for (const layer of layers) {
    ctx.fillStyle = layer.color;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.62);
    for (let x = 0; x <= w; x += 16) {
      const n = seeded(layer.seed + Math.floor((x + heading * 320) / 90));
      const n2 = seeded(layer.seed + Math.floor((x + heading * 320) / 90) + 1);
      const peak = lerp(n, n2, ((x + heading * 320) % 90) / 90);
      ctx.lineTo(x, h * layer.y - peak * layer.amp + Math.sin(x * 0.01 + layer.seed) * 9);
    }
    ctx.lineTo(w, h * 0.62);
    ctx.closePath();
    ctx.fill();
    // Snow caps catching the last light.
    ctx.fillStyle = 'rgba(226,234,248,0.5)';
    for (let x = 24; x < w; x += 90) {
      const n = seeded(layer.seed + Math.floor((x + heading * 320) / 90));
      const y = h * layer.y - n * layer.amp;
      ctx.beginPath();
      ctx.moveTo(x - 13, y + 15); ctx.lineTo(x, y); ctx.lineTo(x + 13, y + 15);
      ctx.lineTo(x + 4, y + 11); ctx.lineTo(x, y + 16); ctx.lineTo(x - 5, y + 10);
      ctx.closePath(); ctx.fill();
    }
  }
}

const ROWS = [-60, -20, 25, 75, 135, 210, 300, 410, 545, 710, 920, 1180, 1520];
const COLS = [-1500, -1050, -740, -520, -400, -310, -240, -185, -145, -108, -74, -44, -18, 18, 44, 74, 108, 145, 185, 240, 310, 400, 520, 740, 1050, 1500];

export function drawTerrain(ctx, w, h, plane, cam, time) {
  drawFarRidges(ctx, w, h, plane.heading);
  // Project the whole grid once, then paint far rows first.
  const grid = ROWS.map((d) => COLS.map((l) => {
    const x = plane.x + cam.fx * d + cam.rx * l;
    const z = plane.z + cam.fz * d + cam.rz * l;
    const y = Math.max(0, terrainHeight(x, z));
    return { p: cam.project(x, y, z), h: y, x, z, d };
  }));
  for (let r = ROWS.length - 2; r >= 0; r--) {
    for (let c = 0; c < COLS.length - 1; c++) {
      const a = grid[r][c], b = grid[r][c + 1], e = grid[r + 1][c + 1], f = grid[r + 1][c];
      if (!a.p || !b.p || !e.p || !f.p) continue;
      const avgH = (a.h + b.h + e.h + f.h) / 4;
      const slope = clamp(Math.abs(b.h - a.h) / 60 + Math.abs(f.h - a.h) / 60, 0, 1.4);
      const sparkle = seeded(Math.floor(a.x / 46) * 31 + Math.floor(a.z / 46) * 17 + Math.floor(time * 1.4));
      ctx.fillStyle = groundColor(avgH, slope, (a.d + f.d) / 2, sparkle);
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y); ctx.lineTo(b.p.x, b.p.y);
      ctx.lineTo(e.p.x, e.p.y); ctx.lineTo(f.p.x, f.p.y);
      ctx.closePath(); ctx.fill();
    }
  }
  drawVillageLights(ctx, plane, cam, time);
  drawWaterGlints(ctx, plane, cam, time);
}

// Cabins clustered on both shores: warm windows, the rescue service's home turf.
function drawVillageLights(ctx, plane, cam, time) {
  for (let i = -6; i < 42; i++) {
    const z = Math.floor(plane.z / 150) * 150 - i * 150 + seeded(i * 13) * 70;
    for (const side of [-1, 1]) {
      if (seeded(i * 29 + side * 7) < 0.34) continue;
      const cx = channelX(z) + side * (196 + seeded(i * 17 + side) * 60);
      const homes = 2 + Math.floor(seeded(i * 19 + side) * 4);
      for (let k = 0; k < homes; k++) {
        const hx = cx + (seeded(i * 23 + k * 5 + side) - 0.5) * 54;
        const hz = z + (seeded(i * 31 + k * 3) - 0.5) * 66;
        const hy = Math.max(2, terrainHeight(hx, hz));
        const p = cam.project(hx, hy + 3, hz);
        if (!p || p.depth > 1500) continue;
        const s = clamp(p.scale * 2.6, 0.7, 7);
        // House body and roof when close enough to read.
        if (s > 2.2) {
          ctx.fillStyle = 'rgba(26,24,34,0.92)';
          ctx.fillRect(p.x - s * 1.5, p.y - s * 0.9, s * 3, s * 1.6);
          ctx.fillStyle = 'rgba(70,44,40,0.95)';
          ctx.beginPath();
          ctx.moveTo(p.x - s * 1.8, p.y - s * 0.9);
          ctx.lineTo(p.x, p.y - s * 2.1);
          ctx.lineTo(p.x + s * 1.8, p.y - s * 0.9);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(235,242,250,0.75)';
          ctx.fillRect(p.x - s * 1.8, p.y - s * 1.05, s * 3.6, s * 0.28);
        }
        const flicker = 0.82 + 0.18 * Math.sin(time * 2.3 + i * 4 + k * 9);
        ctx.fillStyle = `rgba(255,196,92,${flicker})`;
        ctx.fillRect(p.x - s * 0.32, p.y - s * 0.42, s * 0.64, s * 0.6);
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, s * 4.4);
        glow.addColorStop(0, 'rgba(255,180,80,0.30)');
        glow.addColorStop(1, 'rgba(255,180,80,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(p.x - s * 4.4, p.y - s * 4.4, s * 8.8, s * 8.8);
      }
    }
  }
}

// Sunset path glittering on the water ahead of the aircraft.
function drawWaterGlints(ctx, plane, cam, time) {
  for (let i = 0; i < 90; i++) {
    const d = 60 + seeded(i * 37) * 950;
    const l = (seeded(i * 41 + Math.floor(time * 0.7)) - 0.5) * 300;
    const x = plane.x + cam.fx * d + cam.rx * l;
    const z = plane.z + cam.fz * d + cam.rz * l;
    if (!isWater(x, z)) continue;
    const p = cam.project(x, 0.4, z);
    if (!p) continue;
    const len = clamp(p.scale * (5 + seeded(i * 43) * 9), 2, 42);
    ctx.strokeStyle = `rgba(255,${150 + Math.floor(seeded(i) * 60)},90,${0.34 * (1 - d / 1100)})`;
    ctx.lineWidth = clamp(p.scale * 0.5, 0.6, 2.4);
    ctx.beginPath(); ctx.moveTo(p.x - len / 2, p.y); ctx.lineTo(p.x + len / 2, p.y); ctx.stroke();
  }
}
