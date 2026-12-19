// Kestrel Relief Run — game state, sortie flow, objectives and scoring.
// Fly rings in order, drop supplies on the cross, land on Harbour Strip.

import { SORTIES, WORLD } from "./config.js";
import { buildProps, buildClouds, groundAt } from "./world.js";
import { newPlane, stepFlight } from "./flight.js";
import { Renderer } from "./render.js";
import { drawHud, drawTitle, drawHelp, drawPause, drawDebrief } from "./hud.js";
import { Input } from "./input.js";
import { SoundBank } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("status");
const sound = new SoundBank();
const renderer = new Renderer(ctx, buildProps(), buildClouds());

const state = {
  screen: "title",           // title | flying | paused | help | debrief
  returnScreen: "title",
  sorties: SORTIES,
  selectedSortie: 0,
  sortie: SORTIES[0],
  plane: newPlane(SORTIES[0].start, SORTIES[0].fuel),
  camera: "chase",
  time: 0,
  elapsed: 0,
  score: 0,
  ringIndex: 0,
  ringsHit: 0,
  ringPoints: 0,
  dropDone: false,
  dropPoints: 0,
  dropResult: "",
  crate: null,
  fuelPoints: 0,
  timePoints: 0,
  debrief: null,
  objective: null,
  objectiveText: "",
  message: "",
  messageUntil: 0,
  bestScore: Number(localStorage.getItem("kestrel-best") || 0),
  titleButtons: null,
  stallBeepAt: 0,
};

function say(message, seconds = 2.6) {
  state.message = message;
  state.messageUntil = state.time + seconds;
  statusEl.textContent = message;
}

function startSortie(index) {
  state.selectedSortie = index;
  state.sortie = SORTIES[index];
  state.plane = newPlane(state.sortie.start, state.sortie.fuel);
  state.elapsed = 0;
  state.score = 0;
  state.ringIndex = 0;
  state.ringsHit = 0;
  state.ringPoints = 0;
  state.dropDone = !state.sortie.drop;
  state.dropPoints = 0;
  state.dropResult = state.sortie.drop ? "not dropped" : "no crate aboard";
  state.crate = null;
  state.fuelPoints = 0;
  state.timePoints = 0;
  state.debrief = null;
  state.screen = "flying";
  updateObjective();
  say(state.sortie.brief, 4.2);
}

function updateObjective() {
  const s = state.sortie;
  if (state.ringIndex < s.rings.length) {
    const ring = s.rings[state.ringIndex];
    state.objective = { x: ring.x, z: ring.z, label: `RING ${state.ringIndex + 1}` };
    state.objectiveText = `Thread ring ${state.ringIndex + 1} of ${s.rings.length} — follow the orange arrow`;
  } else if (s.drop && !state.dropDone && !state.crate) {
    state.objective = { x: s.drop.x, z: s.drop.z, label: "DROP ZONE" };
    state.objectiveText = "Over the red cross, press SPACE to drop the medicine crate";
  } else {
    state.objective = { x: WORLD.runway.x, z: WORLD.runway.z, label: "HARBOUR STRIP" };
    state.objectiveText = "Land on Harbour Strip — gear down [G], slow and centred";
  }
}

function finishSortie(result) {
  state.debrief = result;
  state.fuelPoints = Math.round(state.plane.fuel * 3);
  state.timePoints = Math.max(0, Math.round((state.sortie.parSeconds - state.elapsed) * 4));
  state.score += result.points + state.fuelPoints + state.timePoints;
  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    localStorage.setItem("kestrel-best", String(state.bestScore));
  }
  state.screen = "debrief";
  if (result.kind === "landed") sound.fanfare(); else sound.sad();
  sound.setFlight(0, 0, false);
}

function dropCrate() {
  const s = state.sortie, p = state.plane;
  if (state.screen !== "flying" || !s.drop || state.dropDone || state.crate) return;
  state.crate = {
    x: p.x, y: p.y - 18, z: p.z,
    vx: Math.sin(p.heading) * p.speed * 1.1,
    vz: Math.cos(p.heading) * p.speed * 1.1,
    vy: 0, landed: false,
  };
  sound.drop();
  say("Crate away — watch the parachute!", 2.2);
  updateObjective();
}

