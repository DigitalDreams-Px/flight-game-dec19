// Canvas 3D renderer: projected terrain mesh, sea, river, town, harbour,
// pine ranges, target rings, runway, clouds and the rescue plane itself.
// Painter's algorithm throughout; no library, no images, no network.

import { SKIES, WORLD } from "./config.js";
import { terrainHeight, biomeColor, hash2, riverCenterX } from "./world.js";

export class Renderer {
  constructor(ctx, props, clouds) {
    this.ctx = ctx;
    this.props = props;
    this.clouds = clouds;
  }

  project(cam, x, y, z) {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const sinH = Math.sin(cam.heading), cosH = Math.cos(cam.heading);
    const right = dx * cosH - dz * sinH;
    const fwd = dx * sinH + dz * cosH;
    if (fwd < 18) return null;
    const cosP = Math.cos(cam.pitch), sinP = Math.sin(cam.pitch);
    const up = dy * cosP - fwd * sinP;
    const depth = dy * sinP + fwd * cosP;
    if (depth < 18) return null;
    return {
      x: cam.cx + (right / depth) * cam.focal,
      y: cam.cy - (up / depth) * cam.focal,
      depth,
      scale: cam.focal / depth,
    };
  }

  drawScene(state, w, h) {
    const ctx = this.ctx;
    const p = state.plane;
    const sky = SKIES[state.sortie.sky];
    const cockpit = state.camera === "cockpit";
    const cam = {
      x: p.x - Math.sin(p.heading) * (cockpit ? 0 : 95),
      y: p.y + (cockpit ? 16 : 58),
      z: p.z - Math.cos(p.heading) * (cockpit ? 0 : 95),
      heading: p.heading,
      pitch: p.pitch * 0.62 - 0.045,
      cx: w / 2, cy: h * 0.46,
      focal: h * 1.12,
    };
    this.drawSky(sky, cam, w, h, state);
    this.drawTerrain(cam, sky, w, h);
    this.drawRunwayAndDrop(cam, state);
    this.drawProps(cam, sky, state);
    this.drawRings(cam, state);
    this.drawClouds(cam, state);
    if (state.sortie.sky === "storm") this.drawRain(w, h, state.time);
    if (cockpit) this.drawCockpit(state, w, h);
    else this.drawPlane(state, w, h);
    // Soft vignette keeps the eye on the aircraft.
    const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(4,18,32,0.34)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  drawSky(sky, cam, w, h, state) {
    const ctx = this.ctx;
    const horizon = cam.cy + Math.tan(cam.pitch) * cam.focal;
    const grad = ctx.createLinearGradient(0, 0, 0, Math.max(horizon, h * 0.7));
    grad.addColorStop(0, sky.top);
    grad.addColorStop(0.55, sky.mid);
    grad.addColorStop(1, sky.low);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Sun disc with halo, fixed to the west so turns feel real.
    const sunAz = -1.85;
    let rel = sunAz - cam.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    if (Math.abs(rel) < 1.25) {
      const sx = cam.cx + Math.tan(rel) * cam.focal;
      const sy = horizon - h * (state.sortie.sky === "dusk" ? 0.1 : 0.34);
      const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, h * 0.3);
      halo.addColorStop(0, "rgba(255,244,200,0.85)");
      halo.addColorStop(0.25, "rgba(255,230,170,0.32)");
      halo.addColorStop(1, "rgba(255,230,170,0)");
      ctx.fillStyle = halo;
      ctx.fillRect(sx - h * 0.3, sy - h * 0.3, h * 0.6, h * 0.6);
      ctx.beginPath(); ctx.arc(sx, sy, h * 0.032, 0, Math.PI * 2);
      ctx.fillStyle = sky.sun; ctx.fill();
    }
    // Distant range silhouettes on the horizon.
    ctx.beginPath();
    ctx.moveTo(0, horizon + 2);
    for (let sx = 0; sx <= w; sx += 32) {
      const a = cam.heading + (sx - cam.cx) / cam.focal;
      const ridge = Math.max(0, Math.sin(a * 3.1 + 1.2)) * h * 0.075
                  + Math.max(0, Math.sin(a * 7.3)) * h * 0.03;
      ctx.lineTo(sx, horizon - ridge);
    }
    ctx.lineTo(w, horizon + 2);
    ctx.closePath();
    ctx.fillStyle = state.sortie.sky === "dusk" ? "rgba(74,52,96,0.55)" : "rgba(70,110,140,0.42)";
    ctx.fill();
  }

