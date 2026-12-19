// Renderer: a painter's-algorithm pseudo-3D chase camera over an analytic
// coastline. Gradient sky and sun, drifting clouds, shaded terrain mesh with
// patchwork fields, a lit runway, harbour town, lighthouse, turbines, glowing
// target rings, a detailed little aeroplane, a lit cockpit, and a full HUD
// (compass tape, speed and altitude tapes, throttle, gear, wind, minimap).

import { WORLD, TIMES } from './config.js';
import {
  terrainHeight, isWater, shoreX, groundColour,
  HOUSES, TREES, TURBINES, CLOUDS, LIGHTHOUSE, HANGARS,
} from './world.js';
import { clamp, lerp, hash2, wrapAngle } from './random.js';
import { knots, feet, headingDeg } from './flight.js';

const W = 1280, H = 720;
let cam = null;

function makeCamera(f, cockpit) {
  const back = cockpit ? 0 : 30;
  const up = cockpit ? 1.4 : 8.5;
  cam = {
    x: f.x - Math.sin(f.heading) * back,
    y: f.y + up,
    z: f.z - Math.cos(f.heading) * back,
    heading: f.heading,
    pitch: f.pitch * (cockpit ? 0.85 : 0.55),
    roll: f.roll * (cockpit ? 0.92 : 0.55),
    focal: H * 1.02,
  };
  cam.sinH = Math.sin(cam.heading); cam.cosH = Math.cos(cam.heading);
  cam.cosR = Math.cos(-cam.roll); cam.sinR = Math.sin(-cam.roll);
}

// Camera-space transform, then perspective projection with roll.
function toCam(x, y, z) {
  const dx = x - cam.x, dz = z - cam.z;
  return {
    side: dx * cam.cosH - dz * cam.sinH,
    up: y - cam.y,
    depth: dx * cam.sinH + dz * cam.cosH,
  };
}
function projectCam(c) {
  const relUp = c.up - c.depth * Math.tan(cam.pitch);
  let sx = W / 2 + (c.side / c.depth) * cam.focal;
  let sy = H / 2 - (relUp / c.depth) * cam.focal;
  const ox = sx - W / 2, oy = sy - H / 2;
  sx = W / 2 + ox * cam.cosR - oy * cam.sinR;
  sy = H / 2 + ox * cam.sinR + oy * cam.cosR;
  return { x: sx, y: sy, depth: c.depth, scale: cam.focal / c.depth };
}
// Project a world point; returns {x, y, depth} or null behind the camera.
function project(x, y, z) {
  const c = toCam(x, y, z);
  return c.depth < 4 ? null : projectCam(c);
}
// Clip a world polygon against the near plane so big ground polys (runway,
// terrain cells) that straddle the camera still draw their visible part.
function projectPoly(corners) {
  let pts = corners.map(([x, y, z]) => toCam(x, y, z));
  const clipped = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const aIn = a.depth >= 5, bIn = b.depth >= 5;
    if (aIn) clipped.push(a);
    if (aIn !== bIn) {
      const t = (5 - a.depth) / (b.depth - a.depth);
      clipped.push({
        side: a.side + (b.side - a.side) * t,
        up: a.up + (b.up - a.up) * t,
        depth: 5,
      });
    }
  }
  pts = clipped;
  return pts.length >= 3 ? pts.map(projectCam) : null;
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function renderScene(ctx, state) {
  const { flight: f, mission, time, view } = state;
  const pal = TIMES[mission.time];
  makeCamera(f, view === 'cockpit');
  drawSky(ctx, pal, f);
  drawTerrain(ctx, pal, f, time);
  drawRunway(ctx, pal, f, time);
  drawScenery(ctx, pal, f, time);
  drawRings(ctx, state, time);
  if (view === 'cockpit') drawCockpit(ctx, f, time);
  else drawAircraft(ctx, f, time);
  drawVignette(ctx);
}

function drawSky(ctx, pal, f) {
  const horizonY = H / 2 + Math.tan(cam.pitch) * cam.focal;
  const g = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 1));
  g.addColorStop(0, pal.skyTop);
  g.addColorStop(0.55, pal.skyMid);
  g.addColorStop(0.85, pal.skyLow);
  g.addColorStop(1, pal.horizon);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Sun, placed by azimuth relative to heading, with a layered glow.
  const rel = wrapAngle(pal.sunAzimuth - cam.heading);
  if (Math.abs(rel) < 1.5) {
    const sx = W / 2 + Math.tan(rel) * cam.focal;
    const sy = horizonY - pal.sunHeight * cam.focal;
    const glow = ctx.createRadialGradient(sx, sy, 10, sx, sy, 340);
    glow.addColorStop(0, pal.sunGlow);
    glow.addColorStop(1, 'rgba(255,180,80,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 340, sy - 340, 680, 680);
    ctx.beginPath(); ctx.arc(sx, sy, 34, 0, 6.29);
    ctx.fillStyle = pal.sun; ctx.fill();
    ctx.beginPath(); ctx.arc(sx, sy, 46, 0, 6.29);
    ctx.fillStyle = 'rgba(255,240,200,0.35)'; ctx.fill();
  }

  // Distant ridge silhouette east and north, hazed into the horizon.
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 6);
  for (let sx = 0; sx <= W; sx += 32) {
    const bearing = cam.heading + Math.atan((sx - W / 2) / cam.focal);
    const ridge = Math.max(0, Math.sin(bearing * 3 + 1.2)) * 46 + Math.max(0, Math.cos(bearing * 5)) * 26;
    ctx.lineTo(sx, horizonY - ridge * clamp(900 / (cam.y + 260), 0.35, 1));
  }
  ctx.lineTo(W, horizonY + 6);
  ctx.closePath();
  ctx.fillStyle = pal.fog + '0.55)';
  ctx.fill();

  // Clouds: seeded puffs drifting slowly east, shaded underneath.
  const drift = (performance.now() / 1000) * 3 % 9000;
  for (const c of CLOUDS) {
    let cx = c.x + drift; if (cx > 4600) cx -= 9200;
    const p = project(cx, c.y, c.z);
    if (!p || p.depth > 7000) continue;
    const s = c.s * p.scale;
    if (s < 6) continue;
    for (let i = 0; i < c.puffs; i++) {
      const n = hash2(c.seed * 10 + i, i * 7);
      const px = p.x + (i - c.puffs / 2) * s * 0.42;
      const py = p.y + (n - 0.5) * s * 0.16;
      const r = s * (0.34 + n * 0.3);
      ctx.beginPath(); ctx.ellipse(px, py + r * 0.22, r, r * 0.42, 0, 0, 6.29);
      ctx.fillStyle = pal.cloudShade; ctx.fill();
      ctx.beginPath(); ctx.ellipse(px, py, r, r * 0.46, 0, 0, 6.29);
      ctx.fillStyle = pal.cloud; ctx.fill();
    }
  }
}

function renderHeight(x, z) {
  if (isWater(x, z)) return 0;
  return Math.max(0.6, terrainHeight(x, z));
}