function stepCrate(dt) {
  const c = state.crate;
  if (!c || c.landed) return;
  c.vy = Math.max(-52, c.vy - 130 * dt);
  c.vx *= (1 - dt * 0.9);
  c.vz *= (1 - dt * 0.9);
  c.x += (c.vx + state.sortie.wind * 1.4) * dt;
  c.z += c.vz * dt;
  c.y += c.vy * dt;
  const ground = groundAt(c.x, c.z);
  if (c.y <= ground + 8) {
    c.y = ground + 8;
    c.landed = true;
    const drop = state.sortie.drop;
    const dist = Math.hypot(c.x - drop.x, c.z - drop.z);
    state.dropDone = true;
    if (dist < drop.r * 0.35) {
      state.dropPoints = 500; state.dropResult = "bullseye on the cross";
    } else if (dist < drop.r) {
      state.dropPoints = 350; state.dropResult = "inside the drop zone";
    } else if (dist < drop.r * 1.8) {
      state.dropPoints = 150; state.dropResult = "close — a short walk for the crew";
    } else {
      state.dropPoints = 40; state.dropResult = "wide of the mark";
    }
    state.score += state.dropPoints;
    say(`Drop scored +${state.dropPoints} — ${state.dropResult}. Now land.`, 3.4);
    sound.ring();
    updateObjective();
  }
}

function checkRings() {
  const s = state.sortie, p = state.plane;
  if (state.ringIndex >= s.rings.length) return;
  const ring = s.rings[state.ringIndex];
  const dist = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
  if (dist < ring.r * 0.92) {
    state.ringIndex++;
    state.ringsHit++;
    const centreBonus = Math.round(120 * (1 - dist / ring.r));
    const pts = 250 + centreBonus;
    state.ringPoints += pts;
    state.score += pts;
    sound.ring();
    say(state.ringIndex >= s.rings.length
      ? `Last ring +${pts}! ${s.drop && !state.dropDone ? "Now the drop." : "Bring her home."}`
      : `Ring ${state.ringIndex} threaded +${pts}`, 2.4);
    updateObjective();
  }
}

function handleAction(action, arg) {
  sound.ensure();
  if (action === "mute") { say(sound.toggleMute() ? "Sound off" : "Sound on", 1.4); return; }
  if (action === "help") {
    if (state.screen === "help") state.screen = state.returnScreen;
    else { state.returnScreen = state.screen; state.screen = "help"; }
    return;
  }
  if (action === "pause") {
    if (state.screen === "flying") state.screen = "paused";
    else if (state.screen === "paused") state.screen = "flying";
    return;
  }
  if (action === "camera" && (state.screen === "flying" || state.screen === "title")) {
    state.camera = state.camera === "chase" ? "cockpit" : "chase";
    say(state.camera === "cockpit" ? "Cockpit view — gauges lit" : "Chase view", 1.6);
    return;
  }
  if (action === "gear" && state.screen === "flying") {
    state.plane.gear = !state.plane.gear;
    sound.click();
    say(state.plane.gear ? "Gear down and locked" : "Gear up — cleaner, faster", 1.6);
    return;
  }
  if (action === "drop") { dropCrate(); return; }
  if (action === "wheel" && state.screen === "flying") {
    state.plane.throttle = Math.max(0, Math.min(1, state.plane.throttle + arg));
    return;
  }
  if (action.startsWith("sortie")) {
    const idx = Number(action.slice(6)) - 1;
    if (state.screen === "title" || state.screen === "debrief") {
      state.selectedSortie = idx;
      state.sortie = SORTIES[idx];
      sound.click();
    }
    return;
  }
  if (action === "confirm") {
    if (state.screen === "title") startSortie(state.selectedSortie);
    else if (state.screen === "help") state.screen = state.returnScreen;
    else if (state.screen === "paused") state.screen = "title";
    else if (state.screen === "debrief") {
      const next = (state.selectedSortie + 1) % SORTIES.length;
      startSortie(next);
    }
    return;
  }
  if (action === "pointer") {
    if (state.screen === "title" && state.titleButtons) {
      const rect = canvas.getBoundingClientRect();
      const mx = arg.clientX - rect.left, my = arg.clientY - rect.top;
      const { cards, fly } = state.titleButtons;
      for (let i = 0; i < 4; i++) {
        const x = cards.x0 + i * (cards.cardW + cards.gap);
        if (mx >= x && mx <= x + cards.cardW && my >= cards.y0 && my <= cards.y0 + cards.cardH) {
          state.selectedSortie = i;
          state.sortie = SORTIES[i];
          sound.click();
          return;
        }
      }
      if (mx >= fly.x && mx <= fly.x + fly.w && my >= fly.y && my <= fly.y + fly.h) {
        startSortie(state.selectedSortie);
      }
    } else if (state.screen === "debrief") {
      startSortie((state.selectedSortie + 1) % SORTIES.length);
    }
  }
}

