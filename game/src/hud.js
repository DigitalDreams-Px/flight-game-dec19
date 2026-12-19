// HUD and screens: speed/altitude tapes, compass ribbon, artificial
// horizon, six-pack gauges for the cockpit, minimap, objective arrow,
// title / help / pause / debrief panels. All text is drawn, never loaded.

import { WORLD } from "./config.js";
import { headingDegrees, compassLabel } from "./flight.js";
import { riverCenterX, terrainHeight } from "./world.js";

const INK = "#f4f9ff";
const AMBER = "#ffc84d";
const ORANGE = "#ff7a1a";
const PANEL = "rgba(8,26,42,0.72)";

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = "rgba(140,200,240,0.45)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = INK, align = "center", weight = 700) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function drawHud(ctx, state, w, h) {
  const p = state.plane;
  const u = h / 720;
  const deg = headingDegrees(p.heading);
  const agl = Math.max(0, p.y - Math.max(0, terrainHeight(p.x, p.z)));

  // Top mission bar.
  panel(ctx, w / 2 - 330 * u, 14 * u, 660 * u, 58 * u);
  text(ctx, state.sortie.name.toUpperCase(), w / 2, 40 * u, 21 * u, AMBER);
  text(ctx, state.objectiveText, w / 2, 63 * u, 16.5 * u, INK, "center", 600);
  // Score / time / fuel chips.
  panel(ctx, 16 * u, 14 * u, 196 * u, 58 * u);
  text(ctx, `SCORE ${state.score}`, 114 * u, 40 * u, 21 * u);
  text(ctx, `TIME ${formatTime(state.elapsed)} · PAR ${formatTime(state.sortie.parSeconds)}`, 114 * u, 63 * u, 14 * u, "#bcd8ee", "center", 600);
  panel(ctx, w - 212 * u, 14 * u, 196 * u, 58 * u);
  const fuelCol = p.fuel < 18 ? "#ff5a4d" : p.fuel < 38 ? AMBER : "#5ee08a";
  text(ctx, `FUEL ${Math.round(p.fuel)}%`, w - 114 * u, 40 * u, 21 * u, fuelCol);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(w - 188 * u, 50 * u, 148 * u, 8 * u);
  ctx.fillStyle = fuelCol;
  ctx.fillRect(w - 188 * u, 50 * u, 148 * u * Math.max(0, p.fuel) / 100, 8 * u);

  drawCompass(ctx, deg, w, u);
  drawTape(ctx, 26 * u, h * 0.3, 92 * u, h * 0.34, p.speed, "KT", 20, u, p.speed < 46 ? "#ff5a4d" : INK);
  drawTape(ctx, w - 118 * u, h * 0.3, 92 * u, h * 0.34, p.y, "FT", 200, u, INK);
  text(ctx, `AGL ${Math.round(agl)}`, w - 72 * u, h * 0.3 + h * 0.34 + 24 * u, 15 * u, "#bcd8ee");
  text(ctx, `HDG ${String(Math.round(deg)).padStart(3, "0")}° ${compassLabel(deg)}`, 72 * u, h * 0.3 + h * 0.34 + 24 * u, 15 * u, "#bcd8ee");

  if (state.camera !== "cockpit") {
    drawHorizon(ctx, 152 * u, h * 0.83, 58 * u, p, u);
    drawThrottle(ctx, w - 158 * u, h * 0.72, p, u);
    drawMinimap(ctx, state, w, h, u);
  }
  drawObjectiveArrow(ctx, state, w, h, u);

  // Gear / camera / wind status line.
  const status = [
    p.gear ? "GEAR DOWN" : "GEAR UP",
    state.camera === "cockpit" ? "COCKPIT [C]" : "CHASE [C]",
    `WIND ${state.sortie.wind} KT`,
    p.brake ? "BRAKE" : "",
  ].filter(Boolean).join("   ·   ");
  const statusY = state.camera === "cockpit" ? h * 0.725 : h - 44 * u;
  panel(ctx, w / 2 - 270 * u, statusY, 540 * u, 32 * u, 9);
  text(ctx, status, w / 2, statusY + 22 * u, 15.5 * u, p.gear ? "#5ee08a" : "#bcd8ee");

  if (p.stalled) {
    const flash = Math.sin(state.time * 10) > 0;
    if (flash) text(ctx, "⚠ STALL — NOSE DOWN, ADD POWER", w / 2, h * 0.24, 30 * u, "#ff5a4d");
  } else if (agl < 150 && p.vy < -18) {
    text(ctx, "⚠ SINK RATE", w / 2, h * 0.24, 26 * u, AMBER);
  } else if (p.fuel < 14 && p.fuel > 0) {
    text(ctx, "⚠ LOW FUEL — LAND SOON", w / 2, h * 0.24, 26 * u, AMBER);
  } else if (p.fuel <= 0) {
    text(ctx, "ENGINE OUT — GLIDE TO THE STRIP", w / 2, h * 0.24, 26 * u, "#ff5a4d");
  }

  if (state.message && state.time < state.messageUntil) {
    panel(ctx, w / 2 - 320 * u, h * 0.155, 640 * u, 52 * u);
    text(ctx, state.message, w / 2, h * 0.155 + 35 * u, 23 * u, AMBER);
  }

  if (state.camera === "cockpit") drawGauges(ctx, state, w, h, u);
}

function formatTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function drawCompass(ctx, deg, w, u) {
  const cw = 430 * u, cx = w / 2, cy = 92 * u;
  panel(ctx, cx - cw / 2, cy - 17 * u, cw, 34 * u, 8);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(cx - cw / 2, cy - 17 * u, cw, 34 * u, 8); ctx.clip();
  for (let d = -60; d <= 60; d += 5) {
    const hd = ((Math.round(deg / 5) * 5 + d) % 360 + 360) % 360;
    const x = cx + (d - (deg % 5)) * 3.4 * u;
    if (hd % 45 === 0) {
      text(ctx, compassLabel(hd), x, cy + 7 * u, 17 * u, hd === 0 ? ORANGE : INK);
    } else if (hd % 15 === 0) {
      ctx.fillStyle = "#bcd8ee";
      ctx.fillRect(x - 1, cy - 9 * u, 2, 12 * u);
    }
  }
  ctx.restore();
  ctx.fillStyle = ORANGE;
  ctx.beginPath();
  ctx.moveTo(cx - 8 * u, cy - 20 * u); ctx.lineTo(cx + 8 * u, cy - 20 * u); ctx.lineTo(cx, cy - 8 * u);
  ctx.closePath(); ctx.fill();
}

function drawTape(ctx, x, y, w, h, value, unit, step, u, color) {
  panel(ctx, x, y, w, h, 10);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.clip();
  const midY = y + h / 2;
  const base = Math.round(value / step) * step;
  for (let v = base - step * 4; v <= base + step * 4; v += step) {
    if (v < 0) continue;
    const ty = midY + (value - v) / step * 34 * u;
    if (ty < y + 12 || ty > y + h - 8) continue;
    ctx.fillStyle = "rgba(188,216,238,0.8)";
    ctx.fillRect(x + w - 22 * u, ty - 1, 14 * u, 2);
    text(ctx, String(v), x + w - 30 * u, ty + 6 * u, 15 * u, "#bcd8ee", "right", 600);
  }
  ctx.restore();
  ctx.fillStyle = "rgba(255,122,26,0.92)";
  ctx.beginPath();
  ctx.roundRect(x + 5 * u, midY - 19 * u, w - 10 * u, 38 * u, 7);
  ctx.fill();
  text(ctx, `${Math.round(value)}`, x + w / 2 - 12 * u, midY + 8 * u, 24 * u, "#ffffff");
  text(ctx, unit, x + w / 2 + 26 * u, midY + 7 * u, 14 * u, "#ffe2c4");
}