function drawTerrain(ctx, pal, f, time) {
  const cell = 115, range = 2530;
  const ox = Math.round(f.x / cell) * cell, oz = Math.round(f.z / cell) * cell;
  const n = Math.floor(range / cell);
  const verts = new Map();
  const vert = (i, j) => {
    const key = i * 1000 + j;
    let v = verts.get(key);
    if (!v) {
      const x = ox + i * cell, z = oz + j * cell;
      v = { x, z, h: renderHeight(x, z), p: project(x, renderHeight(x, z), z) };
      verts.set(key, v);
    }
    return v;
  };
  const quads = [];
  for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) {
    const a = vert(i, j), b = vert(i + 1, j), c = vert(i + 1, j + 1), d = vert(i, j + 1);
    if (!a.p && !b.p && !c.p && !d.p) continue;
    const cx = ox + (i + 0.5) * cell, cz = oz + (j + 0.5) * cell;
    const dx = cx - cam.x, dz = cz - cam.z;
    const depth = dx * cam.sinH + dz * cam.cosH;
    if (depth < -cell) continue;
    quads.push({ a, b, c, d, cx, cz, depth, dist: Math.hypot(dx, dz) });
  }
  quads.sort((p, q) => q.dist - p.dist);
  for (const q of quads) {
    const pts = projectPoly([q.a, q.b, q.c, q.d].map((v) => [v.x, v.h, v.z]));
    if (!pts) continue;
    const water = isWater(q.cx, q.cz);
    if (water) {
      const sparkle = 0.5 + 0.5 * Math.sin(q.cx * 0.05 + q.cz * 0.11 + time * 1.6);
      poly(ctx, pts, sparkle > 0.86 ? pal.sea : pal.seaDeep);
    } else {
      const h = (q.a.h + q.b.h + q.c.h + q.d.h) / 4;
      // Slope shading: faces tilted toward the sun catch the light.
      const slope = clamp(1 + ((q.b.h - q.a.h) + (q.c.h - q.d.h)) / cell * 0.55, 0.72, 1.22);
      poly(ctx, pts, groundColour(q.cx, q.cz, h, pal.light * slope));
    }
    if (q.dist > 1100) {
      poly(ctx, pts, pal.fog + clamp((q.dist - 1100) / 2600, 0, 0.72).toFixed(3) + ')');
    }
  }
  // Foam line along the shoreline.
  ctx.beginPath();
  let started = false;
  for (let z = f.z - 2600; z < f.z + 2600; z += 90) {
    const p = project(shoreX(z) - 18, 0.4, z);
    if (!p) { started = false; continue; }
    if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

function groundPoly(ctx, corners, y, fill) {
  const pts = projectPoly(corners.map(([x, z]) => [x, y, z]));
  if (!pts) return false;
  poly(ctx, pts, fill);
  return true;
}

function drawRunway(ctx, pal, f, time) {
  const hw = WORLD.runwayHalfWidth, hl = WORLD.runwayHalfLength, y = WORLD.fieldElevation + 0.25;
  // Apron and taxiway.
  groundPoly(ctx, [[hw, -330], [190, -330], [190, -90], [hw, -90]], y - 0.1, '#7d8288');
  groundPoly(ctx, [[-150, 250], [-hw, 250], [-hw, 350], [-150, 350]], y - 0.1, '#83898f');
  // Asphalt strip with a lighter centre band.
  groundPoly(ctx, [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]], y, '#3c4148');
  groundPoly(ctx, [[-hw + 3, -hl], [hw - 3, -hl], [hw - 3, hl], [-hw + 3, hl]], y + 0.05, '#454b53');
  // Threshold piano keys at both ends.
  for (const end of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      const x0 = i * 5.6 - 1.7, z0 = end * (hl - 26);
      groundPoly(ctx, [[x0, z0], [x0 + 3.4, z0], [x0 + 3.4, z0 + end * 20], [x0, z0 + end * 20]], y + 0.12, '#f2f4f6');
    }
  }
  // Centreline dashes and touchdown-zone marks.
  for (let z = -hl + 60; z < hl - 40; z += 58) {
    groundPoly(ctx, [[-0.8, z], [0.8, z], [0.8, z + 30], [-0.8, z + 30]], y + 0.12, '#eef1f4');
  }
  for (const z of [-330, -270, 240, 300]) {
    groundPoly(ctx, [[-9, z], [-4.5, z], [-4.5, z + 34], [-9, z + 34]], y + 0.12, '#eef1f4');
    groundPoly(ctx, [[4.5, z], [9, z], [9, z + 34], [4.5, z + 34]], y + 0.12, '#eef1f4');
  }
  // Edge lights, glowing amber; brighter at dusk.
  const glowA = pal.light < 0.9 ? 0.95 : 0.55;
  for (let z = -hl; z <= hl; z += 76) {
    for (const sx of [-hw - 2.5, hw + 2.5]) {
      const p = project(sx, y + 1, z);
      if (!p) continue;
      const r = clamp(2.6 * p.scale, 1.2, 7);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.2);
      g.addColorStop(0, `rgba(255,196,86,${glowA})`);
      g.addColorStop(1, 'rgba(255,196,86,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 3.2, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.55, 0, 6.29);
      ctx.fillStyle = '#ffd98a'; ctx.fill();
    }
  }
  // PAPI lights beside the 36 threshold: white above glidepath, red below.
  const glide = f.z < -hl ? Math.atan2(f.y - y, -hl - f.z) * 57.3 : 3;
  for (let i = 0; i < 4; i++) {
    const p = project(-hw - 9 - i * 4.5, y + 1.2, -hl + 120);
    if (!p) continue;
    const white = glide > 2.2 + i * 0.45;
    const r = clamp(3 * p.scale, 1.6, 8);
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.29);
    ctx.fillStyle = white ? '#ffffff' : '#ff4b3e'; ctx.fill();
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.4, 0, 6.29);
    ctx.fillStyle = white ? 'rgba(255,255,255,0.25)' : 'rgba(255,75,62,0.3)'; ctx.fill();
  }
  // Windsock: pole and an orange cone streaming with the wind.
  const base = project(64, y, -390), top = project(64, y + 9, -390);
  if (base && top) {
    ctx.strokeStyle = '#d8dde2'; ctx.lineWidth = Math.max(1.5, 2.4 * top.scale);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    const flap = Math.sin(time * 6) * 0.14;
    const tip = project(64 + Math.sin(5.2) * 7, y + 8.2 + flap, -390 + Math.cos(5.2) * 7);
    if (tip) {
      ctx.beginPath();
      ctx.moveTo(top.x, top.y - 3 * top.scale);
      ctx.lineTo(tip.x, tip.y);
      ctx.lineTo(top.x, top.y + 3 * top.scale);
      ctx.closePath(); ctx.fillStyle = '#f2762e'; ctx.fill();
    }
  }
}

function drawBox(ctx, x, z, w, d, h, rot, wall, roof, shade) {
  const base = Math.max(0.6, terrainHeight(x, z));
  const corners = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]
    .map(([lx, lz]) => {
      const rx = x + lx * Math.cos(rot) - lz * Math.sin(rot);
      const rz = z + lx * Math.sin(rot) + lz * Math.cos(rot);
      return { rx, rz };
    });
  const topPts = corners.map((c) => project(c.rx, base + h, c.rz));
  const botPts = corners.map((c) => project(c.rx, base, c.rz));
  if (topPts.some((p) => !p) || botPts.some((p) => !p)) return;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    poly(ctx, [botPts[i], botPts[j], topPts[j], topPts[i]], shade(wall, i % 2 ? 0.78 : 0.94));
  }
  poly(ctx, topPts, roof);
  // Ridge line for a pitched-roof read from the air.
  const mid1 = { x: (topPts[0].x + topPts[3].x) / 2, y: (topPts[0].y + topPts[3].y) / 2 - h * 0.16 * topPts[0].scale };
  const mid2 = { x: (topPts[1].x + topPts[2].x) / 2, y: (topPts[1].y + topPts[2].y) / 2 - h * 0.16 * topPts[1].scale };
  poly(ctx, [topPts[0], topPts[1], mid2, mid1], shade(roof, 1.12));
}

