// Heads-up display and the instrument panel: artificial horizon, airspeed and
// altimeter dials, compass card, fuel / damage / throttle gauges, objective
// marker and warning banners. Always readable over the dusk scene.

import { clamp, headingLabel, formatClock } from './util.js';
import { roundRect } from './aircraft.js';

export function drawHud(ctx, w, h, state) {
  const p = state.plane;
  const headingDeg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;

  // Top-left flight data block.
  panel(ctx, 16, 16, 252, 104);
  ctx.fillStyle = '#9fd8ff';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText('AURORA RESCUE · MEDEVAC 7', 30, 38);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 25px system-ui, sans-serif';
  ctx.fillText(`${Math.round(p.y * 3.28)} ft`, 30, 68);
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = '#cfe8ff';
  ctx.fillText(`${Math.round(p.speed * 1.94)} kt`, 150, 68);
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText(`HDG ${String(Math.round(headingDeg)).padStart(3, '0')}° ${headingLabel(headingDeg)}`, 30, 92);
  const vs = p.vy * 196.85;
  ctx.fillStyle = vs < -500 ? '#ffb35c' : '#8fe3b0';
  ctx.fillText(`VS ${vs >= 0 ? '+' : ''}${Math.round(vs)} fpm`, 150, 92);
  ctx.fillStyle = '#9fd8ff';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText(`TIME ${formatClock(state.elapsed)}   SCORE ${state.score}`, 30, 112);

  // Top-right objective card.
  panel(ctx, w - 300, 16, 284, 104);
  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText(state.mission.title.toUpperCase(), w - 286, 38);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 15px system-ui, sans-serif';
  wrapText(ctx, state.objectiveText, w - 286, 60, 258, 19, 2);
  ctx.fillStyle = '#9fd8ff';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText(state.progressText, w - 286, 108);
  // Progress pips tucked into the card's top-right corner, clear of the text.
  const total = state.progressTotal, done = state.progressDone;
  for (let i = 0; i < total; i++) {
    ctx.fillStyle = i < done ? '#51e08a' : 'rgba(160,190,220,0.35)';
    ctx.beginPath();
    ctx.arc(w - 36 - (total - 1 - i) * 18, 104, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  drawCompassTape(ctx, w, headingDeg);
  drawWarnings(ctx, w, state);
  if (state.message && state.messageT > 0) drawMessage(ctx, w, h, state.message);
  drawInstrumentPanel(ctx, w, h, state);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(6,16,30,0.62)';
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,255,0.35)';
  ctx.lineWidth = 1.5; ctx.stroke();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++;
      if (lines >= maxLines) return;
      line = word;
    } else line = test;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

function drawCompassTape(ctx, w, headingDeg) {
  const cx = w / 2, y = 18, tapeW = 340;
  panel(ctx, cx - tapeW / 2, y, tapeW, 40);
  ctx.save();
  ctx.beginPath(); ctx.rect(cx - tapeW / 2 + 4, y + 2, tapeW - 8, 36); ctx.clip();
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const deg = Math.round((headingDeg + d) / 15) * 15;
    const offset = ((deg - headingDeg + 540) % 360) - 180;
    const x = cx + offset * 2.7;
    const norm = ((deg % 360) + 360) % 360;
    if (norm % 30 === 0) {
      const label = norm % 90 === 0 ? headingLabel(norm) : String(norm / 10).padStart(2, '0');
      ctx.fillStyle = norm % 90 === 0 ? '#ffd98a' : '#cfe8ff';
      ctx.fillText(label, x, y + 20);
    }
    ctx.fillRect(x - 0.75, y + 26, 1.5, 8);
  }
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ff5040';
  ctx.beginPath();
  ctx.moveTo(cx - 7, y + 40); ctx.lineTo(cx + 7, y + 40); ctx.lineTo(cx, y + 50);
  ctx.closePath(); ctx.fill();
}

function drawWarnings(ctx, w, state) {
  const warnings = [];
  if (state.stall) warnings.push(['STALL — NOSE DOWN, ADD POWER', '#ff5040']);
  if (state.plane.fuel < 22) warnings.push(['LOW FUEL', '#ffb35c']);
  if (state.plane.damage > 62) warnings.push(['AIRFRAME DAMAGE CRITICAL', '#ff5040']);
  if (state.terrainWarning) warnings.push(['TERRAIN — PULL UP', '#ff5040']);
  warnings.forEach(([text, color], i) => {
    const blink = Math.sin(state.time * 7) > -0.35;
    if (!blink) return;
    ctx.font = '800 17px system-ui, sans-serif';
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(40,6,6,0.72)';
    roundRect(ctx, w / 2 - tw / 2 - 16, 76 + i * 36, tw + 32, 30, 8); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.fillText(text, w / 2, 97 + i * 36);
    ctx.textAlign = 'left';
  });
}