function drawHorizon(ctx, cx, cy, r, p, u) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(p.roll);
  const pitchOff = p.pitch * r * 1.5;
  ctx.fillStyle = "#3d8fd1";
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchOff, r * 3.2, r * 1.6);
  ctx.fillStyle = "#7a5a38";
  ctx.fillRect(-r * 1.6, pitchOff, r * 3.2, r * 1.6);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-r * 1.6, pitchOff - 1.5, r * 3.2, 3);
  for (const a of [-20, -10, 10, 20]) {
    const ly = pitchOff - a * r * 0.045;
    ctx.fillRect(-r * 0.32, ly - 1, r * 0.64, 2);
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(180,220,250,0.85)"; ctx.lineWidth = 2.5; ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = AMBER; ctx.lineWidth = 4 * u; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy); ctx.lineTo(cx - r * 0.2, cy + r * 0.14);
  ctx.moveTo(cx + r * 0.62, cy); ctx.lineTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.2, cy + r * 0.14);
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.arc(cx, cy, 4 * u, 0, Math.PI * 2); ctx.fill();
}

function drawThrottle(ctx, x, y, p, u) {
  const hgt = 150 * u;
  panel(ctx, x - 26 * u, y - hgt - 34 * u, 52 * u, hgt + 62 * u, 10);
  text(ctx, "THR", x, y - hgt - 12 * u, 14 * u, "#bcd8ee");
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fillRect(x - 9 * u, y - hgt, 18 * u, hgt);
  const grad = ctx.createLinearGradient(0, y, 0, y - hgt);
  grad.addColorStop(0, "#5ee08a"); grad.addColorStop(0.7, AMBER); grad.addColorStop(1, "#ff5a4d");
  ctx.fillStyle = grad;
  ctx.fillRect(x - 9 * u, y - hgt * p.throttle, 18 * u, hgt * p.throttle);
  text(ctx, `${Math.round(p.throttle * 100)}%`, x, y + 22 * u, 15 * u);
}

function drawMinimap(ctx, state, w, h, u) {
  const size = 178 * u;
  const x = w - size - 18 * u, y = h - size - 58 * u;
  const p = state.plane;
  panel(ctx, x, y, size, size, 12);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, size, size, 12); ctx.clip();
  const scale = size / 11500;
  const toMap = (wx, wz) => [x + size / 2 + wx * scale, y + size / 2 - wz * scale];
  // Sea, land, river, town.
  ctx.fillStyle = "#2a6ea6"; ctx.fillRect(x, y, size, size);
  ctx.fillStyle = "#6fa85e";
  ctx.beginPath();
  for (let wz = -5800; wz <= 5800; wz += 400) {
    const coastX = -1250 + Math.sin(wz * 0.0006) * 350;
    const [mx, my] = toMap(coastX, wz);
    if (wz === -5800) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  }
  ctx.lineTo(x + size, y); ctx.lineTo(x + size, y + size); ctx.lineTo(x, y + size);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#57b2e1"; ctx.lineWidth = 3.5 * u; ctx.lineJoin = "round";
  ctx.beginPath();
  for (let wz = -5600; wz <= 5600; wz += 300) {
    const [mx, my] = toMap(riverCenterX(wz), wz);
    if (wz === -5600) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  }
  ctx.stroke();
  const [tx, ty] = toMap(WORLD.town.x, WORLD.town.z);
  ctx.fillStyle = "#e8dcc0";
  ctx.beginPath(); ctx.arc(tx, ty, 13 * u, 0, Math.PI * 2); ctx.fill();
  text(ctx, "TOWN", tx, ty - 17 * u, 11 * u, "#ffffff");
  // Runway.
  const [rx, ry] = toMap(WORLD.runway.x, WORLD.runway.z);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(rx - 3 * u, ry - 16 * u, 6 * u, 32 * u);
  text(ctx, "STRIP", rx + 26 * u, ry + 4 * u, 11 * u, "#ffffff");
  // Rings and drop.
  state.sortie.rings.forEach((ring, i) => {
    const [mx, my] = toMap(ring.x, ring.z);
    ctx.beginPath(); ctx.arc(mx, my, (i === state.ringIndex ? 8 : 5.5) * u, 0, Math.PI * 2);
    ctx.fillStyle = i < state.ringIndex ? "#5ee08a" : i === state.ringIndex ? ORANGE : "#ffd97a";
    ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.5; ctx.stroke();
  });
  if (state.sortie.drop && !state.dropDone) {
    const [mx, my] = toMap(state.sortie.drop.x, state.sortie.drop.z);
    ctx.fillStyle = "#ff5a4d";
    ctx.fillRect(mx - 2.5 * u, my - 8 * u, 5 * u, 16 * u);
    ctx.fillRect(mx - 8 * u, my - 2.5 * u, 16 * u, 5 * u);
  }
  // Plane arrow.
  const [px, py] = toMap(p.x, p.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(p.heading);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(0, -11 * u); ctx.lineTo(7 * u, 8 * u); ctx.lineTo(0, 4 * u); ctx.lineTo(-7 * u, 8 * u);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = ORANGE; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  ctx.restore();
  text(ctx, "VALLEY CHART", x + size / 2, y + 18 * u, 12 * u, "#dff0ff");
}