function shadeColour(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) * k, 0, 255) | 0;
  const g = clamp(((n >> 8) & 255) * k, 0, 255) | 0;
  const b = clamp((n & 255) * k, 0, 255) | 0;
  return `rgb(${r},${g},${b})`;
}

function drawScenery(ctx, pal, f, time) {
  const items = [];
  const near = (x, z, max) => Math.hypot(x - f.x, z - f.z) < max;
  for (const h of HOUSES) if (near(h.x, h.z, 2800)) items.push({ d: Math.hypot(h.x - f.x, h.z - f.z), fn: () => drawBox(ctx, h.x, h.z, h.w, h.d, h.h, h.rot, h.wall, h.roof, shadeColour) });
  for (const hg of HANGARS) if (near(hg.x, hg.z, 2800)) items.push({ d: Math.hypot(hg.x - f.x, hg.z - f.z), fn: () => drawBox(ctx, hg.x, hg.z, hg.w, hg.d, hg.h, 0, '#9fb4bd', '#5d7683', shadeColour) });
  for (const t of TREES) {
    if (!near(t.x, t.z, 2400)) continue;
    items.push({ d: Math.hypot(t.x - f.x, t.z - f.z), fn: () => {
      const base = renderHeight(t.x, t.z);
      const p = project(t.x, base, t.z), top = project(t.x, base + t.s, t.z);
      if (!p || !top) return;
      const w = t.s * 0.42 * p.scale;
      if (w < 1) return;
      ctx.beginPath();
      ctx.moveTo(p.x - w, p.y); ctx.lineTo(top.x, top.y); ctx.lineTo(p.x + w, p.y);
      ctx.closePath();
      ctx.fillStyle = t.tone < 0.3 ? '#2f6b3c' : t.tone < 0.7 ? '#3d7d46' : '#57904e';
      ctx.fill();
    } });
  }
  for (const tb of TURBINES) {
    if (!near(tb.x, tb.z, 4200)) continue;
    items.push({ d: Math.hypot(tb.x - f.x, tb.z - f.z), fn: () => {
      const base = renderHeight(tb.x, tb.z);
      const b = project(tb.x, base, tb.z), hub = project(tb.x, base + 78, tb.z);
      if (!b || !hub) return;
      ctx.strokeStyle = '#e8edf0'; ctx.lineWidth = Math.max(1, 3.4 * hub.scale);
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(hub.x, hub.y); ctx.stroke();
      const r = 34 * hub.scale;
      ctx.lineWidth = Math.max(1, 2.2 * hub.scale);
      for (let i = 0; i < 3; i++) {
        const a = tb.phase + time * 1.5 + (i * Math.PI * 2) / 3;
        ctx.beginPath(); ctx.moveTo(hub.x, hub.y);
        ctx.lineTo(hub.x + Math.cos(a) * r, hub.y + Math.sin(a) * r); ctx.stroke();
      }
    } });
  }
  // Lighthouse on the point, red and white bands, lamp sweeping at dusk.
  if (near(LIGHTHOUSE.x, LIGHTHOUSE.z, 4200)) {
    items.push({ d: Math.hypot(LIGHTHOUSE.x - f.x, LIGHTHOUSE.z - f.z), fn: () => {
      const base = Math.max(2, terrainHeight(LIGHTHOUSE.x, LIGHTHOUSE.z));
      const bands = ['#f4f1ea', '#c8452c', '#f4f1ea', '#c8452c', '#f4f1ea'];
      let prev = project(LIGHTHOUSE.x, base, LIGHTHOUSE.z);
      if (!prev) return;
      bands.forEach((colour, i) => {
        const top = project(LIGHTHOUSE.x, base + (i + 1) * 9, LIGHTHOUSE.z);
        if (!top) return;
        const w0 = (7.5 - i * 0.7) * prev.scale, w1 = (6.8 - i * 0.7) * top.scale;
        poly(ctx, [
          { x: prev.x - w0, y: prev.y }, { x: prev.x + w0, y: prev.y },
          { x: top.x + w1, y: top.y }, { x: top.x - w1, y: top.y },
        ], colour);
        prev = top;
      });
      const lamp = project(LIGHTHOUSE.x, base + 48, LIGHTHOUSE.z);
      if (lamp) {
        ctx.beginPath(); ctx.arc(lamp.x, lamp.y, Math.max(2, 4.4 * lamp.scale), 0, 6.29);
        ctx.fillStyle = '#2e3438'; ctx.fill();
        if (pal.light < 0.95) {
          const sweep = Math.sin(time * 0.8) * 0.9;
          const g = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, 90 * lamp.scale + 30);
          g.addColorStop(0, 'rgba(255,230,160,0.75)'); g.addColorStop(1, 'rgba(255,230,160,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(lamp.x, lamp.y);
          ctx.arc(lamp.x, lamp.y, 90 * lamp.scale + 30, sweep - 0.16, sweep + 0.16);
          ctx.closePath(); ctx.fill();
        }
      }
    } });
  }
  items.sort((a, b) => b.d - a.d);
  for (const it of items) it.fn();
}