  drawTerrain(cam, sky, w, h) {
    const ctx = this.ctx;
    const step = 150, half = 23;
    const baseX = Math.round(cam.x / step) * step;
    const baseZ = Math.round(cam.z / step) * step;
    const quads = [];
    for (let i = -half; i < half; i++) {
      for (let j = -half; j < half; j++) {
        const x0 = baseX + i * step, z0 = baseZ + j * step;
        const cxm = x0 + step / 2, czm = z0 + step / 2;
        const dx = cxm - cam.x, dz = czm - cam.z;
        const fwd = dx * Math.sin(cam.heading) + dz * Math.cos(cam.heading);
        if (fwd < -step) continue;
        const dist2 = dx * dx + dz * dz;
        quads.push({ x0, z0, cxm, czm, dist2 });
      }
    }
    quads.sort((a, b) => b.dist2 - a.dist2);
    for (const q of quads) {
      const corners = [
        [q.x0, q.z0], [q.x0 + step, q.z0],
        [q.x0 + step, q.z0 + step], [q.x0, q.z0 + step],
      ];
      const pts = [];
      let ok = true, minDepth = 1e9;
      for (const [x, z] of corners) {
        const hh = Math.max(0, terrainHeight(x, z));
        const pt = this.project(cam, x, hh, z);
        if (!pt) { ok = false; break; }
        pts.push(pt); minDepth = Math.min(minDepth, pt.depth);
      }
      if (!ok) continue;
      const centreH = terrainHeight(q.cxm, q.czm);
      const slope = Math.abs(terrainHeight(q.cxm + 60, q.czm) - centreH) / 60;
      let [r, g, b] = biomeColor(q.cxm, q.czm, centreH, slope);
      const shade = (0.91 + hash2(q.x0, q.z0) * 0.15) * sky.light;
      // Sea gets a sun-glitter checker so water reads as water.
      if (centreH < 2) {
        const glit = hash2(Math.floor(q.cxm / 150), Math.floor(q.czm / 150));
        r = 34 + glit * 18; g = 112 + glit * 24; b = 164 + glit * 22;
      }
      const fogAmt = Math.min(0.78, Math.max(0, (Math.sqrt(q.dist2) - 1900) / 4200));
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < 4; k++) ctx.lineTo(pts[k].x, pts[k].y);
      ctx.closePath();
      ctx.fillStyle = `rgb(${Math.round(r * shade)},${Math.round(g * shade)},${Math.round(b * shade)})`;
      ctx.fill();
      if (fogAmt > 0.03) { ctx.fillStyle = sky.fog.replace(/[\d.]+\)$/, `${fogAmt * 0.75})`); ctx.fill(); }
    }
    // River ribbon highlight over the carved valley.
    ctx.lineCap = "round";
    for (let z = cam.z - 3200; z < cam.z + 3600; z += 220) {
      const a = this.project(cam, riverCenterX(z), 16, z);
      const b2 = this.project(cam, riverCenterX(z + 220), 16, z + 220);
      if (!a || !b2) continue;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b2.x, b2.y);
      ctx.strokeStyle = "rgba(86,178,225,0.85)";
      ctx.lineWidth = Math.min(30, Math.max(1.5, 105 * a.scale));
      ctx.stroke();
    }
  }

  drawRunwayAndDrop(cam, state) {
    const ctx = this.ctx, r = WORLD.runway;
    const corners = [
      [r.x - r.width / 2, r.z - r.length / 2], [r.x + r.width / 2, r.z - r.length / 2],
      [r.x + r.width / 2, r.z + r.length / 2], [r.x - r.width / 2, r.z + r.length / 2],
    ].map(([x, z]) => this.project(cam, x, 27, z));
    if (corners.every(Boolean)) {
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      corners.slice(1).forEach((pt) => ctx.lineTo(pt.x, pt.y));
      ctx.closePath();
      ctx.fillStyle = "#3c4148"; ctx.fill();
      ctx.strokeStyle = "#f4f6f8"; ctx.lineWidth = Math.max(1.5, corners[0].scale * 3); ctx.stroke();
      // Centreline dashes + threshold bars + big 09 numerals suggestion.
      ctx.strokeStyle = "#ffffff";
      for (let i = 0; i < 12; i++) {
        const z = r.z - r.length / 2 + 90 + i * 118;
        const a = this.project(cam, r.x, 28, z);
        const b = this.project(cam, r.x, 28, z + 62);
        if (a && b) {
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
          ctx.lineWidth = Math.max(1, a.scale * 4.5); ctx.stroke();
        }
      }
      for (const endZ of [r.z - r.length / 2 + 55, r.z + r.length / 2 - 55]) {
        for (let s = -3; s <= 3; s++) {
          const a = this.project(cam, r.x + s * 11, 28, endZ - 34);
          const b = this.project(cam, r.x + s * 11, 28, endZ + 34);
          if (a && b) {
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
            ctx.lineWidth = Math.max(1, a.scale * 5); ctx.stroke();
          }
        }
      }
      // Edge lights, lit amber — the strip glows at dusk and in storm.
      for (let i = 0; i <= 10; i++) {
        const z = r.z - r.length / 2 + i * (r.length / 10);
        for (const side of [-1, 1]) {
          const pt = this.project(cam, r.x + side * (r.width / 2 + 9), 30, z);
          if (!pt) continue;
          ctx.beginPath(); ctx.arc(pt.x, pt.y, Math.max(1.6, pt.scale * 4), 0, Math.PI * 2);
          ctx.fillStyle = "#ffc84d"; ctx.fill();
        }
      }
    }
    const drop = state.sortie.drop;
    if (drop && !state.dropDone) {
      const pulse = 0.75 + Math.sin(state.time * 3.2) * 0.25;
      for (const [rad, col] of [[drop.r, "rgba(255,70,60,0.9)"], [drop.r * 0.62, "rgba(255,255,255,0.9)"], [drop.r * 0.3, "rgba(255,70,60,0.95)"]]) {
        ctx.beginPath();
        let started = false;
        for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.22) {
          const pt = this.project(cam, drop.x + Math.cos(a) * rad, 34, drop.z + Math.sin(a) * rad);
          if (!pt) { started = false; continue; }
          if (!started) { ctx.moveTo(pt.x, pt.y); started = true; } else ctx.lineTo(pt.x, pt.y);
        }
        ctx.strokeStyle = col;
        ctx.lineWidth = 4 * pulse + 1.5;
        ctx.stroke();
      }
      const label = this.project(cam, drop.x, 150, drop.z);
      if (label && label.depth < 4200) {
        ctx.font = `700 ${Math.max(13, Math.min(30, label.scale * 46))}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "rgba(0,0,0,0.65)"; ctx.shadowBlur = 6;
        ctx.fillText("✚ " + drop.label, label.x, label.y);
        ctx.shadowBlur = 0;
      }
    }
    // Falling / landed supply crate.
    if (state.crate) {
      const c = state.crate;
      const pt = this.project(cam, c.x, c.y, c.z);
      if (pt) {
        const s = Math.max(3, pt.scale * 26);
        ctx.fillStyle = "#e8eef2";
        ctx.beginPath();
        ctx.moveTo(pt.x - s, pt.y - s * 1.5); ctx.lineTo(pt.x + s, pt.y - s * 1.5);
        ctx.lineTo(pt.x + s * 0.45, pt.y - s * 0.4); ctx.lineTo(pt.x - s * 0.45, pt.y - s * 0.4);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#d64533";
        ctx.fillRect(pt.x - s * 0.42, pt.y - s * 0.42, s * 0.84, s * 0.8);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(pt.x - s * 0.1, pt.y - s * 0.34, s * 0.2, s * 0.64);
        ctx.fillRect(pt.x - s * 0.32, pt.y - s * 0.12, s * 0.64, s * 0.2);
      }
    }
  }

  drawProps(cam, sky, state) {
    const ctx = this.ctx;
    const items = [];
    const collect = (list, kind) => {
      for (const o of list) {
        const dx = o.x - cam.x, dz = o.z - cam.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 3400 * 3400) continue;
        const fwd = dx * Math.sin(cam.heading) + dz * Math.cos(cam.heading);
        if (fwd < -80) continue;
        items.push({ o, kind, d2 });
      }
    };
    collect(this.props.trees, "tree");
    collect(this.props.houses, "house");
    collect(this.props.boats, "boat");
    collect(this.props.turbines, "turbine");
    items.push({ o: { x: WORLD.lighthouse.x, z: WORLD.lighthouse.z, y: 18 }, kind: "lighthouse", d2: 0 });
    items.sort((a, b) => b.d2 - a.d2);
    for (const { o, kind } of items) {
      const base = this.project(cam, o.x, o.y, o.z);
      if (!base) continue;
      const s = base.scale;
      if (kind === "tree") {
        const hgt = 74 * o.s * s, wid = 30 * o.s * s;
        if (hgt < 2) continue;
        ctx.fillStyle = "#5a4230";
        ctx.fillRect(base.x - wid * 0.07, base.y - hgt * 0.22, wid * 0.14, hgt * 0.22);
        ctx.fillStyle = `rgb(${34 + o.s * 14},${92 + o.s * 22},52)`;
        for (let tier = 0; tier < 3; tier++) {
          const ty = base.y - hgt * (0.18 + tier * 0.27);
          const tw = wid * (1 - tier * 0.26);
          ctx.beginPath();
          ctx.moveTo(base.x - tw / 2, ty);
          ctx.lineTo(base.x + tw / 2, ty);
          ctx.lineTo(base.x, ty - hgt * 0.42);
          ctx.closePath(); ctx.fill();
        }
      } else if (kind === "house") {
        const wid = 62 * o.s * s, hgt = 40 * o.s * s;
        if (wid < 2.5) continue;
        const wall = ["#f2e4c8", "#e8d8e0", "#d8e6ee", "#f4ecd8"][Math.floor(o.hue * 4) % 4];
        ctx.fillStyle = wall;
        ctx.fillRect(base.x - wid / 2, base.y - hgt, wid, hgt);
        ctx.fillStyle = o.hue > 0.5 ? "#a44a3a" : "#5d6d7e";
        ctx.beginPath();
        ctx.moveTo(base.x - wid * 0.58, base.y - hgt);
        ctx.lineTo(base.x + wid * 0.58, base.y - hgt);
        ctx.lineTo(base.x, base.y - hgt * 1.55);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = state.sortie.sky === "dusk" || state.sortie.sky === "storm" ? "#ffd97a" : "#7fa8c4";
        ctx.fillRect(base.x - wid * 0.3, base.y - hgt * 0.68, wid * 0.18, hgt * 0.3);
        ctx.fillRect(base.x + wid * 0.14, base.y - hgt * 0.68, wid * 0.18, hgt * 0.3);
      } else if (kind === "boat") {
        const wid = 66 * s;
        if (wid < 3) continue;
        ctx.fillStyle = "#eef3f6";
        ctx.beginPath();
        ctx.moveTo(base.x - wid / 2, base.y);
        ctx.lineTo(base.x + wid / 2, base.y);
        ctx.lineTo(base.x + wid * 0.34, base.y + wid * 0.16);
        ctx.lineTo(base.x - wid * 0.34, base.y + wid * 0.16);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#8aa4b4"; ctx.lineWidth = Math.max(1, s * 2);
        ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(base.x, base.y - wid * 0.85); ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.92)";
        ctx.beginPath();
        ctx.moveTo(base.x, base.y - wid * 0.85);
        ctx.lineTo(base.x, base.y - wid * 0.08);
        ctx.lineTo(base.x + wid * 0.42, base.y - wid * 0.08);
        ctx.closePath(); ctx.fill();
      } else if (kind === "turbine") {
        const hgt = 230 * s;
        if (hgt < 6) continue;
        ctx.strokeStyle = "#e8eef2"; ctx.lineWidth = Math.max(1.2, s * 5);
        ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(base.x, base.y - hgt); ctx.stroke();
        const spin = state.time * 1.6 + o.x;
        ctx.lineWidth = Math.max(1, s * 3.4);
        for (let b = 0; b < 3; b++) {
          const a = spin + b * Math.PI * 2 / 3;
          ctx.beginPath();
          ctx.moveTo(base.x, base.y - hgt);
          ctx.lineTo(base.x + Math.cos(a) * hgt * 0.34, base.y - hgt + Math.sin(a) * hgt * 0.34);
          ctx.stroke();
        }
      } else if (kind === "lighthouse") {
        const hgt = 300 * s, wid = 54 * s;
        if (hgt < 8) continue;
        for (let band = 0; band < 5; band++) {
          ctx.fillStyle = band % 2 ? "#d64533" : "#f6f2ea";
          const bw = wid * (1 - band * 0.09);
          ctx.fillRect(base.x - bw / 2, base.y - hgt * (band + 1) / 5, bw, hgt / 5 + 1);
        }
        ctx.fillStyle = "#22303c";
        ctx.fillRect(base.x - wid * 0.34, base.y - hgt * 1.1, wid * 0.68, hgt * 0.1);
        const beam = 0.5 + Math.sin(state.time * 0.9) * 0.5;
        ctx.beginPath(); ctx.arc(base.x, base.y - hgt * 1.04, Math.max(2.5, s * 13), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,226,130,${0.55 + beam * 0.45})`; ctx.fill();
      }
    }
  }

  drawRings(cam, state) {
    const ctx = this.ctx;
    const rings = state.sortie.rings;
    for (let i = rings.length - 1; i >= 0; i--) {
      const ring = rings[i];
      const done = i < state.ringIndex;
      if (done) continue; // threaded rings vanish; the chart keeps the record
      if (i > state.ringIndex + 1) continue; // only the next ring and the one beyond
      const next = i === state.ringIndex;
      // Ring faces the incoming pilot: circle in the plane across travel.
      const prev = i === 0 ? state.sortie.start : rings[i - 1];
      let nx = ring.x - prev.x, nz = ring.z - prev.z;
      const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
      const rx = nz, rz = -nx;
      const centre = this.project(cam, ring.x, ring.y, ring.z);
      if (!centre) continue;
      ctx.beginPath();
      let started = false;
      for (let a = 0; a <= Math.PI * 2 + 0.05; a += 0.16) {
        const px = ring.x + rx * Math.cos(a) * ring.r;
        const py = ring.y + Math.sin(a) * ring.r;
        const pz = ring.z + rz * Math.cos(a) * ring.r;
        const pt = this.project(cam, px, py, pz);
        if (!pt) { started = false; continue; }
        if (!started) { ctx.moveTo(pt.x, pt.y); started = true; } else ctx.lineTo(pt.x, pt.y);
      }
      const pulse = next ? 0.8 + Math.sin(state.time * 4.5) * 0.2 : 1;
      ctx.strokeStyle = done ? "rgba(90,220,140,0.5)" : next ? `rgba(255,122,26,${pulse})` : "rgba(255,190,90,0.75)";
      ctx.lineWidth = Math.max(2, centre.scale * (next ? 15 : 10));
      ctx.stroke();
      ctx.strokeStyle = done ? "rgba(220,255,230,0.5)" : "rgba(255,255,255,0.9)";
      ctx.lineWidth = Math.max(1, centre.scale * 4);
      ctx.stroke();
      // Beacon pillar of light under the next ring so it reads at a glance.
      if (next) {
        const foot = this.project(cam, ring.x, Math.max(0, ring.y - 700), ring.z);
        if (foot) {
          const grad = ctx.createLinearGradient(centre.x, centre.y, foot.x, foot.y);
          grad.addColorStop(0, "rgba(255,150,50,0.4)");
          grad.addColorStop(1, "rgba(255,150,50,0)");
          ctx.strokeStyle = grad;
          ctx.lineWidth = Math.min(16, Math.max(2, centre.scale * 13));
          ctx.beginPath(); ctx.moveTo(centre.x, centre.y); ctx.lineTo(foot.x, foot.y); ctx.stroke();
        }
        ctx.font = `800 ${Math.max(14, Math.min(34, centre.scale * 58))}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "rgba(0,0,0,0.7)"; ctx.shadowBlur = 7;
        ctx.fillText(String(i + 1), centre.x, centre.y - ring.r * centre.scale - 12);
        ctx.shadowBlur = 0;
      }
    }
  }

  drawClouds(cam, state) {
    const ctx = this.ctx;
    const sorted = [...this.clouds].sort((a, b) =>
      ((b.x - cam.x) ** 2 + (b.z - cam.z) ** 2) - ((a.x - cam.x) ** 2 + (a.z - cam.z) ** 2));
    for (const c of sorted) {
      const driftX = c.x + Math.sin(state.time * 0.02 + c.z) * 60;
      const pt = this.project(cam, driftX, c.y, c.z);
      if (!pt || pt.depth > 7000) continue;
      const s = c.s * pt.scale;
      if (s < 8) continue;
      const dark = state.sortie.sky === "storm";
      ctx.fillStyle = dark ? "rgba(88,104,118,0.88)" : "rgba(255,255,255,0.88)";
      for (const [ox, oy, orad] of [[-0.42, 0.08, 0.34], [0, -0.1, 0.46], [0.44, 0.06, 0.36], [0.12, 0.14, 0.4]]) {
        ctx.beginPath();
        ctx.ellipse(pt.x + ox * s, pt.y + oy * s * 0.5, orad * s, orad * s * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = dark ? "rgba(60,74,88,0.5)" : "rgba(196,220,240,0.55)";
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y + s * 0.14, s * 0.52, s * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawRain(w, h, time) {
    const ctx = this.ctx;
    ctx.strokeStyle = "rgba(200,225,240,0.5)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const x = (hash2(i, 7) * w + time * 260) % w;
      const y = (hash2(i, 13) * h + time * 980) % h;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 7, y + 22);
    }
    ctx.stroke();
  }

  // The aircraft, large in frame: orange rescue livery, lit canopy,
  // spinning prop disc, blinking nav lights, gear and crate when carried.
  drawPlane(state, w, h) {
    const ctx = this.ctx, p = state.plane;
    const cx = w / 2 + Math.sin(p.roll) * w * 0.012;
    const cy = (state.screen === "title" ? h * 0.44 : h * 0.7) + p.pitch * h * 0.1 + Math.sin(state.time * 2.1) * 2;
    const u = h / 720; // unit so the plane scales with the window
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-p.roll * 0.82);
    ctx.scale(u, u);
    // Ground shadow is drawn in world space by the HUD pass; here: tail first.
    // Horizontal tailplane.
    ctx.fillStyle = "#e85d1f";
    ctx.beginPath();
    ctx.moveTo(-118, 96); ctx.lineTo(118, 96); ctx.lineTo(88, 122); ctx.lineTo(-88, 122);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-118, 96, 34, 10); ctx.fillRect(84, 96, 34, 10);
    // Vertical fin with white cross roundel.
    ctx.fillStyle = "#e85d1f";
    ctx.beginPath();
    ctx.moveTo(-13, 118); ctx.lineTo(13, 118); ctx.lineTo(9, 30); ctx.lineTo(-4, 18);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(1, 62, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#d64533";
    ctx.fillRect(-3, 52, 8, 20); ctx.fillRect(-9, 58, 20, 8);
    // Main wing, slight dihedral, orange tips.
    const wingGrad = ctx.createLinearGradient(-330, 0, 330, 0);
    wingGrad.addColorStop(0, "#e85d1f"); wingGrad.addColorStop(0.18, "#f6f2ea");
    wingGrad.addColorStop(0.5, "#ffffff"); wingGrad.addColorStop(0.82, "#f6f2ea");
    wingGrad.addColorStop(1, "#e85d1f");
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.moveTo(-338, -34); ctx.lineTo(-58, 26); ctx.lineTo(58, 26); ctx.lineTo(338, -34);
    ctx.lineTo(330, 2); ctx.lineTo(56, 58); ctx.lineTo(-56, 58); ctx.lineTo(-330, 2);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(90,60,40,0.35)"; ctx.lineWidth = 2; ctx.stroke();
    // Aileron hinge lines.
    ctx.strokeStyle = "rgba(70,80,90,0.4)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-322, -8); ctx.lineTo(-120, 34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(322, -8); ctx.lineTo(120, 34); ctx.stroke();
    // Fuselage body tapering to the tail.
    const bodyGrad = ctx.createLinearGradient(-52, 0, 52, 0);
    bodyGrad.addColorStop(0, "#cfd8de"); bodyGrad.addColorStop(0.5, "#ffffff");
    bodyGrad.addColorStop(1, "#c3ced6");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(-46, -96);
    ctx.quadraticCurveTo(-54, 10, -26, 96);
    ctx.quadraticCurveTo(0, 128, 26, 96);
    ctx.quadraticCurveTo(54, 10, 46, -96);
    ctx.quadraticCurveTo(0, -122, -46, -96);
    ctx.closePath(); ctx.fill();
    // Orange cheatline + rescue stripe.
    ctx.fillStyle = "#e85d1f";
    ctx.beginPath();
    ctx.moveTo(-50, -18); ctx.lineTo(50, -18); ctx.lineTo(42, 16); ctx.lineTo(-42, 16);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#17384f";
    ctx.font = "800 21px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("KESTREL", 0, 44);
    // Canopy glass with sky reflection and pilot silhouette.
    const glass = ctx.createLinearGradient(0, -108, 0, -34);
    glass.addColorStop(0, "#bfe6ff"); glass.addColorStop(0.55, "#3d7fae"); glass.addColorStop(1, "#17384f");
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.ellipse(0, -68, 34, 44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#22303c"; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath(); ctx.ellipse(-13, -88, 9, 20, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#12242f";
    ctx.beginPath(); ctx.arc(0, -62, 12, 0, Math.PI * 2); ctx.fill(); // helmet
    ctx.fillStyle = "#e85d1f";
    ctx.fillRect(-12, -66, 24, 6); // helmet stripe
    // Engine cowling + spinning prop disc ahead of the nose.
    ctx.fillStyle = "#22303c";
    ctx.beginPath(); ctx.ellipse(0, -112, 30, 17, 0, 0, Math.PI * 2); ctx.fill();
    const propA = state.time * (6 + p.throttle * 40);
    ctx.strokeStyle = "rgba(30,40,50,0.28)"; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.ellipse(0, -118, 108, 15, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(30,40,50,0.75)"; ctx.lineWidth = 6; ctx.lineCap = "round";
    for (let b = 0; b < 2; b++) {
      const a = propA + b * Math.PI;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * -102, -118 + Math.sin(a) * 13);
      ctx.lineTo(Math.cos(a) * 102, -118 - Math.sin(a) * 13);
      ctx.stroke();
    }
    ctx.fillStyle = "#e85d1f";
    ctx.beginPath(); ctx.arc(0, -118, 10, 0, Math.PI * 2); ctx.fill();
    // Supply crate slung under the belly until dropped.
    if (state.sortie.drop && !state.dropDone && !state.crate) {
      ctx.fillStyle = "#d64533";
      ctx.fillRect(-26, 58, 52, 40);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-5, 63, 10, 30); ctx.fillRect(-15, 73, 30, 10);
      ctx.strokeStyle = "#7a4a2a"; ctx.lineWidth = 3;
      ctx.strokeRect(-26, 58, 52, 40);
    }
    // Landing gear legs and wheels.
    if (p.gear) {
      ctx.strokeStyle = "#39434c"; ctx.lineWidth = 7; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(-44, 40); ctx.lineTo(-72, 108); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(44, 40); ctx.lineTo(72, 108); ctx.stroke();
      ctx.fillStyle = "#14181c";
      ctx.beginPath(); ctx.ellipse(-74, 118, 15, 21, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(74, 118, 15, 21, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#c8d2da";
      ctx.beginPath(); ctx.arc(-74, 118, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(74, 118, 6, 0, Math.PI * 2); ctx.fill();
    }
    // Nav lights: red left, green right, white strobe.
    const blink = Math.sin(state.time * 5.2) > 0.55;
    ctx.beginPath(); ctx.arc(-334, -20, 7, 0, Math.PI * 2);
    ctx.fillStyle = blink ? "#ff3b30" : "#8f1f18"; ctx.fill();
    ctx.beginPath(); ctx.arc(334, -20, 7, 0, Math.PI * 2);
    ctx.fillStyle = blink ? "#34e07a" : "#17683a"; ctx.fill();
    if (blink) {
      ctx.beginPath(); ctx.arc(0, 124, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff"; ctx.fill();
    }
    ctx.restore();
  }

  // Cockpit view: windshield frame, nose, yoke and a lit six-pack panel.
  drawCockpit(state, w, h) {
    const ctx = this.ctx, p = state.plane;
    const u = h / 720;
    // Nose cowling low in frame.
    ctx.fillStyle = "#e85d1f";
    ctx.beginPath();
    ctx.moveTo(w * 0.36, h * 0.72);
    ctx.quadraticCurveTo(w / 2, h * 0.6, w * 0.64, h * 0.72);
    ctx.lineTo(w * 0.68, h * 0.8); ctx.lineTo(w * 0.32, h * 0.8);
    ctx.closePath(); ctx.fill();
    const propA = state.time * (6 + p.throttle * 40);
    ctx.strokeStyle = "rgba(30,40,50,0.3)"; ctx.lineWidth = 6 * u;
    ctx.beginPath(); ctx.ellipse(w / 2, h * 0.665, w * 0.17, h * 0.028, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(30,40,50,0.7)";
    ctx.beginPath();
    ctx.moveTo(w / 2 - Math.cos(propA) * w * 0.165, h * 0.665 + Math.sin(propA) * h * 0.024);
    ctx.lineTo(w / 2 + Math.cos(propA) * w * 0.165, h * 0.665 - Math.sin(propA) * h * 0.024);
    ctx.stroke();
    // Windshield pillars.
    ctx.fillStyle = "#1b2833";
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(w * 0.09, 0); ctx.lineTo(w * 0.2, h * 0.78); ctx.lineTo(0, h * 0.78);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w, 0); ctx.lineTo(w * 0.91, 0); ctx.lineTo(w * 0.8, h * 0.78); ctx.lineTo(w, h * 0.78);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(0, 0, w, h * 0.045);
    // Instrument panel with lit gauges (drawn by HUD module data).
    const panelY = h * 0.76;
    const panelGrad = ctx.createLinearGradient(0, panelY, 0, h);
    panelGrad.addColorStop(0, "#2c3e4e"); panelGrad.addColorStop(1, "#131e28");
    ctx.fillStyle = panelGrad;
    ctx.fillRect(0, panelY, w, h - panelY);
    ctx.fillStyle = "#e85d1f";
    ctx.fillRect(0, panelY, w, 4 * u);
    ctx.fillStyle = "#ffd97a";
    ctx.font = `700 ${15 * u}px system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.fillText("KESTREL · VH-RES", 26 * u, panelY + 30 * u);
    // Yoke that moves with roll and pitch.
    ctx.save();
    ctx.translate(w / 2 + Math.sin(p.roll) * 30 * u, h * 0.94 - p.pitch * 60 * u);
    ctx.rotate(-p.roll * 0.7);
    ctx.strokeStyle = "#0d141b"; ctx.lineWidth = 13 * u; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-86 * u, 0); ctx.quadraticCurveTo(0, -34 * u, 86 * u, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -16 * u); ctx.lineTo(0, 60 * u); ctx.stroke();
    ctx.fillStyle = "#e85d1f";
    ctx.beginPath(); ctx.arc(0, -14 * u, 13 * u, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}