function drawObjectiveArrow(ctx, state, w, h, u) {
  const target = state.objective;
  if (!target) return;
  const p = state.plane;
  const dx = target.x - p.x, dz = target.z - p.z;
  const dist = Math.hypot(dx, dz);
  const bearing = Math.atan2(dx, dz);
  let rel = bearing - p.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const cx = w / 2, cy = h * 0.335;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rel);
  ctx.fillStyle = Math.abs(rel) < 0.14 ? "#5ee08a" : ORANGE;
  ctx.beginPath();
  ctx.moveTo(0, -26 * u); ctx.lineTo(15 * u, 12 * u); ctx.lineTo(0, 4 * u); ctx.lineTo(-15 * u, 12 * u);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  text(ctx, `${target.label} ${(dist / 1000).toFixed(1)} km`, cx, cy + 44 * u, 16 * u, INK);
}

function gauge(ctx, cx, cy, r, label, value, min, max, unit, u) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "#0d1822"; ctx.fill();
  ctx.strokeStyle = "#8fc8f0"; ctx.lineWidth = 2.5; ctx.stroke();
  const frac = Math.max(0, Math.min(1, (value - min) / (max - min)));
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    ctx.strokeStyle = i > 8 ? "#ff5a4d" : "#cfe6f8";
    ctx.lineWidth = i % 5 === 0 ? 3 : 1.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78);
    ctx.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  const na = Math.PI * 0.75 + frac * Math.PI * 1.5;
  ctx.strokeStyle = AMBER; ctx.lineWidth = 4 * u; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * r * 0.18, cy - Math.sin(na) * r * 0.18);
  ctx.lineTo(cx + Math.cos(na) * r * 0.8, cy + Math.sin(na) * r * 0.8);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.1, 0, Math.PI * 2); ctx.fill();
  text(ctx, label, cx, cy + r * 0.52, 13 * u, "#bcd8ee");
  text(ctx, `${Math.round(value)}${unit}`, cx, cy + r * 0.82, 15 * u, INK);
}

function drawGauges(ctx, state, w, h, u) {
  const p = state.plane;
  const cy = h * 0.885, r = 56 * u;
  const deg = headingDegrees(p.heading);
  gauge(ctx, w * 0.2, cy, r, "AIRSPEED", p.speed, 0, 200, "", u);
  drawHorizon(ctx, w * 0.335, cy, r, p, u);
  gauge(ctx, w * 0.47, cy, r, "ALTITUDE", p.y, 0, 2000, "", u);
  gauge(ctx, w * 0.605, cy, r, "HEADING", deg, 0, 360, "°", u);
  gauge(ctx, w * 0.74, cy, r, "VERT SPEED", p.vy * 10, -600, 600, "", u);
  gauge(ctx, w * 0.865, cy, r, "FUEL %", p.fuel, 0, 100, "", u);
}

// ---------- Screens ----------