function drawRings(ctx, state, time) {
  const { flight: f, mission } = state;
  const rings = mission.rings;
  // Far rings first so the next ring draws on top.
  const order = rings.map((r, i) => ({ r, i, d: Math.hypot(r[0] - f.x, r[2] - f.z) }))
    .sort((a, b) => b.d - a.d);
  for (const { r, i } of order) {
    const done = i < f.ringsHit;
    const next = i === f.ringsHit;
    // Ring faces the incoming leg: normal along prev -> this.
    const prev = i === 0 ? [mission.start.x, mission.start.y, mission.start.z] : rings[i - 1];
    let nx = r[0] - prev[0], nz = r[2] - prev[2];
    const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    const right = { x: nz, z: -nx };
    const pts = [];
    for (let s = 0; s <= 30; s++) {
      const a = (s / 30) * Math.PI * 2;
      const px = r[0] + right.x * Math.cos(a) * WORLD.ringRadius;
      const pz = r[2] + right.z * Math.cos(a) * WORLD.ringRadius;
      const py = r[1] + Math.sin(a) * WORLD.ringRadius;
      pts.push(project(px, py, pz));
    }
    if (pts.some((p) => !p)) continue;
    const centre = project(r[0], r[1], r[2]);
    const pulse = next ? 1 + Math.sin(time * 4) * 0.14 : 1;
    ctx.beginPath();
    pts.forEach((p, s) => (s ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    const width = clamp(WORLD.ringRadius * centre.scale * 0.16, 1.6, 15) * pulse;
    ctx.strokeStyle = done ? 'rgba(90,220,170,0.35)' : next ? 'rgba(255,176,32,0.32)' : 'rgba(64,196,214,0.30)';
    ctx.lineWidth = width * 2.6;
    ctx.stroke();
    ctx.strokeStyle = done ? '#5adcaa' : next ? '#ffb020' : '#40c4d6';
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(1, width * 0.28);
    ctx.setLineDash([width * 1.6, width * 2.2]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (next && centre) {
      // Number badge at the top of the ring.
      const top = pts[7];
      ctx.beginPath(); ctx.arc(top.x, top.y, clamp(15 * centre.scale, 9, 20), 0, 6.29);
      ctx.fillStyle = '#ffb020'; ctx.fill();
      ctx.strokeStyle = '#fff7e0'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#3a2703';
      ctx.font = `800 ${clamp(17 * centre.scale, 11, 21)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), top.x, top.y + 1);
    }
  }
}

// --- The aeroplane, seen from the chase camera ------------------------------
function drawAircraft(ctx, f, time) {
  const cx = W / 2;
  const cy = H * 0.60 + Math.sin(time * 2.1) * (f.airborne ? 2.5 : 0.6)
    + (f.buffet > 0 ? (Math.random() - 0.5) * 7 * f.buffet : 0);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(f.roll * 0.48);
  const s = 1; // sprite units are pixels at 1280x720
  const cream = '#f6ecd8', crimson = '#c23b2e', teal = '#177e89', dark = '#33383e';

  // Propeller disc, translucent with two blurred blades.
  ctx.beginPath(); ctx.ellipse(0, -34 * s, 62 * s, 62 * s, 0, 0, 6.29);
  ctx.fillStyle = 'rgba(40,44,50,0.16)'; ctx.fill();
  ctx.strokeStyle = 'rgba(40,44,50,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i < 2; i++) {
    const a = f.propAngle + i * Math.PI;
    ctx.beginPath();
    ctx.moveTo(0, -34 * s);
    ctx.lineTo(Math.cos(a) * 58 * s, -34 * s + Math.sin(a) * 58 * s);
    ctx.strokeStyle = 'rgba(30,32,36,0.5)'; ctx.lineWidth = 7 * s; ctx.stroke();
  }

  // Main wing: tapered, cream with crimson tips and a teal cheatline.
  const wing = (side) => {
    ctx.beginPath();
    ctx.moveTo(side * 16 * s, -6 * s);
    ctx.lineTo(side * 196 * s, 16 * s);
    ctx.quadraticCurveTo(side * 208 * s, 20 * s, side * 204 * s, 30 * s);
    ctx.lineTo(side * 168 * s, 34 * s);
    ctx.lineTo(side * 18 * s, 22 * s);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -8 * s, 0, 36 * s);
    g.addColorStop(0, '#fff8e8'); g.addColorStop(1, '#e3d3ae');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(90,70,40,0.35)'; ctx.lineWidth = 1.4; ctx.stroke();
    // Crimson tip.
    ctx.beginPath();
    ctx.moveTo(side * 168 * s, 12 * s);
    ctx.lineTo(side * 196 * s, 16 * s);
    ctx.quadraticCurveTo(side * 208 * s, 20 * s, side * 204 * s, 30 * s);
    ctx.lineTo(side * 168 * s, 34 * s);
    ctx.closePath(); ctx.fillStyle = crimson; ctx.fill();
    // Aileron hinge line.
    ctx.beginPath();
    ctx.moveTo(side * 96 * s, 8 * s); ctx.lineTo(side * 166 * s, 15 * s);
    ctx.strokeStyle = 'rgba(90,70,40,0.4)'; ctx.lineWidth = 1.2; ctx.stroke();
  };
  wing(-1); wing(1);
  // Registration on the right wing.
  ctx.save();
  ctx.translate(96 * s, 22 * s); ctx.rotate(0.045);
  ctx.fillStyle = 'rgba(51,56,62,0.75)';
  ctx.font = `800 ${17 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('GH-36', 0, 0);
  ctx.restore();

  // Fuselage: rounded body tapering to the tail cone toward the camera.
  const body = ctx.createLinearGradient(-30 * s, 0, 30 * s, 0);
  body.addColorStop(0, '#d9c69c'); body.addColorStop(0.38, cream);
  body.addColorStop(0.62, '#fffaf0'); body.addColorStop(1, '#cbb489');
  ctx.beginPath();
  ctx.moveTo(0, -52 * s);
  ctx.bezierCurveTo(24 * s, -50 * s, 30 * s, -22 * s, 27 * s, 6 * s);
  ctx.bezierCurveTo(24 * s, 34 * s, 14 * s, 58 * s, 0, 64 * s);
  ctx.bezierCurveTo(-14 * s, 58 * s, -24 * s, 34 * s, -27 * s, 6 * s);
  ctx.bezierCurveTo(-30 * s, -22 * s, -24 * s, -50 * s, 0, -52 * s);
  ctx.fillStyle = cream; ctx.fill();
  ctx.strokeStyle = 'rgba(90,70,40,0.4)'; ctx.lineWidth = 1.4; ctx.stroke();
  // Teal cheatline stripes down each flank.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 27 * s, -2 * s);
    ctx.bezierCurveTo(side * 26 * s, 24 * s, side * 18 * s, 46 * s, side * 7 * s, 58 * s);
    ctx.strokeStyle = teal; ctx.lineWidth = 5 * s; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * 27 * s, 6 * s);
    ctx.bezierCurveTo(side * 25 * s, 30 * s, side * 16 * s, 50 * s, side * 6 * s, 60 * s);
    ctx.strokeStyle = crimson; ctx.lineWidth = 2.6 * s; ctx.stroke();
  }
  // Canopy glass with a sky reflection streak.
  const glass = ctx.createLinearGradient(0, -46 * s, 0, -4 * s);
  glass.addColorStop(0, '#bfe6f5'); glass.addColorStop(0.5, '#5d93ad'); glass.addColorStop(1, '#2e4d63');
  ctx.beginPath();
  ctx.moveTo(0, -48 * s);
  ctx.bezierCurveTo(15 * s, -47 * s, 19 * s, -30 * s, 17 * s, -12 * s);
  ctx.bezierCurveTo(15 * s, -2 * s, 8 * s, 3 * s, 0, 3 * s);
  ctx.bezierCurveTo(-8 * s, 3 * s, -15 * s, -2 * s, -17 * s, -12 * s);
  ctx.bezierCurveTo(-19 * s, -30 * s, -15 * s, -47 * s, 0, -48 * s);
  ctx.fillStyle = glass; ctx.fill();
  ctx.strokeStyle = dark; ctx.lineWidth = 2 * s; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-9 * s, -42 * s);
  ctx.quadraticCurveTo(-13 * s, -26 * s, -10 * s, -12 * s);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3.4 * s; ctx.stroke();
  // Spinner.
  ctx.beginPath(); ctx.arc(0, -34 * s, 8 * s, 0, 6.29);
  ctx.fillStyle = crimson; ctx.fill();
  ctx.beginPath(); ctx.arc(-2.5 * s, -37 * s, 2.6 * s, 0, 6.29);
  ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();

  // Tail: fin rising toward camera, stabiliser with crimson tips.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 8 * s, 52 * s);
    ctx.lineTo(side * 74 * s, 66 * s);
    ctx.lineTo(side * 72 * s, 76 * s);
    ctx.lineTo(side * 10 * s, 66 * s);
    ctx.closePath();
    ctx.fillStyle = '#efe0c0'; ctx.fill();
    ctx.strokeStyle = 'rgba(90,70,40,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * 56 * s, 62 * s); ctx.lineTo(side * 74 * s, 66 * s);
    ctx.lineTo(side * 72 * s, 76 * s); ctx.lineTo(side * 56 * s, 72 * s);
    ctx.closePath(); ctx.fillStyle = crimson; ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(-3.5 * s, 66 * s);
  ctx.lineTo(-3.5 * s, 26 * s);
  ctx.quadraticCurveTo(0, 16 * s, 3.5 * s, 26 * s);
  ctx.lineTo(3.5 * s, 66 * s);
  ctx.closePath(); ctx.fillStyle = crimson; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 34 * s, 3.4 * s, 0, 6.29);
  ctx.fillStyle = '#ffd98a'; ctx.fill();

  // Landing gear: legs and spatted wheels, folding with gearAnim.
  if (f.gearAnim > 0.03) {
    const drop = f.gearAnim;
    for (const side of [-1, 1]) {
      const wx = side * 52 * s, wy = (44 + 30 * drop) * s;
      ctx.beginPath();
      ctx.moveTo(side * 26 * s, 30 * s); ctx.lineTo(wx, wy - 8 * s);
      ctx.strokeStyle = '#8a929a'; ctx.lineWidth = 5 * s; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(wx, wy, 10 * s, 13 * s, 0, 0, 6.29);
      ctx.fillStyle = dark; ctx.fill();
      ctx.beginPath(); ctx.ellipse(wx, wy, 4.6 * s, 6 * s, 0, 0, 6.29);
      ctx.fillStyle = '#c8ced4'; ctx.fill();
      // Wheel spat in crimson.
      ctx.beginPath(); ctx.ellipse(wx, wy - 7 * s, 10.5 * s, 7 * s, 0, Math.PI, 0);
      ctx.fillStyle = crimson; ctx.fill();
    }
    const ny = (40 + 26 * drop) * s;
    ctx.beginPath(); ctx.moveTo(0, 26 * s); ctx.lineTo(0, ny - 6 * s);
    ctx.strokeStyle = '#8a929a'; ctx.lineWidth = 4.4 * s; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, ny, 7.5 * s, 10 * s, 0, 0, 6.29);
    ctx.fillStyle = dark; ctx.fill();
  }

  // Navigation lights: red port, green starboard, white strobe blink.
  const blink = (time % 1.2) < 0.09;
  const light = (x, y, colour, r) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.4);
    g.addColorStop(0, colour); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 3.4, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fillStyle = colour; ctx.fill();
  };
  light(-203 * s, 24 * s, '#ff4b3e', 4 * s);
  light(203 * s, 24 * s, '#3ee06f', 4 * s);
  if (blink) light(0, 68 * s, '#ffffff', 4.4 * s);
  ctx.restore();
}

