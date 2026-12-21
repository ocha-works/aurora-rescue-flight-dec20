// The rescue seaplane, drawn large from a chase camera: twin wing engines with
// blurred propellers, red-and-white MedEvac livery, floats on struts, blinking
// navigation lights and spray when skimming the fjord.

import { clamp } from './util.js';

export function drawAircraft(ctx, w, h, plane, time, opts = {}) {
  const scale = (opts.scale || 1) * Math.min(w, h) / 800;
  const cx = w / 2 + (opts.offsetX || 0);
  const cy = h * 0.558 + plane.pitch * -34 + Math.sin(time * 1.7) * 2.2 + (opts.offsetY || 0);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.bank * 0.62);
  ctx.scale(scale, scale);

  const wingSpan = 590, wingY = -34;
  const throttle = plane.throttle;

  // Propeller discs first, behind the wing leading edge from this angle.
  for (const side of [-1, 1]) drawPropDisc(ctx, side * 168, wingY - 6, 74, throttle, time, side);

  // Main wing: tapered, slight dihedral, red tips.
  wing(ctx, -wingSpan / 2, wingY + 16, wingSpan / 2, wingY + 16, 30);
  ctx.fillStyle = '#c9332b';
  ctx.beginPath();
  ctx.moveTo(-wingSpan / 2, wingY + 16); ctx.lineTo(-wingSpan / 2 + 52, wingY + 9);
  ctx.lineTo(-wingSpan / 2 + 52, wingY + 34); ctx.lineTo(-wingSpan / 2, wingY + 40);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(wingSpan / 2, wingY + 16); ctx.lineTo(wingSpan / 2 - 52, wingY + 9);
  ctx.lineTo(wingSpan / 2 - 52, wingY + 34); ctx.lineTo(wingSpan / 2, wingY + 40);
  ctx.closePath(); ctx.fill();
  // Aileron hinge lines.
  ctx.strokeStyle = 'rgba(30,40,60,0.35)';
  ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 196, wingY + 27); ctx.lineTo(side * 282, wingY + 33); ctx.stroke();
  }

  // Engine nacelles on the wing.
  for (const side of [-1, 1]) drawNacelle(ctx, side * 168, wingY);

  // Fuselage: rounded hull tapering to the tail closest to camera.
  const hull = ctx.createLinearGradient(-58, 0, 58, 0);
  hull.addColorStop(0, '#8fa3b8');
  hull.addColorStop(0.28, '#e8eef4');
  hull.addColorStop(0.55, '#ffffff');
  hull.addColorStop(1, '#7e93a9');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(0, -118);                                   // nose top, far away
  ctx.bezierCurveTo(40, -104, 54, -52, 52, 6);
  ctx.bezierCurveTo(50, 66, 34, 118, 16, 148);
  ctx.quadraticCurveTo(0, 160, -16, 148);
  ctx.bezierCurveTo(-34, 118, -50, 66, -52, 6);
  ctx.bezierCurveTo(-54, -52, -40, -104, 0, -118);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(24,38,58,0.45)';
  ctx.lineWidth = 2; ctx.stroke();

  // Rescue cheatline sweeping along the hull.
  ctx.fillStyle = '#c9332b';
  ctx.beginPath();
  ctx.moveTo(-51, 22);
  ctx.bezierCurveTo(-30, 34, 30, 34, 51, 22);
  ctx.lineTo(49, 44);
  ctx.bezierCurveTo(28, 56, -28, 56, -49, 44);
  ctx.closePath(); ctx.fill();

  // Cockpit glazing with dusk reflections.
  const glass = ctx.createLinearGradient(-34, -108, 34, -62);
  glass.addColorStop(0, '#2c4a6e');
  glass.addColorStop(0.5, '#7fb2d9');
  glass.addColorStop(1, '#1d3552');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-33, -66);
  ctx.quadraticCurveTo(-30, -102, 0, -108);
  ctx.quadraticCurveTo(30, -102, 33, -66);
  ctx.quadraticCurveTo(0, -56, -33, -66);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(16,28,44,0.8)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -108); ctx.lineTo(0, -61); ctx.stroke();
  ctx.fillStyle = 'rgba(255,190,120,0.5)';
  ctx.beginPath();
  ctx.moveTo(-26, -70); ctx.lineTo(-8, -102); ctx.lineTo(2, -102); ctx.lineTo(-14, -68);
  ctx.closePath(); ctx.fill();

  // Cabin windows down both sides.
  ctx.fillStyle = '#274b6d';
  for (let i = 0; i < 4; i++) {
    const y = -34 + i * 21, inset = 44 - i * 2.5;
    roundRect(ctx, -inset - 6, y, 12, 13, 5); ctx.fill();
    roundRect(ctx, inset - 6, y, 12, 13, 5); ctx.fill();
  }

  // Red cross roundel on the rear fuselage — the MedEvac signature.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(0, 92, 27, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(24,38,58,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#d0342c';
  ctx.fillRect(-6, 74, 12, 36);
  ctx.fillRect(-18, 86, 36, 12);

  // Vertical fin rising toward the camera, red with white cross.
  const fin = ctx.createLinearGradient(0, -30, 0, 150);
  fin.addColorStop(0, '#e04438');
  fin.addColorStop(1, '#a32420');
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-7, 148);
  ctx.lineTo(-9, 26);
  ctx.quadraticCurveTo(-8, -2, 4, -8);
  ctx.quadraticCurveTo(14, 4, 13, 34);
  ctx.lineTo(11, 148);
  ctx.quadraticCurveTo(2, 156, -7, 148);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(60,10,10,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-2.5, 44, 7, 30);
  ctx.fillRect(-9.5, 55, 21, 8);

  // Tailplane at the very back, widest thing nearest the camera.
  wing(ctx, -138, 128, 138, 128, 24, '#dfe7ef');
  ctx.fillStyle = '#c9332b';
  ctx.fillRect(-138, 126, 34, 22);
  ctx.fillRect(104, 126, 34, 22);

  // Floats on struts below the hull.
  for (const side of [-1, 1]) drawFloat(ctx, side);
  // Cross struts between the floats.
  ctx.strokeStyle = '#5a6c80';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-96, 150); ctx.lineTo(96, 150); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-96, 196); ctx.lineTo(96, 196); ctx.stroke();

  // Navigation lights: red left, green right, white strobe on the tail.
  navLight(ctx, -wingSpan / 2 + 4, wingY + 28, '#ff3b30', 1);
  navLight(ctx, wingSpan / 2 - 4, wingY + 28, '#2ee66b', 1);
  const strobe = (time * 1.4) % 1 < 0.07 ? 1 : 0.12;
  navLight(ctx, 0, 152, '#ffffff', strobe);
  const beacon = 0.35 + 0.65 * Math.abs(Math.sin(time * 3.2));
  navLight(ctx, 0, -16, '#ff5040', beacon);

  // Exhaust shimmer and, low over water, a rooster tail of spray.
  if (plane.y < 26 && plane.speed > 30) drawSpray(ctx, plane, time);

  ctx.restore();

  // Soft shadow blob on the water when low, anchoring the aircraft to the scene.
  if (plane.y < 130 && opts.shadowY) {
    const a = clamp(0.34 - plane.y / 520, 0.04, 0.34);
    ctx.fillStyle = `rgba(4,12,24,${a})`;
    ctx.beginPath();
    ctx.ellipse(cx, opts.shadowY, 150 * scale, 17 * scale, plane.bank * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function wing(ctx, x1, y1, x2, y2, chord, color = '#eef3f8') {
  const grad = ctx.createLinearGradient(0, y1 - 14, 0, y1 + chord);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.55, color);
  grad.addColorStop(1, '#93a7bc');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(0, y1 - 17, x2, y2);
  ctx.lineTo(x2, y2 + chord - 6);
  ctx.quadraticCurveTo(0, y1 + chord + 4, x1, y1 + chord - 6);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(24,38,58,0.4)';
  ctx.lineWidth = 2; ctx.stroke();
}

function drawNacelle(ctx, x, y) {
  const grad = ctx.createLinearGradient(x - 26, 0, x + 26, 0);
  grad.addColorStop(0, '#7e93a9');
  grad.addColorStop(0.45, '#f4f8fb');
  grad.addColorStop(1, '#6d8299');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(x, y + 4, 27, 46, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(24,38,58,0.45)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#c9332b';
  ctx.fillRect(x - 27, y + 18, 54, 9);
  // Intake and exhaust.
  ctx.fillStyle = '#22344a';
  ctx.beginPath(); ctx.ellipse(x, y - 34, 15, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a3f46';
  ctx.fillRect(x + (x < 0 ? -30 : 22), y + 30, 9, 16);
}

function drawPropDisc(ctx, x, y, r, throttle, time, side) {
  const spin = time * (14 + throttle * 46) * side;
  ctx.save();
  ctx.translate(x, y);
  // Translucent disc with a bright rim arc.
  ctx.fillStyle = `rgba(200,218,236,${0.05 + throttle * 0.07})`;
  ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.96, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(230,240,250,${0.16 + throttle * 0.22})`;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.96, 0, spin % 6.28, (spin % 6.28) + 4.4); ctx.stroke();
  // Three blurred blades.
  for (let i = 0; i < 3; i++) {
    const a = spin + i * (Math.PI * 2 / 3);
    ctx.save();
    ctx.rotate(a);
    const blade = ctx.createLinearGradient(0, 0, 0, -r);
    blade.addColorStop(0, 'rgba(28,34,44,0.85)');
    blade.addColorStop(0.82, 'rgba(28,34,44,0.55)');
    blade.addColorStop(0.9, 'rgba(240,200,60,0.9)');
    blade.addColorStop(1, 'rgba(240,200,60,0.15)');
    ctx.fillStyle = blade;
    ctx.beginPath();
    ctx.moveTo(-6, -8); ctx.lineTo(-4, -r); ctx.lineTo(5, -r); ctx.lineTo(7, -8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // Spinner cone.
  ctx.fillStyle = '#d0342c';
  ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath(); ctx.arc(-3.5, -3.5, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawFloat(ctx, side) {
  const x = side * 96;
  // Struts from hull and wing down to the float.
  ctx.strokeStyle = '#64788e';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(side * 34, 62); ctx.lineTo(x, 158); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(side * 40, 108); ctx.lineTo(x, 196); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(side * 150, 6); ctx.lineTo(x, 162); ctx.stroke();
  // Float body: long torpedo, stepped hull, red top stripe.
  const grad = ctx.createLinearGradient(x - 20, 0, x + 20, 0);
  grad.addColorStop(0, '#7e93a9');
  grad.addColorStop(0.45, '#f2f6fa');
  grad.addColorStop(1, '#677d94');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x, 128);
  ctx.bezierCurveTo(x + 19, 142, x + 20, 188, x + 13, 224);
  ctx.quadraticCurveTo(x, 238, x - 13, 224);
  ctx.bezierCurveTo(x - 20, 188, x - 19, 142, x, 128);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(24,38,58,0.45)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#c9332b';
  ctx.beginPath();
  ctx.moveTo(x - 17, 168); ctx.quadraticCurveTo(x, 176, x + 17, 168);
  ctx.lineTo(x + 16, 182); ctx.quadraticCurveTo(x, 190, x - 16, 182);
  ctx.closePath(); ctx.fill();
  // Step notch.
  ctx.fillStyle = 'rgba(24,38,58,0.35)';
  ctx.fillRect(x - 15, 202, 30, 4);
}

function navLight(ctx, x, y, color, intensity) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, 26);
  glow.addColorStop(0, color);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = clamp(intensity, 0, 1);
  ctx.fillStyle = glow;
  ctx.fillRect(x - 26, y - 26, 52, 52);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawSpray(ctx, plane, time) {
  ctx.save();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 26; i++) {
      const t = ((time * 2.6 + i * 0.37) % 1);
      const x = side * 96 + (Math.sin(i * 12.9) * 26) * t + side * t * 34;
      const y = 226 + t * 66 - Math.sin(t * Math.PI) * 26;
      ctx.fillStyle = `rgba(220,238,250,${0.55 * (1 - t)})`;
      ctx.beginPath(); ctx.arc(x, y, 2 + t * 6, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