export function drawTitle(ctx, state, w, h) {
  const u = h / 720;
  const grad = ctx.createLinearGradient(0, h * 0.3, 0, h);
  grad.addColorStop(0, "rgba(6,24,42,0)");
  grad.addColorStop(0.45, "rgba(6,24,42,0.55)");
  grad.addColorStop(1, "rgba(6,24,42,0.88)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.shadowColor = "rgba(4,24,44,0.85)";
  ctx.shadowBlur = 14 * u;
  text(ctx, "KESTREL", w / 2, h * 0.17, 92 * u, "#ffffff", "center", 900);
  text(ctx, "R E L I E F   R U N", w / 2, h * 0.17 + 52 * u, 34 * u, AMBER, "center", 800);
  text(ctx, "Mail, medicine and mercy drops over one little coastal valley.", w / 2, h * 0.17 + 90 * u, 20 * u, "#dff0ff", "center", 600);
  ctx.shadowBlur = 0;
  // Sortie cards.
  const cardW = 268 * u, cardH = 144 * u, gap = 18 * u;
  const totalW = cardW * 4 + gap * 3;
  const x0 = w / 2 - totalW / 2, y0 = h * 0.545;
  state.sorties.forEach((s, i) => {
    const x = x0 + i * (cardW + gap);
    const selected = i === state.selectedSortie;
    ctx.beginPath(); ctx.roundRect(x, y0, cardW, cardH, 14);
    ctx.fillStyle = selected ? "rgba(255,122,26,0.92)" : "rgba(8,26,42,0.78)";
    ctx.fill();
    ctx.strokeStyle = selected ? "#ffffff" : "rgba(140,200,240,0.5)";
    ctx.lineWidth = selected ? 3 : 1.5;
    ctx.stroke();
    text(ctx, s.name, x + cardW / 2, y0 + 36 * u, 20 * u, "#ffffff");
    wrapText(ctx, s.brief, x + cardW / 2, y0 + 62 * u, cardW - 28 * u, 15.5 * u, selected ? "#fff3e4" : "#bcd8ee");
    text(ctx, `wind ${s.wind} kt · fuel ${s.fuel}% · par ${formatTime(s.parSeconds)}`,
      x + cardW / 2, y0 + cardH - 14 * u, 13.5 * u, selected ? "#ffffff" : AMBER, "center", 600);
  });
  // Big fly button.
  const bw = 340 * u, bh = 62 * u, bx = w / 2 - bw / 2, by = y0 + cardH + 30 * u;
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 31 * u);
  ctx.fillStyle = "#1f9d55"; ctx.fill();
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.5; ctx.stroke();
  text(ctx, "▶  FLY  (ENTER)", w / 2, by + 41 * u, 26 * u, "#ffffff", "center", 900);
  text(ctx, "Pick a sortie with 1–4 or a click · H for controls · C cockpit · M sound",
    w / 2, by + bh + 36 * u, 16.5 * u, "#bcd8ee", "center", 600);
  if (state.bestScore > 0) {
    text(ctx, `Best score so far: ${state.bestScore}`, w / 2, h * 0.17 + 122 * u, 17 * u, AMBER);
  }
  state.titleButtons = { cards: { x0, y0, cardW, cardH, gap }, fly: { x: bx, y: by, w: bw, h: bh } };
}

function wrapText(ctx, str, cx, y, maxW, size, color) {
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  const words = str.split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    if (ctx.measureText(line + " " + word).width > maxW && line) { lines.push(line); line = word; }
    else line = line ? line + " " + word : word;
  }
  if (line) lines.push(line);
  lines.slice(0, 3).forEach((l, i) => text(ctx, l, cx, y + i * size * 1.28, size, color, "center", 600));
}

export function drawHelp(ctx, w, h) {
  const u = h / 720;
  ctx.fillStyle = "rgba(4,16,28,0.72)";
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 380 * u, h * 0.12, 760 * u, h * 0.76, 18);
  text(ctx, "HOW TO FLY THE KESTREL", w / 2, h * 0.12 + 52 * u, 30 * u, AMBER, "center", 900);
  const rows = [
    ["↑ / W  ·  ↓ / S", "Pitch up / down (gentle hands near the ground)"],
    ["← →  /  A D", "Roll into a turn — bank is how she turns"],
    ["Mouse drag", "Also pitches and rolls · wheel works the throttle"],
    ["SHIFT / R  ·  CTRL / F", "Throttle up / down — watch speed bleed in climbs"],
    ["G", "Landing gear (down before touchdown, or belly-land)"],
    ["SPACE", "Drop the supply crate over the red cross"],
    ["B", "Air brake for steep approaches"],
    ["C", "Chase view ⇄ cockpit with lit gauges"],
    ["P / ESC", "Pause        H  help        M  mute"],
    ["The job", "Thread every orange ring in order, make the drop if"],
    ["", "carrying one, then land on Harbour Strip and stop."],
    ["Scoring", "Rings, drop accuracy, fuel left, time vs par, and a"],
    ["", "landing grade from GREASED IT to CRASH."],
  ];
  rows.forEach(([key, desc], i) => {
    const y = h * 0.12 + 104 * u + i * 37 * u;
    text(ctx, key, w / 2 - 330 * u, y, 18 * u, ORANGE, "left", 800);
    text(ctx, desc, w / 2 - 60 * u, y, 18 * u, INK, "left", 600);
  });
  text(ctx, "Press H or ENTER to close", w / 2, h * 0.12 + h * 0.76 - 26 * u, 17 * u, "#bcd8ee");
}