// --- Cockpit: lit gauges, yoke, throttle quadrant, windshield frame --------
function drawCockpit(ctx, f, time) {
  // Nose and prop disc ahead.
  ctx.beginPath(); ctx.ellipse(W / 2, H * 0.52, 120, 120, 0, 0, 6.29);
  ctx.fillStyle = 'rgba(40,44,50,0.13)'; ctx.fill();
  ctx.strokeStyle = 'rgba(40,44,50,0.3)'; ctx.lineWidth = 2; ctx.stroke();
  const nose = ctx.createLinearGradient(W / 2 - 90, 0, W / 2 + 90, 0);
  nose.addColorStop(0, '#c9b183'); nose.addColorStop(0.5, '#f6ecd8'); nose.addColorStop(1, '#b39d6f');
  ctx.beginPath();
  ctx.moveTo(W / 2 - 88, H * 0.66);
  ctx.quadraticCurveTo(W / 2, H * 0.47, W / 2 + 88, H * 0.66);
  ctx.lineTo(W / 2 + 70, H * 0.72); ctx.lineTo(W / 2 - 70, H * 0.72);
  ctx.closePath(); ctx.fillStyle = nose; ctx.fill();

  // Panel.
  const panelY = H * 0.665;
  const panel = ctx.createLinearGradient(0, panelY, 0, H);
  panel.addColorStop(0, '#2c3138'); panel.addColorStop(1, '#171b20');
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, panelY + 46);
  ctx.quadraticCurveTo(W / 2, panelY - 34, W, panelY + 46);
  ctx.lineTo(W, H); ctx.closePath();
  ctx.fillStyle = panel; ctx.fill();
  ctx.strokeStyle = 'rgba(255,200,120,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  // Glareshield lip.
  ctx.beginPath();
  ctx.moveTo(0, panelY + 46);
  ctx.quadraticCurveTo(W / 2, panelY - 34, W, panelY + 46);
  ctx.lineTo(W, panelY + 58);
  ctx.quadraticCurveTo(W / 2, panelY - 20, 0, panelY + 58);
  ctx.closePath(); ctx.fillStyle = '#101317'; ctx.fill();

  const gauge = (x, y, r, label, value, min, max, unit, redFrom) => {
    const glow = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 1.5);
    glow.addColorStop(0, 'rgba(255,190,90,0.20)'); glow.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, r * 1.5, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29);
    ctx.fillStyle = '#0d1013'; ctx.fill();
    ctx.strokeStyle = '#565e66'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,214,150,0.9)'; ctx.lineWidth = 1.6; ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      const v = min + (i / 10) * (max - min);
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
      ctx.lineTo(x + Math.cos(a) * r * 0.93, y + Math.sin(a) * r * 0.93);
      ctx.strokeStyle = redFrom !== undefined && v >= redFrom ? '#ff5a4a' : '#e8e2d2';
      ctx.lineWidth = i % 5 === 0 ? 2.6 : 1.4; ctx.stroke();
    }
    const a = Math.PI * 0.75 + clamp((value - min) / (max - min), 0, 1) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(a) * r * 0.18, y - Math.sin(a) * r * 0.18);
    ctx.lineTo(x + Math.cos(a) * r * 0.82, y + Math.sin(a) * r * 0.82);
    ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 3.4; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.11, 0, 6.29);
    ctx.fillStyle = '#d8dde2'; ctx.fill();
    ctx.fillStyle = '#cfd6dc';
    ctx.font = `700 ${r * 0.3}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y + r * 0.52);
    ctx.fillStyle = '#ffd98a';
    ctx.font = `800 ${r * 0.34}px system-ui, sans-serif`;
    ctx.fillText(unit, x, y - r * 0.34);
  };

  const gy = panelY + 108;
  gauge(W / 2 - 330, gy, 62, 'AIRSPEED', knots(f.speed), 0, 180, `${Math.round(knots(f.speed))} kt`, 150);
  // Attitude indicator with a moving horizon ball.
  (() => {
    const x = W / 2 - 165, y = gy, r = 62;
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.clip();
    ctx.translate(x, y); ctx.rotate(-f.roll);
    const off = f.pitch * r * 1.5;
    ctx.fillStyle = '#3f7fbf'; ctx.fillRect(-r * 1.4, -r * 1.4 + off, r * 2.8, r * 1.4);
    ctx.fillStyle = '#8a6238'; ctx.fillRect(-r * 1.4, off, r * 2.8, r * 1.4);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-r * 1.4, off - 1.4, r * 2.8, 2.8);
    ctx.restore();
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29);
    ctx.strokeStyle = '#565e66'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 34, y); ctx.lineTo(x - 10, y); ctx.lineTo(x, y + 8);
    ctx.lineTo(x + 10, y); ctx.lineTo(x + 34, y); ctx.stroke();
    ctx.fillStyle = '#cfd6dc'; ctx.font = '700 17px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('ATTITUDE', x, y + r * 0.62);
  })();
  gauge(W / 2, gy, 62, 'ALTITUDE', feet(f.y), 0, 4000, `${Math.round(feet(f.y))} ft`);
  gauge(W / 2 + 165, gy, 62, 'HEADING', headingDeg(f.heading), 0, 360, `${String(Math.round(headingDeg(f.heading))).padStart(3, '0')}°`);
  gauge(W / 2 + 330, gy, 62, 'VERT SPEED', f.vs * 197, -1500, 1500, `${Math.round(f.vs * 197)} fpm`);

  // Annunciators: gear greens, stall red.
  const lamp = (x, y, label, on, colour) => {
    ctx.beginPath();
    ctx.roundRect(x - 44, y - 15, 88, 30, 6);
    ctx.fillStyle = on ? colour : '#22262c'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = on ? '#10130a' : '#6a727c';
    ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(label, x, y + 5);
  };
  lamp(W / 2 - 330, gy + 96, f.gear ? 'GEAR ▼' : 'GEAR ▲', f.gear, '#3ee06f');
  lamp(W / 2 - 165, gy + 96, 'STALL', f.stall > 0.3 && (time % 0.6) < 0.4, '#ff4b3e');
  lamp(W / 2, gy + 96, 'FLAPS UP', false, '#ffb020');
  // Throttle quadrant.
  const tx = W / 2 + 300, ty = gy + 62;
  ctx.fillStyle = '#101317';
  ctx.beginPath(); ctx.roundRect(tx - 16, ty, 120, 26, 8); ctx.fill();
  ctx.fillStyle = '#ffb020';
  ctx.beginPath(); ctx.roundRect(tx - 12, ty + 5, 112 * f.throttle, 16, 6); ctx.fill();
  ctx.fillStyle = '#cfd6dc'; ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.fillText(`THROTTLE ${Math.round(f.throttle * 100)}%`, tx - 14, ty - 8);

  // Yoke, turning with roll.
  ctx.save();
  ctx.translate(W / 2 - 470, H - 26);
  ctx.rotate(f.roll * 0.7);
  ctx.strokeStyle = '#454c54'; ctx.lineWidth = 13;
  ctx.beginPath(); ctx.arc(0, 0, 58, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, 62); ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.translate(W / 2 + 470, H - 26);
  ctx.rotate(f.roll * 0.7);
  ctx.strokeStyle = '#454c54'; ctx.lineWidth = 13;
  ctx.beginPath(); ctx.arc(0, 0, 58, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, 62); ctx.stroke();
  ctx.restore();

  // Windshield pillars and centre post.
  ctx.fillStyle = 'rgba(16,19,23,0.92)';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(120, 0); ctx.lineTo(210, panelY + 40); ctx.lineTo(0, panelY + 90);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, 0); ctx.lineTo(W - 120, 0); ctx.lineTo(W - 210, panelY + 40); ctx.lineTo(W, panelY + 90);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(W / 2 - 7, 0, 14, 74);
  // Compass ball on the glareshield.
  ctx.beginPath(); ctx.arc(W / 2, panelY - 6, 27, 0, 6.29);
  ctx.fillStyle = '#0d1013'; ctx.fill();
  ctx.strokeStyle = '#565e66'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = '#ffd98a'; ctx.font = '800 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', W / 2, panelY + 1);
}

function drawVignette(ctx) {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(10,14,24,0.34)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

// --- HUD --------------------------------------------------------------------
function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(10,16,26,0.58)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.4)'; ctx.lineWidth = 1.4; ctx.stroke();
}

export function drawHud(ctx, state) {
  const { flight: f, mission, time } = state;
  const hdg = headingDeg(f.heading);
  ctx.textBaseline = 'middle';

  // Compass tape, top centre.
  panel(ctx, W / 2 - 230, 14, 460, 52);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(W / 2 - 222, 18, 444, 44, 9); ctx.clip();
  ctx.font = '800 19px system-ui, sans-serif'; ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const x = W / 2 + (d - (hdg - Math.round(hdg / 5) * 5)) * 3.6;
    if (deg % 30 === 0) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg] || String(deg / 10).padStart(2, '0');
      ctx.fillStyle = deg === 0 ? '#ffb020' : '#eef3f7';
      ctx.fillText(label, x, 36);
      ctx.fillRect(x - 1, 48, 2, 9);
    } else if (deg % 10 === 0) {
      ctx.fillStyle = 'rgba(238,243,247,0.75)';
      ctx.fillRect(x - 1, 48, 2, 7);
    }
  }
  // Next-ring bearing bug on the tape.
  const target = mission.rings[f.ringsHit];
  if (target) {
    const bearing = headingDeg(Math.atan2(target[0] - f.x, target[2] - f.z));
    let rel = ((bearing - hdg + 540) % 360) - 180;
    rel = clamp(rel, -58, 58);
    const x = W / 2 + rel * 3.6;
    ctx.beginPath();
    ctx.moveTo(x, 60); ctx.lineTo(x - 7, 50); ctx.lineTo(x + 7, 50);
    ctx.closePath(); ctx.fillStyle = '#ffb020'; ctx.fill();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(W / 2, 66); ctx.lineTo(W / 2 - 8, 54); ctx.lineTo(W / 2 + 8, 54);
  ctx.closePath(); ctx.fillStyle = '#ffd98a'; ctx.fill();
  panel(ctx, W / 2 - 44, 70, 88, 30, 8);
  ctx.fillStyle = '#ffd98a'; ctx.font = '800 19px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`${String(Math.round(hdg) % 360).padStart(3, '0')}°`, W / 2, 86);

  // Speed tape, left.
  const spd = knots(f.speed);
  panel(ctx, 18, H / 2 - 150, 92, 300);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(22, H / 2 - 146, 84, 292, 9); ctx.clip();
  ctx.font = '700 16px system-ui, sans-serif'; ctx.textAlign = 'right';
  for (let v = Math.floor((spd - 60) / 10) * 10; v < spd + 70; v += 10) {
    if (v < 0) continue;
    const y = H / 2 + (spd - v) * 2.3;
    ctx.fillStyle = v < knots(WORLD.stallSpeed) + 8 ? '#ff8a7a' : '#eef3f7';
    ctx.fillText(String(v), 82, y);
    ctx.fillRect(88, y - 1, 12, 2);
  }
  ctx.restore();
  panel(ctx, 12, H / 2 - 24, 104, 48, 9);
  ctx.fillStyle = '#ffd98a'; ctx.font = '800 27px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(spd)), 64, H / 2 - 3);
  ctx.fillStyle = '#b9c6d2'; ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('KNOTS', 64, H / 2 + 15);

  // Altitude tape, right, with vertical speed.
  const alt = feet(f.y);
  panel(ctx, W - 110, H / 2 - 150, 92, 300);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(W - 106, H / 2 - 146, 84, 292, 9); ctx.clip();
  ctx.font = '700 16px system-ui, sans-serif'; ctx.textAlign = 'left';
  for (let v = Math.floor((alt - 600) / 100) * 100; v < alt + 700; v += 100) {
    if (v < 0) continue;
    const y = H / 2 + (alt - v) * 0.23;
    ctx.fillStyle = '#eef3f7';
    ctx.fillText(String(v), W - 74, y);
    ctx.fillRect(W - 98, y - 1, 12, 2);
  }
  ctx.restore();
  panel(ctx, W - 116, H / 2 - 24, 104, 48, 9);
  ctx.fillStyle = '#ffd98a'; ctx.font = '800 25px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(alt)), W - 64, H / 2 - 3);
  ctx.fillStyle = '#b9c6d2'; ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('FEET', W - 64, H / 2 + 15);
  const vsFpm = Math.round(f.vs * 197);
  ctx.fillStyle = vsFpm >= 0 ? '#8fe3ae' : '#ffb59a';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText(`${vsFpm >= 0 ? '▲' : '▼'} ${Math.abs(vsFpm)} fpm`, W - 64, H / 2 + 168);

  // Mission card, top left.
  panel(ctx, 18, 14, 252, 86);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd98a'; ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillText(mission.name.toUpperCase(), 34, 38);
  ctx.fillStyle = '#eef3f7'; ctx.font = '700 16px system-ui, sans-serif';
  const mm = String(Math.floor(f.elapsed / 60)).padStart(2, '0');
  const ss = String(Math.floor(f.elapsed % 60)).padStart(2, '0');
  ctx.fillText(`Rings ${f.ringsHit}/${mission.rings.length}    ${mm}:${ss}`, 34, 64);
  ctx.fillStyle = '#b9c6d2'; ctx.font = '600 13.5px system-ui, sans-serif';
  ctx.fillText(`Wind ${mission.wind.from}° at ${Math.round(f.windKnots || mission.wind.knots)} kt`, 34, 86);

  // Objective pill, bottom centre, with a bearing arrow to the next ring.
  // In the cockpit the panel already carries throttle and gear, so the pill
  // and throttle card step aside for the gauges.
  if (state.view !== 'cockpit') {
  panel(ctx, W / 2 - 250, H - 64, 500, 48, 24);
  ctx.font = '800 19px system-ui, sans-serif'; ctx.textAlign = 'center';
  if (target) {
    const dist = Math.hypot(target[0] - f.x, target[1] - f.y, target[2] - f.z);
    const bearing = Math.atan2(target[0] - f.x, target[2] - f.z);
    const rel = wrapAngle(bearing - f.heading);
    ctx.save();
    ctx.translate(W / 2 - 208, H - 40);
    ctx.rotate(rel);
    ctx.beginPath();
    ctx.moveTo(0, -13); ctx.lineTo(9, 9); ctx.lineTo(0, 4); ctx.lineTo(-9, 9);
    ctx.closePath(); ctx.fillStyle = '#ffb020'; ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#fff3d8';
    ctx.fillText(`RING ${f.ringsHit + 1} OF ${mission.rings.length} · ${dist >= 1000 ? (dist / 1000).toFixed(1) + ' km' : Math.round(dist) + ' m'}`, W / 2 + 16, H - 39);
  } else {
    ctx.fillStyle = '#8fe3ae';
    ctx.fillText('ALL RINGS CLEAR — LAND ON RUNWAY 36', W / 2, H - 39);
  }

  // Throttle and gear, bottom left.
  panel(ctx, 18, H - 118, 216, 102);
  ctx.textAlign = 'left'; ctx.fillStyle = '#b9c6d2';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('THROTTLE', 34, H - 96);
  ctx.fillStyle = '#222a34';
  ctx.beginPath(); ctx.roundRect(34, H - 86, 184, 16, 8); ctx.fill();
  const tg = ctx.createLinearGradient(34, 0, 218, 0);
  tg.addColorStop(0, '#3ee06f'); tg.addColorStop(0.75, '#ffb020'); tg.addColorStop(1, '#ff5a4a');
  ctx.fillStyle = tg;
  ctx.beginPath(); ctx.roundRect(34, H - 86, 184 * f.throttle, 16, 8); ctx.fill();
  ctx.fillStyle = '#ffd98a'; ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText(`${Math.round(f.throttle * 100)}%`, 34, H - 52);
  ctx.fillStyle = f.gear ? '#3ee06f' : '#8a97a3';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText(f.gear ? 'GEAR DOWN ▼' : 'GEAR UP ▲', 104, H - 52);
  ctx.fillStyle = '#b9c6d2'; ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillText('C cockpit · G gear · drag to steer', 34, H - 30);
  }

  drawMinimap(ctx, state);

  // Stall warning.
  if (f.stall > 0.3 && (time % 0.7) < 0.48) {
    panel(ctx, W / 2 - 130, 128, 260, 54, 12);
    ctx.fillStyle = '#ff5a4a'; ctx.font = '900 32px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ STALL', W / 2, 156);
  }
  // Transient message (ring cleared, gear, hints).
  if (state.message && time < state.messageUntil) {
    ctx.font = '800 25px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,16,26,0.55)';
    const w = ctx.measureText(state.message).width + 44;
    panel(ctx, W / 2 - w / 2, 196, w, 46, 23);
    ctx.fillStyle = '#fff3d8';
    ctx.fillText(state.message, W / 2, 220);
  }
}

function drawMinimap(ctx, state) {
  const { flight: f, mission } = state;
  const cx = W - 104, cy = H - 104, r = 82;
  ctx.beginPath(); ctx.arc(cx, cy, r + 5, 0, 6.29);
  ctx.fillStyle = 'rgba(10,16,26,0.62)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();
  const scale = r / 2400;
  const mx = (x) => cx + (x - f.x) * scale;
  const mz = (z) => cy - (z - f.z) * scale;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.clip();
  ctx.fillStyle = 'rgba(96,140,80,0.55)';
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.beginPath();
  ctx.moveTo(cx - r, cy - r);
  for (let z = f.z + 2400; z >= f.z - 2400; z -= 160) ctx.lineTo(mx(shoreX(z)), mz(z));
  ctx.lineTo(cx - r, cy + r);
  ctx.closePath(); ctx.fillStyle = 'rgba(38,110,150,0.9)'; ctx.fill();
  // Town blob and runway.
  ctx.beginPath(); ctx.arc(mx(-620), mz(420), 11, 0, 6.29);
  ctx.fillStyle = 'rgba(240,220,180,0.9)'; ctx.fill();
  ctx.strokeStyle = '#f2f4f6'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(mx(0), mz(-WORLD.runwayHalfLength));
  ctx.lineTo(mx(0), mz(WORLD.runwayHalfLength)); ctx.stroke();
  ctx.fillStyle = '#ffd98a'; ctx.font = '800 11px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.fillText('36', mx(0) + 5, mz(-WORLD.runwayHalfLength) + 4);
  // Rings.
  mission.rings.forEach((ring, i) => {
    ctx.beginPath(); ctx.arc(mx(ring[0]), mz(ring[2]), i === f.ringsHit ? 6 : 4, 0, 6.29);
    ctx.fillStyle = i < f.ringsHit ? '#5adcaa' : i === f.ringsHit ? '#ffb020' : '#40c4d6';
    ctx.fill();
  });
  // Aircraft triangle, rotated to heading (map is north-up).
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(f.heading);
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.strokeStyle = '#c23b2e'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#ffd98a'; ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.fillText('N', cx, cy - r + 13);
  ctx.restore();
}

// --- Overlays ---------------------------------------------------------------
export function drawTitle(ctx, missions, selected, time) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(16,24,44,0.18)');
  g.addColorStop(0.62, 'rgba(16,24,44,0.42)');
  g.addColorStop(1, 'rgba(10,14,26,0.78)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,217,138,0.95)';
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillText('✈  A LITTLE AEROPLANE OVER A GOLDEN COAST  ✈', W / 2, 74);
  ctx.font = '900 92px Georgia, "Times New Roman", serif';
  ctx.fillStyle = 'rgba(60,30,8,0.55)';
  ctx.fillText('Golden Hour Flight', W / 2 + 3, 141);
  const tg = ctx.createLinearGradient(0, 96, 0, 186);
  tg.addColorStop(0, '#fff6dd'); tg.addColorStop(0.55, '#ffd98a'); tg.addColorStop(1, '#f09a3e');
  ctx.fillStyle = tg;
  ctx.fillText('Golden Hour Flight', W / 2, 138);
  ctx.font = '600 21px system-ui, sans-serif';
  ctx.fillStyle = '#f3ead6';
  ctx.fillText('Thread the rings, mind the stall, and grease the landing on runway 36.', W / 2, 198);

  missions.forEach((m, i) => {
    const x = W / 2 - 480 + i * 330, y = 436, w = 300, h = 190;
    const sel = i === selected;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 16);
    ctx.fillStyle = sel ? 'rgba(255,176,32,0.92)' : 'rgba(12,20,34,0.72)';
    ctx.fill();
    ctx.strokeStyle = sel ? '#fff3d8' : 'rgba(255,217,138,0.5)';
    ctx.lineWidth = sel ? 3 : 1.6; ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = sel ? '#3a2703' : '#ffd98a';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillText(`MISSION ${i + 1} · ${m.time.toUpperCase()} · WIND ${m.wind.knots} KT`, x + 20, y + 30);
    ctx.font = '900 29px Georgia, serif';
    ctx.fillStyle = sel ? '#2c1c02' : '#fff6dd';
    ctx.fillText(m.name, x + 20, y + 64);
    ctx.font = '600 15.5px system-ui, sans-serif';
    ctx.fillStyle = sel ? '#4d3606' : '#d9e2ea';
    wrapText(ctx, m.brief, x + 20, y + 96, w - 40, 21);
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillStyle = sel ? '#7a4d00' : '#ffb020';
    ctx.fillText(`${m.rings.length} RINGS · PRESS ${i + 1}`, x + 20, y + h - 22);
  });

  const pulse = 0.75 + Math.sin(time * 3.2) * 0.25;
  ctx.textAlign = 'center';
  ctx.fillStyle = `rgba(255,243,216,${pulse})`;
  ctx.font = '800 23px system-ui, sans-serif';
  ctx.fillText('Press ENTER or click to fly', W / 2, 652);
  ctx.fillStyle = 'rgba(217,226,234,0.92)';
  ctx.font = '600 16.5px system-ui, sans-serif';
  ctx.fillText('W/S or ↑/↓ pitch · A/D or ←/→ bank · Shift/Ctrl or wheel throttle · G gear · C cockpit · drag mouse to steer', W / 2, 686);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy); line = word; yy += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
}

export function drawComplete(ctx, state, score) {
  const { flight: f, mission } = state;
  ctx.fillStyle = 'rgba(10,14,26,0.45)';
  ctx.fillRect(0, 0, W, H);
  const w = 560, h = f.crashed ? 330 : 452, x = W / 2 - w / 2, y = H / 2 - h / 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 22);
  ctx.fillStyle = 'rgba(14,22,38,0.93)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.65)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (f.crashed) {
    ctx.font = '900 44px Georgia, serif'; ctx.fillStyle = '#ffb59a';
    ctx.fillText('Bent, not broken', W / 2, y + 62);
    ctx.font = '600 19px system-ui, sans-serif'; ctx.fillStyle = '#e8eef4';
    wrapTextCentred(ctx, f.crashed, W / 2, y + 122, w - 90, 27);
    ctx.font = '700 18px system-ui, sans-serif'; ctx.fillStyle = '#ffd98a';
    ctx.fillText(`Rings ${score.rings}/${score.ringTotal} · Score ${score.total}`, W / 2, y + 216);
    ctx.font = '800 20px system-ui, sans-serif'; ctx.fillStyle = '#fff3d8';
    ctx.fillText('Press R to fly it again · Esc for missions', W / 2, y + h - 44);
    return;
  }
  ctx.font = '800 17px system-ui, sans-serif'; ctx.fillStyle = '#ffd98a';
  ctx.fillText(`${mission.name.toUpperCase()} · TOUCHDOWN`, W / 2, y + 42);
  // Grade medallion.
  const gx = W / 2, gy = y + 118;
  const gg = ctx.createRadialGradient(gx - 12, gy - 14, 8, gx, gy, 56);
  gg.addColorStop(0, '#fff6dd'); gg.addColorStop(0.6, '#ffb020'); gg.addColorStop(1, '#d97c16');
  ctx.beginPath(); ctx.arc(gx, gy, 52, 0, 6.29);
  ctx.fillStyle = gg; ctx.fill();
  ctx.strokeStyle = '#fff3d8'; ctx.lineWidth = 3; ctx.stroke();
  ctx.font = '900 58px Georgia, serif'; ctx.fillStyle = '#3a2703';
  ctx.fillText(score.grade, gx, gy + 3);
  const t = f.touchdown;
  const rows = [
    [`Rings threaded`, `${score.rings}/${score.ringTotal}`, `+${score.ringPoints}`],
    [`Landing ${score.grade} — sink ${t.sink.toFixed(1)} m/s, ${t.centreline.toFixed(1)} m off centre`, '', `+${score.landing}`],
    [`Touchdown ${Math.round(t.speedKnots)} kt · ${t.zone}${t.onRunway ? '' : ' · off runway'}`, '', ''],
    [`Time ${Math.floor(score.time / 60)}:${String(Math.floor(score.time % 60)).padStart(2, '0')} (par ${Math.floor(mission.par / 60)}:${String(mission.par % 60).padStart(2, '0')})`, '', `+${score.timeBonus}`],
  ];
  if (score.stallPenalty) rows.push(['Stall time', '', `−${score.stallPenalty}`]);
  ctx.font = '600 18.5px system-ui, sans-serif';
  rows.forEach((row, i) => {
    const ry = y + 212 + i * 36;
    ctx.textAlign = 'left'; ctx.fillStyle = '#e8eef4';
    ctx.fillText(row[0] + (row[1] ? '  ' + row[1] : ''), x + 44, ry);
    ctx.textAlign = 'right'; ctx.fillStyle = '#ffd98a'; ctx.font = '800 18.5px system-ui, sans-serif';
    ctx.fillText(row[2], x + w - 44, ry);
    ctx.font = '600 18.5px system-ui, sans-serif';
  });
  const totalY = y + 212 + rows.length * 36 + 8;
  ctx.strokeStyle = 'rgba(255,217,138,0.4)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(x + 44, totalY - 20); ctx.lineTo(x + w - 44, totalY - 20); ctx.stroke();
  ctx.textAlign = 'left'; ctx.font = '900 26px system-ui, sans-serif'; ctx.fillStyle = '#fff6dd';
  ctx.fillText('TOTAL', x + 44, totalY + 12);
  ctx.textAlign = 'right'; ctx.fillStyle = '#ffb020';
  ctx.fillText(String(score.total), x + w - 44, totalY + 12);
  ctx.textAlign = 'center'; ctx.font = '800 19px system-ui, sans-serif'; ctx.fillStyle = '#fff3d8';
  ctx.fillText('Press R to fly again · 1/2/3 next mission · Esc menu', W / 2, y + h - 34);
}

function wrapTextCentred(ctx, text, cx, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, cx, yy); line = word; yy += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, cx, yy);
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(10,14,26,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 54px Georgia, serif'; ctx.fillStyle = '#fff6dd';
  ctx.fillText('Paused', W / 2, H / 2 - 30);
  ctx.font = '700 20px system-ui, sans-serif'; ctx.fillStyle = '#ffd98a';
  ctx.fillText('P to resume · R restart · Esc missions', W / 2, H / 2 + 26);
}
