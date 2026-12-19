// Flight model: throttle, pitch, roll-to-turn, stall, wind, fuel, damage.
// Arcade-honest: speed bleeds in climbs and hard turns, the nose drops in
// a stall, and a landing is graded on sink, speed, alignment and centreline.

import { PLANE, WORLD } from "./config.js";
import { groundAt, onRunway } from "./world.js";

export function newPlane(start, fuel) {
  return {
    x: start.x, y: start.y, z: start.z,
    heading: start.heading, pitch: 0, roll: 0,
    speed: start.speed, throttle: 0.62,
    vy: 0, fuel, damage: 0, gear: false, brake: false,
    stalled: false, grounded: false, crateAway: false,
  };
}

export function stepFlight(p, input, sortie, time, dt) {
  // Controls answer at every speed, but sluggishly when slow.
  const authority = Math.max(0.35, Math.min(1.15, p.speed / 105));
  const pitchIn = input.pitch * authority;
  const rollIn = input.roll * authority;
  p.pitch += (pitchIn * PLANE.maxPitch - p.pitch) * Math.min(1, dt * 3.2);
  p.roll += (rollIn * PLANE.maxRoll - p.roll) * Math.min(1, dt * 3.6);
  if (input.throttleUp) p.throttle = Math.min(1, p.throttle + dt * 0.55);
  if (input.throttleDown) p.throttle = Math.max(0, p.throttle - dt * 0.55);
  if (input.throttleSet !== null) p.throttle = Math.max(0, Math.min(1, input.throttleSet));

  const wind = sortie.wind;
  const gust = Math.sin(time * 1.7 + p.z * 0.001) * wind * 0.35
             + Math.sin(time * 4.3) * wind * 0.12;
  p.roll += gust * dt * 0.012;

  // Energy: engine pushes, drag + climb + turn bleed speed.
  const engine = p.fuel > 0 ? p.throttle * 30 : 0;
  const drag = (p.speed - 40) * 0.28 + Math.abs(p.roll) * 11 + (p.gear ? 5 : 0) + (p.brake ? 18 : 0);
  const gravityTrade = -Math.sin(p.pitch) * 22;
  p.speed += (engine - drag + gravityTrade) * dt;
  p.speed = Math.max(0, Math.min(PLANE.maxSpeed, p.speed));
  if (p.fuel > 0) p.fuel = Math.max(0, p.fuel - dt * PLANE.fuelBurn * (0.25 + p.throttle));

  p.stalled = p.speed < PLANE.stallSpeed + Math.abs(p.roll) * 10 && !p.grounded;
  const liftPitch = p.stalled ? -0.34 : p.pitch;
  p.vy = Math.sin(liftPitch) * p.speed * 0.62 - (p.stalled ? 26 : 0)
       + Math.max(0, p.speed - 92) * 0.045;

  p.heading += Math.sin(p.roll) * PLANE.turnRate * authority * dt
             * (118 / Math.max(46, p.speed));
  const drift = wind * 0.55;
  const vx = Math.sin(p.heading) * p.speed * 1.55 + drift;
  const vz = Math.cos(p.heading) * p.speed * 1.55 + gust * 0.4;
  p.x += vx * dt;
  p.z += vz * dt;
  p.y += p.vy * dt;
  p.x = Math.max(-WORLD.bounds, Math.min(WORLD.bounds, p.x));
  p.z = Math.max(-WORLD.bounds, Math.min(WORLD.bounds, p.z));
  p.y = Math.min(p.y, 2600);

  const ground = groundAt(p.x, p.z);
  const agl = p.y - ground;
  let event = null;
  if (agl <= 14 && p.vy < 6) {
    event = judgeTouchdown(p, ground);
    p.y = ground + 12;
  }
  return { event, agl, gust };
}

export function judgeTouchdown(p, ground) {
  const sink = -p.vy;
  const onStrip = onRunway(p.x, p.z);
  const headingErr = Math.min(
    Math.abs(((p.heading % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI),
    Math.abs(((p.heading + Math.PI) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI),
  );
  const centre = Math.abs(p.x - WORLD.runway.x);
  if (sink > 42 || Math.abs(p.roll) > 0.75 || p.speed > 158) {
    return { kind: "crash", grade: "CRASH", points: 0,
      note: sink > 42 ? "Came down far too hard." : "Too fast and banked at touchdown." };
  }
  if (!onStrip) {
    const water = ground <= 1;
    return { kind: "offstrip", grade: water ? "DITCHED" : "ROUGH FIELD", points: water ? 60 : 140,
      note: water ? "Ditched in the sea — the boat crew fished you out." : "Down in a paddock, plane bent but whole." };
  }
  let points = 600;
  points -= Math.max(0, sink - 8) * 14;
  points -= Math.max(0, p.speed - 88) * 4;
  points -= headingErr * 260;
  points -= centre * 2.2;
  if (!p.gear) points -= 260;
  points = Math.max(120, Math.round(points));
  const grade = points >= 540 ? "GREASED IT" : points >= 430 ? "SMOOTH" : points >= 300 ? "FIRM" : "HEAVY";
  return { kind: "landed", grade, points,
    note: p.gear ? `Sink ${Math.max(0, sink).toFixed(0)} ft/min, ${centre.toFixed(0)} m off centreline.`
                 : "Belly landing — gear was still up!" };
}

export function headingDegrees(heading) {
  return ((heading * 180 / Math.PI) % 360 + 360) % 360;
}

export function compassLabel(deg) {
  const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return points[Math.round(deg / 45) % 8];
}