function drawMessage(ctx, w, h, text) {
  ctx.font = '800 23px Georgia, serif';
  const tw = ctx.measureText(text).width;
  ctx.fillStyle = 'rgba(6,20,36,0.58)';
  roundRect(ctx, w / 2 - tw / 2 - 22, h * 0.145, tw + 44, 42, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(140,230,180,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#d9ffe8';
  ctx.textAlign = 'center';
  ctx.fillText(text, w / 2, h * 0.145 + 29);
  ctx.textAlign = 'left';
}

// The glareshield panel across the bottom: four lit dials plus engine gauges.
export function drawInstrumentPanel(ctx, w, h, state) {
  const p = state.plane;
  const panelH = 132, y0 = h - panelH;
  const grad = ctx.createLinearGradient(0, y0, 0, h);
  grad.addColorStop(0, '#1a2738');
  grad.addColorStop(0.12, '#101a29');
  grad.addColorStop(1, '#070d17');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, y0 + 26);
  ctx.quadraticCurveTo(w / 2, y0 - 16, w, y0 + 26);
  ctx.lineTo(w, h);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,255,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, y0 + 26);
  ctx.quadraticCurveTo(w / 2, y0 - 16, w, y0 + 26);
  ctx.stroke();
  // Panel screws.
  ctx.fillStyle = '#43566e';
  for (const sx of [22, w - 22]) {
    ctx.beginPath(); ctx.arc(sx, y0 + 34, 4, 0, Math.PI * 2); ctx.fill();
  }

  const cy = y0 + 72, r = 46;
  const spacing = Math.min(150, w / 7.4);
  const startX = w / 2 - spacing * 2.5;
  drawAirspeed(ctx, startX, cy, r, p.speed * 1.94);
  drawHorizon(ctx, startX + spacing, cy, r, p.bank, p.pitch);
  drawAltimeter(ctx, startX + spacing * 2, cy, r, p.y * 3.28);
  drawCompassDial(ctx, startX + spacing * 3, cy, r, p.heading);
  drawVerticalSpeed(ctx, startX + spacing * 4, cy, r, p.vy * 196.85);

  // Fuel, damage and throttle bars on the right of the dials.
  const bx = startX + spacing * 4 + 78, bw = Math.min(190, w - bx - 26);
  gaugeBar(ctx, bx, cy - 44, bw, 'FUEL', p.fuel / 100, p.fuel < 22 ? '#ffb35c' : '#51b7e0', `${Math.round(p.fuel)}%`);
  gaugeBar(ctx, bx, cy - 12, bw, 'HULL', 1 - p.damage / 100, p.damage > 62 ? '#ff5040' : '#51e08a', `${Math.round(100 - p.damage)}%`);
  gaugeBar(ctx, bx, cy + 20, bw, 'THROTTLE', p.throttle, '#ffd98a', `${Math.round(p.throttle * 100)}%`);
  if (state.crates !== undefined) {
    ctx.fillStyle = '#ffd98a';
    ctx.font = '700 11.5px system-ui, sans-serif';
    ctx.fillText(`MEDICAL CRATES ABOARD: ${state.crates}`, bx, cy + 50);
  }
}

function dialFace(ctx, x, y, r, label) {
  const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.2, x, y, r);
  grad.addColorStop(0, '#22344c');
  grad.addColorStop(1, '#0a1422');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#5d7896'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = 'rgba(160,210,255,0.25)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(x, y, r - 5, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#9fd8ff';
  ctx.font = '700 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r - 11);
  ctx.textAlign = 'left';
}

function needle(ctx, x, y, r, angle, color = '#ffb35c') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-3, 9); ctx.lineTo(0, -r + 9); ctx.lineTo(3, 9);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#dfeaf6';
  ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#22344c';
  ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
}

function ticks(ctx, x, y, r, count, startAngle, sweep, labels) {
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let i = 0; i <= count; i++) {
    const a = startAngle + sweep * (i / count);
    const inner = i % 2 === 0 ? r - 13 : r - 9;
    ctx.strokeStyle = '#cfe8ff'; ctx.lineWidth = i % 2 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x + Math.sin(a) * inner, y - Math.cos(a) * inner);
    ctx.lineTo(x + Math.sin(a) * (r - 4), y - Math.cos(a) * (r - 4));
    ctx.stroke();
    if (labels && labels[i] !== undefined) {
      ctx.fillStyle = '#eaf4ff';
      ctx.fillText(labels[i], x + Math.sin(a) * (r - 24), y - Math.cos(a) * (r - 24) + 4);
    }
  }
  ctx.textAlign = 'left';
}

function drawAirspeed(ctx, x, y, r, knots) {
  dialFace(ctx, x, y, r, 'AIRSPEED KT');
  // Green arc for the safe band, red below stall.
  ctx.strokeStyle = '#51e08a'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(x, y, r - 8, Math.PI * 0.72, Math.PI * 1.78); ctx.stroke();
  ctx.strokeStyle = '#ff5040';
  ctx.beginPath(); ctx.arc(x, y, r - 8, Math.PI * 0.72, Math.PI * 0.98); ctx.stroke();
  ticks(ctx, x, y, r, 10, -Math.PI * 0.78, Math.PI * 1.56, ['0', '', '40', '', '80', '', '120', '', '160', '', '200']);
  needle(ctx, x, y, r, -Math.PI * 0.78 + clamp(knots / 200, 0, 1) * Math.PI * 1.56);
}