export function drawPause(ctx, w, h) {
  const u = h / 720;
  ctx.fillStyle = "rgba(4,16,28,0.55)";
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 240 * u, h * 0.36, 480 * u, 190 * u, 18);
  text(ctx, "PAUSED", w / 2, h * 0.36 + 66 * u, 42 * u, AMBER, "center", 900);
  text(ctx, "P to keep flying · H for controls", w / 2, h * 0.36 + 112 * u, 18 * u, INK, "center", 600);
  text(ctx, "ENTER returns to the title", w / 2, h * 0.36 + 144 * u, 18 * u, "#bcd8ee", "center", 600);
}

export function drawDebrief(ctx, state, w, h) {
  const u = h / 720;
  const d = state.debrief;
  ctx.fillStyle = "rgba(4,16,28,0.5)";
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 330 * u, h * 0.16, 660 * u, h * 0.66, 20);
  const good = d.kind === "landed";
  text(ctx, good ? "✚ SORTIE COMPLETE" : d.grade, w / 2, h * 0.16 + 58 * u, 38 * u,
    good ? "#5ee08a" : "#ff8a5c", "center", 900);
  text(ctx, `${state.sortie.name} — landing: ${d.grade}`, w / 2, h * 0.16 + 96 * u, 20 * u, AMBER);
  text(ctx, d.note, w / 2, h * 0.16 + 126 * u, 17.5 * u, "#dff0ff", "center", 600);
  const rows = [
    ["Rings threaded", `${state.ringsHit} / ${state.sortie.rings.length}`, state.ringPoints],
    ["Supply drop", state.dropResult || "—", state.dropPoints],
    ["Landing", d.grade, d.points],
    ["Fuel remaining", `${Math.round(state.plane.fuel)}%`, state.fuelPoints],
    ["Time vs par", `${formatTime(state.elapsed)} / ${formatTime(state.sortie.parSeconds)}`, state.timePoints],
  ];
  rows.forEach(([label, value, pts], i) => {
    const y = h * 0.16 + 178 * u + i * 44 * u;
    text(ctx, label, w / 2 - 280 * u, y, 19 * u, INK, "left", 600);
    text(ctx, value, w / 2 + 60 * u, y, 19 * u, "#bcd8ee", "center", 600);
    text(ctx, `+${pts}`, w / 2 + 280 * u, y, 19 * u, AMBER, "right", 800);
  });
  ctx.strokeStyle = "rgba(140,200,240,0.5)"; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 280 * u, h * 0.16 + 178 * u + 5 * 44 * u - 30 * u);
  ctx.lineTo(w / 2 + 280 * u, h * 0.16 + 178 * u + 5 * 44 * u - 30 * u);
  ctx.stroke();
  text(ctx, "TOTAL", w / 2 - 280 * u, h * 0.16 + 178 * u + 5 * 44 * u + 14 * u, 24 * u, INK, "left", 900);
  text(ctx, String(state.score), w / 2 + 280 * u, h * 0.16 + 178 * u + 5 * 44 * u + 14 * u, 30 * u, "#5ee08a", "right", 900);
  text(ctx, "ENTER — next sortie        H — controls", w / 2, h * 0.16 + h * 0.66 - 30 * u, 18 * u, "#bcd8ee", "center", 600);
}