const input = new Input(canvas, handleAction);

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener("resize", resize);
resize();

// Screenshot staging: deterministic scenes for the entry dossier.
// ?shot=cover | approach | cockpit | title
function stageShot(name) {
  if (name === "title") {
    startSortie(0);
    state.screen = "title";
    state.plane = newPlane({ x: -650, y: 560, z: -2900, heading: 0.22, speed: 114 }, 100);
    state.plane.roll = -0.18;
    state.plane.pitch = -0.12;
    state.time = 12.4;
    return true;
  }
  if (name === "cover") {
    startSortie(0);
    state.plane = newPlane({ x: -760, y: 575, z: -2560, heading: 0.18, speed: 116 }, 96);
    state.plane.roll = -0.3;
    state.plane.pitch = 0.05;
    state.plane.throttle = 0.72;
    state.score = 370;
    state.ringIndex = 1; state.ringsHit = 1; state.ringPoints = 370;
    state.elapsed = 38;
    state.time = 20.2;
    say("Ring 1 threaded +370", 99);
    updateObjective();
    return true;
  }
  if (name === "approach") {
    startSortie(1);
    state.ringIndex = 4; state.ringsHit = 4; state.ringPoints = 1420;
    state.dropDone = true; state.dropPoints = 500; state.dropResult = "bullseye on the cross";
    state.score = 2380; state.elapsed = 118;
    state.plane = newPlane({ x: 60, y: 305, z: -3920, heading: 0.3, speed: 82 }, 61);
    state.plane.gear = true;
    state.plane.pitch = -0.05;
    state.plane.roll = 0.3;
    state.plane.throttle = 0.34;
    state.time = 33.7;
    say("Gear down — Harbour Strip ahead, wind 5 kt", 99);
    updateObjective();
    return true;
  }
  if (name === "cockpit") {
    startSortie(2);
    state.camera = "cockpit";
    state.ringIndex = 1; state.ringsHit = 1; state.ringPoints = 360;
    state.score = 360; state.elapsed = 54;
    state.plane = newPlane({ x: 1520, y: 980, z: -1980, heading: 0.58, speed: 124 }, 74);
    state.plane.roll = 0.38;
    state.plane.pitch = 0.1;
    state.plane.throttle = 0.86;
    state.time = 47.9;
    say("Dusk over the ranges — gusts off the ridge", 99);
    updateObjective();
    return true;
  }
  return false;
}

const params = new URLSearchParams(location.search);
const shot = params.get("shot");
const staged = shot ? stageShot(shot) : false;
if (!staged) {
  // Title backdrop: already airborne over the coast behind the menu.
  state.plane = newPlane({ x: -650, y: 560, z: -2900, heading: 0.22, speed: 114 }, 100);
  state.plane.roll = -0.2;
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const w = canvas.width, h = canvas.height;
  if (!staged) state.time += dt;

  if (state.screen === "flying" && !staged) {
    state.elapsed += dt;
    const controls = input.read();
    state.plane.brake = controls.brake;
    const { event } = stepFlight(state.plane, controls, state.sortie, state.time, dt);
    checkRings();
    stepCrate(dt);
    if (state.plane.stalled && state.time > state.stallBeepAt) {
      sound.stall();
      state.stallBeepAt = state.time + 0.85;
    }
    sound.setFlight(state.plane.throttle, state.plane.speed, true);
    if (event) {
      sound.thump(event.kind === "crash");
      finishSortie(event);
    }
  } else if (state.screen === "title" && !staged) {
    // Gentle autopilot drift behind the title.
    state.plane.heading += Math.sin(state.time * 0.14) * dt * 0.05;
    state.plane.roll = Math.sin(state.time * 0.14) * -0.24;
    state.plane.x += Math.sin(state.plane.heading) * 92 * dt;
    state.plane.z += Math.cos(state.plane.heading) * 92 * dt;
    if (state.plane.z > 2600) { state.plane.z = -3400; state.plane.x = -800; }
    sound.setFlight(0, 0, false);
  }

  renderer.drawScene(state, w, h);
  if (state.screen === "flying" || state.screen === "paused" || state.screen === "debrief") {
    drawHud(ctx, state, w, h);
  }
  if (state.screen === "title") drawTitle(ctx, state, w, h);
  if (state.screen === "help") drawHelp(ctx, w, h);
  if (state.screen === "paused") drawPause(ctx, w, h);
  if (state.screen === "debrief") drawDebrief(ctx, state, w, h);
}
requestAnimationFrame(frame);