function drawAltimeter(ctx, x, y, r, feet) {
  dialFace(ctx, x, y, r, 'ALTIMETER FT');
  ticks(ctx, x, y, r, 10, 0, Math.PI * 2, ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '']);
  needle(ctx, x, y, r, (feet % 1000) / 1000 * Math.PI * 2, '#ffffff');
  needle(ctx, x, y, r * 0.62, (feet % 10000) / 10000 * Math.PI * 2, '#ffd98a');
  ctx.fillStyle = '#0a1422';
  roundRect(ctx, x + 10, y - 9, 30, 17, 3); ctx.fill();
  ctx.strokeStyle = '#5d7896'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#eaf4ff';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.max(0, Math.round(feet))), x + 25, y + 4);
  ctx.textAlign = 'left';
}

function drawHorizon(ctx, x, y, r, bank, pitch) {
  dialFace(ctx, x, y, r, 'ATTITUDE');
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r - 6, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-bank);
  const pitchPx = clamp(pitch, -0.6, 0.6) * 52;
  ctx.fillStyle = '#3d7ac2';
  ctx.fillRect(-r, -r + pitchPx, r * 2, r - pitchPx);
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(-r, pitchPx, r * 2, r);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-r, pitchPx - 1.5, r * 2, 3);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
  for (const d of [-30, -15, 15, 30]) {
    const wLine = d % 30 === 0 ? 26 : 15;
    ctx.beginPath();
    ctx.moveTo(-wLine / 2, pitchPx + d * 0.85);
    ctx.lineTo(wLine / 2, pitchPx + d * 0.85);
    ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol.
  ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 30, y); ctx.lineTo(x - 11, y); ctx.lineTo(x - 11, y + 7);
  ctx.moveTo(x + 30, y); ctx.lineTo(x + 11, y); ctx.lineTo(x + 11, y + 7);
  ctx.stroke();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.arc(x, y, 3.6, 0, Math.PI * 2); ctx.fill();
  // Bank pointer.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-bank);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(-5, -r + 12); ctx.lineTo(5, -r + 12); ctx.lineTo(0, -r + 3);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawCompassDial(ctx, x, y, r, heading) {
  dialFace(ctx, x, y, r, 'HEADING');
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-heading);
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const cards = [['N', '#ff6b5e'], ['E', '#eaf4ff'], ['S', '#eaf4ff'], ['W', '#eaf4ff']];
  cards.forEach(([letter, color], i) => {
    const a = i * Math.PI / 2;
    ctx.fillStyle = color;
    ctx.fillText(letter, Math.sin(a) * (r - 20), -Math.cos(a) * (r - 20) + 5);
  });
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    ctx.strokeStyle = '#cfe8ff'; ctx.lineWidth = i % 3 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(Math.sin(a) * (r - 13), -Math.cos(a) * (r - 13));
    ctx.lineTo(Math.sin(a) * (r - 5), -Math.cos(a) * (r - 5));
    ctx.stroke();
  }
  ctx.restore();
  ctx.textAlign = 'left';
  // Lubber line and miniature aircraft.
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.moveTo(x - 6, y - r + 2); ctx.lineTo(x + 6, y - r + 2); ctx.lineTo(x, y - r + 13);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y - 15); ctx.lineTo(x, y + 15);
  ctx.moveTo(x - 17, y + 2); ctx.lineTo(x + 17, y + 2);
  ctx.moveTo(x - 8, y + 14); ctx.lineTo(x + 8, y + 14);
  ctx.stroke();
}

function drawVerticalSpeed(ctx, x, y, r, fpm) {
  dialFace(ctx, x, y, r, 'VERT SPEED');
  ticks(ctx, x, y, r, 8, -Math.PI * 0.82, Math.PI * 1.64, ['-2', '', '-1', '', '0', '', '1', '', '2']);
  needle(ctx, x, y, r, clamp(fpm / 2000, -1, 1) * Math.PI * 0.82, '#8fe3b0');
}

function gaugeBar(ctx, x, y, w, label, fraction, color, value) {
  ctx.fillStyle = '#9fd8ff';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.fillText(label, x, y - 3);
  ctx.fillStyle = 'rgba(120,160,200,0.22)';
  roundRect(ctx, x, y + 2, w, 11, 5); ctx.fill();
  ctx.fillStyle = color;
  if (fraction > 0.01) { roundRect(ctx, x, y + 2, Math.max(9, w * clamp(fraction, 0, 1)), 11, 5); ctx.fill(); }
  ctx.strokeStyle = 'rgba(140,200,255,0.35)'; ctx.lineWidth = 1;
  roundRect(ctx, x, y + 2, w, 11, 5); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(value, x + w, y - 3);
  ctx.textAlign = 'left';
}
