// Aurora Rescue — Fjord MedEvac. A twin-engine rescue seaplane flies three
// missions over a dusk fjord under the aurora: thread distress-signal rings,
// parachute medical crates into a buoyed zone, and land on a flare-lit water
// strip. Keyboard and mouse both fly the aircraft; throttle, stall, fuel and
// airframe damage all matter. Canvas 2D pseudo-3D, no libraries, no assets.

import { clamp, lerp, wrapAngle, formatClock } from './util.js';
import { channelX, terrainHeight, makeCamera, drawSky, drawTerrain } from './terrain.js';
import { drawAircraft, roundRect } from './aircraft.js';
import { drawHud } from './hud.js';
import { MISSIONS, buildObjectives, startPose, drawObjectives, drawObjectiveMarker } from './missions.js';
import { FlightAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const hintEl = document.getElementById('hint');
const audio = new FlightAudio();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const state = {
  screen: 'title',           // title | flying | paused | result
  mission: MISSIONS[0],
  objectives: [],
  activeIndex: 0,
  plane: null,
  crates: [],
  cratesAboard: 0,
  hits: 0,
  splashes: [],
  elapsed: 0,
  score: 0,
  time: 0,
  message: '',
  messageT: 0,
  stall: false,
  terrainWarning: false,
  result: null,
  shake: 0,
  hornT: 0,
  objectiveText: '',
  progressText: '',
  progressDone: 0,
  progressTotal: 1,
  selectedMission: 0,
};

const keys = new Set();
const mouse = { x: 0, y: 0, active: false, down: false, lastMove: -9 };
let buttons = [];

function freshPlane(missionId) {
  const pose = startPose(missionId);
  return {
    ...pose, bank: 0, pitch: 0.02, vy: 0,
    fuel: 100, damage: 0, onWater: false,
  };
}

function startMission(index) {
  state.selectedMission = index;
  state.mission = MISSIONS[index];
  state.objectives = buildObjectives(state.mission.id);
  state.activeIndex = 0;
  state.plane = freshPlane(state.mission.id);
  state.crates = [];
  state.cratesAboard = state.mission.id === 'drop' ? 5 : 0;
  state.hits = 0;
  state.splashes = [];
  state.elapsed = 0;
  state.score = 0;
  state.message = '';
  state.messageT = 0;
  state.result = null;
  state.screen = 'flying';
  say(state.mission.id === 'rings' ? 'Follow the green rings down the fjord'
    : state.mission.id === 'drop' ? 'Line up on the target — Space drops a crate'
    : 'Line up on the flares and settle her down');
  audio.ensureStarted();
}

function say(text) { state.message = text; state.messageT = 3.4; }

// ---------------------------------------------------------------- input ----
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (e.repeat) return;
  keys.add(k);
  audio.ensureStarted();
  if (k === 'm') say(audio.toggleMute() ? 'Sound off' : 'Sound on');
  if (state.screen === 'title') {
    if (k === '1' || k === '2' || k === '3') state.selectedMission = Number(k) - 1;
    if (k === 'arrowdown' || k === 's') state.selectedMission = (state.selectedMission + 1) % 3;
    if (k === 'arrowup' || k === 'w') state.selectedMission = (state.selectedMission + 2) % 3;
    if (k === 'enter' || k === ' ') startMission(state.selectedMission);
  } else if (state.screen === 'flying') {
    if (k === 'p' || k === 'escape') state.screen = 'paused';
    if (k === ' ') dropCrate();
    if (k === 'r') startMission(state.selectedMission);
  } else if (state.screen === 'paused') {
    if (k === 'p' || k === 'escape' || k === 'enter') state.screen = 'flying';
    if (k === 'q') toTitle();
  } else if (state.screen === 'result') {
    if (k === 'enter' || k === 'r') startMission(state.selectedMission);
    if (k === 'q' || k === 'escape') toTitle();
  }
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

canvas.addEventListener('pointermove', (e) => {
  mouse.x = e.clientX; mouse.y = e.clientY;
  mouse.active = true; mouse.lastMove = state.time;
});
canvas.addEventListener('pointerdown', (e) => {
  mouse.down = true; mouse.x = e.clientX; mouse.y = e.clientY;
  audio.ensureStarted();
  for (const b of buttons) {
    if (e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h) {
      b.action();
      return;
    }
  }
  if (state.screen === 'flying' && e.button === 2) dropCrate();
});
addEventListener('pointerup', () => { mouse.down = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => {
  if (state.screen !== 'flying') return;
  state.plane.throttle = clamp(state.plane.throttle - Math.sign(e.deltaY) * 0.06, 0, 1);
}, { passive: true });

function toTitle() {
  state.screen = 'title';
  state.mission = MISSIONS[state.selectedMission];
  state.objectives = buildObjectives('rings');
  state.activeIndex = 0;
  state.plane = freshPlane('rings');
  state.crates = []; state.splashes = [];
}

function dropCrate() {
  if (state.mission.id !== 'drop' || state.cratesAboard <= 0 || state.plane.onWater) return;
  const p = state.plane;
  state.cratesAboard--;
  state.crates.push({
    x: p.x, y: p.y - 4, z: p.z,
    vx: Math.sin(p.heading) * p.speed * 0.92,
    vz: -Math.cos(p.heading) * p.speed * 0.92,
    vy: p.vy - 1, age: 0, seed: Math.random() * 10,
  });
  audio.dropWhistle();
  say(`Crate away — ${state.cratesAboard} left aboard`);
}

// -------------------------------------------------------------- physics ----
function updateFlight(dt) {
  const p = state.plane;
  state.elapsed += dt;

  // Throttle: Shift / Ctrl, also E / Q-free alternatives R/F are restart-safe
  // alternatives via + and - keys and the mouse wheel.
  if (keys.has('shift')) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
  if (keys.has('control')) p.throttle = clamp(p.throttle - dt * 0.55, 0, 1);
  if (keys.has('=') || keys.has('+')) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
  if (keys.has('-') || keys.has('_')) p.throttle = clamp(p.throttle - dt * 0.55, 0, 1);
  const power = p.fuel > 0 ? p.throttle : 0;
  p.fuel = Math.max(0, p.fuel - dt * (0.22 + power * 0.8));

  // Stick: keyboard first, mouse position when it moved recently.
  let stickX = 0, stickY = 0;
  if (keys.has('arrowleft') || keys.has('a')) stickX -= 1;
  if (keys.has('arrowright') || keys.has('d')) stickX += 1;
  if (keys.has('arrowup') || keys.has('w')) stickY += 1;      // climb
  if (keys.has('arrowdown') || keys.has('s')) stickY -= 1;    // descend
  if (stickX === 0 && stickY === 0 && mouse.active && state.time - mouse.lastMove < 4) {
    stickX = clamp((mouse.x / canvas.width - 0.5) * 2.4, -1, 1);
    stickY = clamp((0.46 - mouse.y / canvas.height) * 2.6, -1, 1);
    if (Math.abs(stickX) < 0.08) stickX = 0;
    if (Math.abs(stickY) < 0.08) stickY = 0;
  }

  const targetBank = stickX * 0.82;
  p.bank = lerp(p.bank, targetBank, 1 - Math.exp(-dt * 3.2));
  const turnRate = Math.sin(p.bank) * clamp(p.speed / 46, 0.45, 1.35) * 0.52;
  if (!p.onWater) p.heading = wrapAngle(p.heading + turnRate * dt);
  else p.heading = wrapAngle(p.heading + stickX * dt * 0.22 * clamp(p.speed / 30, 0, 1));

  const targetPitch = stickY * 0.34;
  p.pitch = lerp(p.pitch, targetPitch, 1 - Math.exp(-dt * 2.6));

  // Airspeed seeks the throttle setting, bled by climbing and hard turns.
  const targetSpeed = 14 + power * 82 - Math.max(0, p.pitch) * 46
    + Math.min(0, p.pitch) * -34 - Math.abs(p.bank) * 9;
  p.speed = lerp(p.speed, Math.max(0, targetSpeed), 1 - Math.exp(-dt * 0.42));

  // Stall: too slow with the nose high. The nose drops and she mushes down.
  state.stall = !p.onWater && p.speed < 33 && p.pitch > 0.05 || (!p.onWater && p.speed < 26);
  if (state.stall) {
    p.pitch = lerp(p.pitch, -0.22, 1 - Math.exp(-dt * 2.2));
    state.shake = Math.min(1, state.shake + dt * 3);
    state.hornT -= dt;
    if (state.hornT <= 0) { audio.stallHorn(); state.hornT = 0.55; }
  } else {
    state.shake = Math.max(0, state.shake - dt * 2.4);
  }

  const lift = clamp((p.speed - 27) / 24, 0, 1);
  p.vy = Math.sin(p.pitch) * p.speed * 0.66 - (1 - lift) * 13;
  if (p.onWater) p.vy = 0;

  p.x += Math.sin(p.heading) * p.speed * dt;
  p.z += -Math.cos(p.heading) * p.speed * dt;
  p.y += p.vy * dt;
  p.y = Math.min(p.y, 430);

  handleSurfaceContact(dt);
  updateObjectives(dt);
  updateCrates(dt);
  updateSplashes(dt);

  const ground = Math.max(0, terrainHeight(p.x, p.z));
  state.terrainWarning = !p.onWater && p.y - ground < 34 && p.vy < -3.5 && ground > 2;
  if (state.messageT > 0) state.messageT -= dt;
  audio.update(p.throttle, p.speed, true);

  if (p.damage >= 100) finish(false, 'The airframe gave up. The fjord keeps another secret.');
  else if (p.fuel <= 0 && p.speed < 24 && p.y < 40) finish(false, 'Out of fuel and out of sky. A boat tows you home.');
}

function handleSurfaceContact(dt) {
  const p = state.plane;
  const groundH = terrainHeight(p.x, p.z);
  const surface = Math.max(0, groundH);
  if (p.onWater) {
    p.y = 3.2;
    // Water drag; lift off again with speed and a gentle pull.
    p.speed = Math.max(0, p.speed - dt * (p.throttle > 0.6 ? 1.2 : 7));
    if (p.speed > 40 && p.pitch > 0.1) {
      p.onWater = false;
      p.y = 6;
      say('Airborne again — mind the far shore');
    }
    return;
  }
  if (p.y > surface + 3.2) return;

  const onWaterSurface = groundH <= 0.5;
  const gentle = p.vy > -4.6 && p.speed < 66 && Math.abs(p.bank) < 0.4;
  if (onWaterSurface && state.mission.id === 'landing' && insideStrip(p)) {
    touchDown(gentle);
    return;
  }
  if (onWaterSurface && gentle) {
    p.onWater = true;
    p.y = 3.2;
    p.damage = Math.min(100, p.damage + Math.max(0, -p.vy - 2) * 2.2);
    splashAt(p.x, p.z, true);
    audio.splash(true);
    say(state.mission.id === 'landing'
      ? 'That was fjord, not the strip — throttle up and go around'
      : 'Splashed down safely — throttle up, pull gently to lift off');
    return;
  }
  // Hard arrival: bounce, bend something, lose speed.
  const severity = clamp((-p.vy - 3) * 7 + Math.max(0, p.speed - 62) * 0.9 + (onWaterSurface ? 4 : 26), 6, 60);
  p.damage = Math.min(100, p.damage + severity);
  p.y = surface + 9;
  p.vy = 5;
  p.pitch = Math.max(p.pitch, 0.12);
  p.speed *= 0.68;
  state.shake = 1;
  splashAt(p.x, p.z, true);
  audio.thud();
  say(onWaterSurface ? 'Heavy splash — the floats are complaining' : 'You clipped the mountainside!');
}

function insideStrip(p) {
  const strip = state.objectives[0];
  return p.z <= strip.zNear + 30 && p.z >= strip.zFar
    && Math.abs(p.x - channelX(p.z)) < strip.halfWidth;
}

function touchDown(gentle) {
  const p = state.plane;
  const knots = p.speed * 1.94;
  const sinkFpm = -p.vy * 196.85;
  if (!gentle || knots > 128) {
    p.damage = Math.min(100, p.damage + 34);
    p.y = 12; p.vy = 4.5; p.speed *= 0.7; state.shake = 1;
    splashAt(p.x, p.z, true);
    audio.thud();
    say('Too hot and heavy — she bounced. Go around and slow down');
    return;
  }
  p.onWater = true;
  p.y = 3.2;
  splashAt(p.x, p.z, true);
  audio.splash(true);
  const centreOffset = Math.abs(p.x - channelX(p.z));
  const quality = clamp(1 - Math.abs(knots - 92) / 70 - Math.max(0, sinkFpm - 250) / 1400 - centreOffset / 160, 0.15, 1);
  state.score += Math.round(1600 * quality);
  finish(true, quality > 0.8
    ? 'Greased it. The patient never felt a thing.'
    : quality > 0.5 ? 'A firm arrival, but home. The clinic lights are on.'
    : 'She is down and in one piece. Mostly.');
}

function updateObjectives(dt) {
  const p = state.plane;
  if (state.mission.id === 'rings') {
    const ring = state.objectives[state.activeIndex];
    state.progressDone = state.activeIndex;
    state.progressTotal = state.objectives.length;
    state.objectiveText = ring ? `Thread ring ${state.activeIndex + 1} of ${state.objectives.length}` : 'All rings threaded';
    state.progressText = `${state.activeIndex} / ${state.objectives.length} rings`;
    if (!ring) return;
    const d = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
    if (d < ring.radius + 7) {
      ring.done = true;
      state.activeIndex++;
      const bonus = Math.round(clamp(420 - d * 7, 120, 420));
      state.score += 700 + bonus;
      audio.ringChime();
      say(state.activeIndex >= state.objectives.length
        ? 'Signal pinpointed — the boat is found!'
        : `Ring ${state.activeIndex} threaded — next one ahead`);
      if (state.activeIndex >= state.objectives.length) {
        finish(true, 'Every ring threaded. The rescue boat is already turning toward her.');
      }
    }
  } else if (state.mission.id === 'drop') {
    state.progressDone = state.hits;
    state.progressTotal = 3;
    state.objectiveText = 'Drop medical crates into the buoyed zone';
    state.progressText = `${state.hits} / 3 on target · ${state.cratesAboard} aboard`;
    if (state.hits >= 3) finish(true, 'Three crates on the raft. The clinic can work through the night.');
    else if (state.cratesAboard === 0 && state.crates.length === 0 && state.screen === 'flying') {
      finish(false, 'Out of crates with the clinic still waiting. Restock and fly again.');
    }
  } else {
    const strip = state.objectives[0];
    const dist = Math.max(0, p.z - strip.zNear);
    state.progressDone = p.onWater ? 1 : 0;
    state.progressTotal = 1;
    state.objectiveText = 'Land on the flare-lit water strip';
    state.progressText = dist > 0 ? `${Math.round(dist)} m to the threshold` : 'Over the strip — flare gently';
  }
}

function updateCrates(dt) {
  const zone = state.objectives[0];
  state.crates = state.crates.filter((crate) => {
    crate.age += dt;
    // Parachute opens after a beat: fall slows, drift bleeds off.
    const terminal = crate.age > 0.55 ? -12.5 : -34;
    crate.vy = Math.max(terminal, crate.vy - 22 * dt);
    const drag = crate.age > 0.55 ? 0.55 : 0.08;
    crate.vx = lerp(crate.vx, 0, 1 - Math.exp(-dt * drag));
    crate.vz = lerp(crate.vz, 0, 1 - Math.exp(-dt * drag));
    crate.x += crate.vx * dt;
    crate.y += crate.vy * dt;
    crate.z += crate.vz * dt;
    if (crate.y > 1) return true;
    const dist = Math.hypot(crate.x - zone.x, crate.z - zone.z);
    splashAt(crate.x, crate.z, false);
    audio.splash(false);
    if (dist <= zone.radius) {
      state.hits++;
      const points = Math.round(500 + 700 * (1 - dist / zone.radius));
      state.score += points;
      audio.ringChime();
      say(dist < zone.radius * 0.34 ? `Bullseye! Crate ${state.hits} of 3 on the raft`
        : `Crate ${state.hits} of 3 inside the buoys`);
    } else {
      say(`Splash — ${Math.round(dist - zone.radius)} m outside the buoys`);
    }
    return false;
  });
}

function splashAt(x, z, big) {
  state.splashes.push({ x, z, age: 0, life: big ? 1.6 : 1.1 });
}
function updateSplashes(dt) {
  for (const s of state.splashes) s.age += dt;
  state.splashes = state.splashes.filter((s) => s.age < s.life);
}

function finish(won, text) {
  if (state.screen !== 'flying') return;
  const p = state.plane;
  const timeBonus = won ? Math.max(0, Math.round(900 - state.elapsed * 3.2)) : 0;
  const fuelBonus = won ? Math.round(p.fuel * 4) : 0;
  const hullBonus = won ? Math.round((100 - p.damage) * 4) : 0;
  state.score += timeBonus + fuelBonus + hullBonus;
  const grade = !won ? '—' : state.score > 5200 ? 'S' : state.score > 4200 ? 'A' : state.score > 3000 ? 'B' : 'C';
  state.result = { won, text, grade, timeBonus, fuelBonus, hullBonus };
  state.screen = 'result';
  if (won) audio.success(); else audio.fail();
}

// -------------------------------------------------------------- drawing ----
function draw() {
  const w = canvas.width, h = canvas.height;
  buttons = [];
  if (hintEl) hintEl.style.display = state.screen === 'flying' ? '' : 'none';
  const p = state.plane;
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 9 : 0;
  const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 7 : 0;

  ctx.save();
  ctx.translate(shakeX, shakeY);
  drawSky(ctx, w, h, state.time, p.heading);
  const cam = makeCamera(p, w, h);
  drawTerrain(ctx, w, h, p, cam, state.time);
  let activeTarget = state.mission.id === 'rings'
    ? state.objectives[state.activeIndex]
    : state.objectives[0];
  if (state.mission.id === 'landing' && activeTarget) {
    // Point at the threshold the pilot is actually aiming for, not strip centre.
    activeTarget = { x: channelX(activeTarget.zNear), y: 2, z: activeTarget.zNear };
  }
  drawObjectives(ctx, cam, state.objectives, state.crates, state.splashes, state.time, state.activeIndex);

  // Shadow anchor on the water below.
  const shadowPoint = cam.project(p.x, 0.4, p.z);
  drawAircraft(ctx, w, h, p, state.time, {
    shadowY: shadowPoint && terrainHeight(p.x, p.z) <= 0.5 ? shadowPoint.y : null,
  });
  ctx.restore();

  if (state.screen === 'flying' || state.screen === 'paused') {
    if (activeTarget && state.screen === 'flying') {
      const label = state.mission.id === 'rings' ? 'RING'
        : state.mission.id === 'drop' ? 'DROP ZONE' : 'STRIP';
      drawObjectiveMarker(ctx, w, h, cam, activeTarget, label);
    }
    drawHud(ctx, w, h, { ...state, crates: state.mission.id === 'drop' ? state.cratesAboard : undefined });
  }
  if (state.screen === 'title') drawTitle(w, h);
  if (state.screen === 'paused') drawPaused(w, h);
  if (state.screen === 'result') drawResult(w, h);
}

function drawTitle(w, h) {
  // Soft vignette so the title reads over the fjord.
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, 'rgba(4,10,22,0.78)');
  grad.addColorStop(0.55, 'rgba(4,10,22,0.42)');
  grad.addColorStop(1, 'rgba(4,10,22,0.10)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('F J O R D   M E D E V A C   ·   D U S K   P A T R O L', 54, 84);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 74px Georgia, serif';
  ctx.fillText('Aurora Rescue', 50, 158);
  ctx.fillStyle = '#cfe8ff';
  ctx.font = 'italic 21px Georgia, serif';
  ctx.fillText('One seaplane, three calls for help, and the light is going.', 54, 192);

  // Mission cards.
  const cardW = Math.min(520, w - 108), cardH = 112;
  MISSIONS.forEach((mission, i) => {
    const x = 54, y = 222 + i * (cardH + 13);
    const selected = i === state.selectedMission;
    ctx.fillStyle = selected ? 'rgba(14,44,66,0.92)' : 'rgba(8,20,38,0.82)';
    roundRect(ctx, x, y, cardW, cardH, 14); ctx.fill();
    ctx.strokeStyle = selected ? '#4dff9d' : 'rgba(140,200,255,0.4)';
    ctx.lineWidth = selected ? 2.6 : 1.4; ctx.stroke();
    ctx.fillStyle = selected ? '#4dff9d' : '#9fd8ff';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(`${i + 1} · ${mission.title.toUpperCase()}`, x + 22, y + 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = '16px Georgia, serif';
    wrapCard(mission.brief, x + 22, y + 54, cardW - 44, 21);
    ctx.fillStyle = '#ffd98a';
    ctx.font = '600 12.5px system-ui, sans-serif';
    ctx.fillText(mission.detail, x + 22, y + cardH - 14);
    buttons.push({ x, y, w: cardW, h: cardH, action: () => startMission(i) });
  });

  ctx.fillStyle = '#eaf4ff';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('Click a mission, or press 1–3 and Enter', 54, 222 + 3 * (cardH + 13) + 16);
  ctx.fillStyle = 'rgba(207,232,255,0.85)';
  ctx.font = '13.5px system-ui, sans-serif';
  ctx.fillText('Arrows / WASD or mouse to fly · Shift / Ctrl throttle · Space drop · P pause · M mute', 54, 222 + 3 * (cardH + 13) + 42);
}

function wrapCard(text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', row = 0;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + row * lineHeight);
      row++; line = word;
      if (row > 1) return;
    } else line = test;
  }
  if (line && row <= 1) ctx.fillText(line, x, y + row * lineHeight);
}

function overlayCard(w, h, cardW, cardH) {
  ctx.fillStyle = 'rgba(3,8,18,0.55)';
  ctx.fillRect(0, 0, w, h);
  const x = (w - cardW) / 2, y = (h - cardH) / 2;
  ctx.fillStyle = 'rgba(9,22,40,0.96)';
  roundRect(ctx, x, y, cardW, cardH, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,255,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
  return { x, y };
}

function drawButton(x, y, w, label, action, primary = false) {
  ctx.fillStyle = primary ? '#1d7a4a' : 'rgba(30,52,80,0.95)';
  roundRect(ctx, x, y, w, 46, 11); ctx.fill();
  ctx.strokeStyle = primary ? '#4dff9d' : 'rgba(140,200,255,0.55)';
  ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + 29);
  ctx.textAlign = 'left';
  buttons.push({ x, y, w, h: 46, action });
}

function drawPaused(w, h) {
  const { x, y } = overlayCard(w, h, 460, 330);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 38px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Holding pattern', w / 2, y + 66);
  ctx.fillStyle = '#cfe8ff';
  ctx.font = '16px Georgia, serif';
  ctx.fillText(state.mission.title, w / 2, y + 98);
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Arrows / WASD or mouse — fly', w / 2, y + 140);
  ctx.fillText('Shift / Ctrl or wheel — throttle', w / 2, y + 166);
  ctx.fillText('Space — drop crate · M — mute · R — restart', w / 2, y + 192);
  ctx.textAlign = 'left';
  drawButton(x + 40, y + 226, 180, 'Resume (P)', () => { state.screen = 'flying'; }, true);
  drawButton(x + 240, y + 226, 180, 'Abandon (Q)', toTitle);
}

function drawResult(w, h) {
  const r = state.result;
  const p = state.plane;
  const { x, y } = overlayCard(w, h, 560, 430);
  ctx.textAlign = 'center';
  ctx.fillStyle = r.won ? '#4dff9d' : '#ff8a70';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText(r.won ? 'MISSION COMPLETE' : 'MISSION FAILED', w / 2, y + 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 40px Georgia, serif';
  ctx.fillText(state.mission.title.split('· ')[1] || state.mission.title, w / 2, y + 98);
  ctx.fillStyle = '#cfe8ff';
  ctx.font = 'italic 17px Georgia, serif';
  wrapCard(r.text, w / 2 - 230, y + 132, 460, 23);
  ctx.textAlign = 'left';

  const rows = [
    ['Flight time', formatClock(state.elapsed)],
    ['Fuel remaining', `${Math.round(p.fuel)}%  (+${r.fuelBonus})`],
    ['Airframe', `${Math.round(100 - p.damage)}%  (+${r.hullBonus})`],
    ['Time bonus', `+${r.timeBonus}`],
    ['Score', String(state.score)],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 196 + i * 30;
    ctx.fillStyle = '#9fd8ff';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText(label, x + 70, ry);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(value, x + 490, ry);
    ctx.textAlign = 'left';
    if (i < rows.length - 1) {
      ctx.strokeStyle = 'rgba(140,200,255,0.18)';
      ctx.beginPath(); ctx.moveTo(x + 70, ry + 10); ctx.lineTo(x + 490, ry + 10); ctx.stroke();
    }
  });
  // Grade medallion.
  ctx.fillStyle = r.won ? '#1d7a4a' : 'rgba(90,40,34,0.95)';
  ctx.beginPath(); ctx.arc(x + 492, y + 84, 34, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = r.won ? '#4dff9d' : '#ff8a70'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(r.grade, x + 492, y + 97);
  ctx.textAlign = 'left';

  drawButton(x + 60, y + 356, 200, 'Fly again (Enter)', () => startMission(state.selectedMission), true);
  drawButton(x + 300, y + 356, 200, 'Mission board (Q)', toTitle);
}

// ------------------------------------------------------------ shot mode ----
// ?shot=1..4 freezes a composed scene for screenshots: cover ring run, crate
// drop, final approach, and the title board. Still the real renderer.
function setupShot(n) {
  state.time = 14.6;
  if (n === '4') { toTitle(); return; }
  const index = n === '1' ? 0 : n === '2' ? 1 : 2;
  state.selectedMission = index;
  state.mission = MISSIONS[index];
  state.objectives = buildObjectives(state.mission.id);
  state.activeIndex = 0;
  state.screen = 'flying';
  state.score = n === '1' ? 2140 : n === '2' ? 1320 : 0;
  state.elapsed = n === '1' ? 96 : n === '2' ? 74 : 58;
  if (n === '1') {
    state.activeIndex = 2;
    state.objectives[0].done = true;
    state.objectives[1].done = true;
    const ring = state.objectives[2];
    state.plane = { ...freshPlane('rings'), x: ring.x - 26, y: ring.y - 6, z: ring.z + 265, heading: 0.06, speed: 57, throttle: 0.62, bank: -0.24, pitch: 0.05, fuel: 78 };
    say('Ring 3 ahead — ease her through');
  } else if (n === '2') {
    const zone = state.objectives[0];
    state.cratesAboard = 3;
    state.hits = 1;
    state.plane = { ...freshPlane('drop'), x: zone.x + 34, y: 152, z: zone.z + 440, heading: -0.04, speed: 49, throttle: 0.48, bank: 0.14, pitch: 0.02, fuel: 84 };
    state.crates = [{ x: zone.x - 104, y: 108, z: zone.z + 215, vx: 0, vz: -6, vy: -12, age: 2.4, seed: 3 }];
    say('Crate away — watching the drift');
  } else {
    const strip = state.objectives[0];
    state.plane = { ...freshPlane('landing'), x: channelX(strip.zNear + 430) - 8, y: 58, z: strip.zNear + 430, heading: 0.02, speed: 44, throttle: 0.34, bank: -0.07, pitch: 0.09, vy: -2.1, fuel: 66 };
    say('Final approach — flares in sight');
  }
  updateObjectives(0);
  state.messageT = 9;
}

// ----------------------------------------------------------------- loop ----
function resize() {
  canvas.width = innerWidth;
  canvas.height = innerHeight;
}
addEventListener('resize', resize);
resize();

if (shot) setupShot(shot); else toTitle();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!shot) {
    state.time += dt;
    if (state.screen === 'flying') updateFlight(dt);
    else if (state.screen === 'title') {
      // Gentle demo drift behind the mission board.
      const p = state.plane;
      p.z -= dt * 16;
      p.x = channelX(p.z);
      p.y = 122 + Math.sin(state.time * 0.4) * 7;
      p.bank = Math.sin(state.time * 0.35) * 0.16;
      p.pitch = Math.sin(state.time * 0.5) * 0.03;
      p.speed = 56; p.throttle = 0.58;
      if (p.z < -2600) { p.z = 320; }
      audio.update(0, 0, false);
    } else {
      audio.update(state.plane.throttle, state.plane.speed, state.screen === 'result');
    }
  }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
