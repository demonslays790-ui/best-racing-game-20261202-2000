// Everything the eye sees: the sunset-coast world, the circuit, the cars
// and the HUD. The camera follows the player; the minimap always shows the
// whole loop. All art is drawn in code — no images, no assets.
import { CAMERA, CAR, KMH_PER_PX, RACER_COUNT, TOTAL_LAPS, WORLD } from './config.js';
import { SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_RACE, SCREEN_TITLE } from './world.js';

function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas, random) {
  const ctx = canvas.getContext('2d');
  let bg = null;
  let trees = [];
  let tyreStacks = [];
  let viewW = 0;
  let viewH = 0;

  function resize() {
    viewW = canvas.clientWidth || window.innerWidth;
    viewH = canvas.clientHeight || window.innerHeight;
    if (canvas.width !== viewW || canvas.height !== viewH) {
      canvas.width = viewW;
      canvas.height = viewH;
    }
  }

  // The world backdrop, painted once: dusk grass, the coast sea along the
  // bottom, a sand strip, and mottled patches so the grass is not flat.
  function paintBackground(world) {
    const t = world.track;
    bg = document.createElement('canvas');
    bg.width = WORLD.width;
    bg.height = WORLD.height;
    const b = bg.getContext('2d');
    const grass = b.createLinearGradient(0, 0, 0, WORLD.height);
    grass.addColorStop(0, '#4d7a3a');
    grass.addColorStop(0.6, '#5d8a42');
    grass.addColorStop(1, '#6b9a4e');
    b.fillStyle = grass;
    b.fillRect(0, 0, WORLD.width, WORLD.height);
    // Mottled grass patches.
    for (let i = 0; i < 900; i += 1) {
      const x = random.next() * WORLD.width;
      const y = random.next() * WORLD.height;
      const r = 12 + random.next() * 46;
      b.fillStyle = random.next() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,220,0.04)';
      b.beginPath();
      b.arc(x, y, r, 0, Math.PI * 2);
      b.fill();
    }
    // The sea along the bottom, with a sand strip above it.
    b.fillStyle = '#e8c98a';
    b.fillRect(0, 1960, WORLD.width, 70);
    const sea = b.createLinearGradient(0, 2030, 0, WORLD.height);
    sea.addColorStop(0, '#2f7f8f');
    sea.addColorStop(1, '#1d5a74');
    b.fillStyle = sea;
    b.fillRect(0, 2030, WORLD.width, WORLD.height - 2030);
    b.strokeStyle = 'rgba(255,255,255,0.35)';
    b.lineWidth = 3;
    for (let i = 0; i < 14; i += 1) {
      const y = 2060 + i * 24;
      b.beginPath();
      for (let x = 0; x <= WORLD.width; x += 90) {
        const yy = y + Math.sin(x / 140 + i) * 5;
        if (x === 0) b.moveTo(x, yy);
        else b.lineTo(x, yy);
      }
      b.stroke();
    }
    // Trees and tyre stacks, kept off the asphalt.
    const nearTrack = (x, y, margin) => {
      for (let i = 0; i < t.count; i += 7) {
        const p = t.points[i];
        const dx = p[0] - x;
        const dy = p[1] - y;
        if (dx * dx + dy * dy < margin * margin) return true;
      }
      return false;
    };
    trees = [];
    for (let i = 0; i < 220; i += 1) {
      const x = 60 + random.next() * (WORLD.width - 120);
      const y = 60 + random.next() * (WORLD.height - 260);
      if (!nearTrack(x, y, t.halfWidth + 95)) trees.push({ x, y, r: 13 + random.next() * 12 });
    }
    tyreStacks = [];
    for (let i = 0; i < t.count; i += 1) {
      const bend = Math.abs(t.curvatureAhead(i, 260));
      if (bend > 0.5 && i % 9 === 0) {
        const p = t.points[i];
        const h = t.heading[i];
        const side = (i % 18 === 0 ? 1 : -1) * (t.halfWidth + 34);
        tyreStacks.push({
          x: p[0] + Math.cos(h + Math.PI / 2) * side,
          y: p[1] + Math.sin(h + Math.PI / 2) * side,
        });
      }
    }
    // Grandstand beside the start straight.
    b.fillStyle = '#37415a';
    b.fillRect(700, 1560, 420, 46);
    b.fillStyle = '#4a5878';
    for (let r = 0; r < 3; r += 1) b.fillRect(710 + r * 4, 1566 + r * 13, 400 - r * 8, 9);
  }

  function drawBackground(world, cam) {
    if (!bg) paintBackground(world);
    ctx.drawImage(bg, 0, 0);
  }

  function drawTrack(world, time) {
    const t = world.track;
    const pts = t.points;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Kerb: a wide red/white dashed edge under the asphalt.
    ctx.setLineDash([46, 46]);
    ctx.lineDashOffset = -time * 0;
    ctx.strokeStyle = '#c0392b';
    ctx.lineWidth = t.halfWidth * 2 + 22;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i <= pts.length; i += 1) ctx.lineTo(pts[i % pts.length][0], pts[i % pts.length][1]);
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#f5f0e6';
    ctx.lineDashOffset = 46;
    ctx.stroke();
    ctx.setLineDash([]);
    // Asphalt.
    ctx.strokeStyle = '#3a3f4a';
    ctx.lineWidth = t.halfWidth * 2;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i <= pts.length; i += 1) ctx.lineTo(pts[i % pts.length][0], pts[i % pts.length][1]);
    ctx.closePath();
    ctx.stroke();
    // Edge lines.
    ctx.strokeStyle = 'rgba(245,240,230,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i <= pts.length; i += 1) ctx.lineTo(pts[i % pts.length][0], pts[i % pts.length][1]);
    ctx.closePath();
    ctx.stroke();
    // Centre dashes.
    ctx.setLineDash([26, 34]);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i <= pts.length; i += 1) ctx.lineTo(pts[i % pts.length][0], pts[i % pts.length][1]);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    // Boost pads: cyan chevrons on the asphalt.
    for (const pad of t.boosts) {
      const start = t.pointAt(pad.start);
      const h = t.heading[pad.start];
      const nx = Math.cos(h);
      const ny = Math.sin(h);
      const px = -Math.sin(h);
      const py = Math.cos(h);
      for (let k = 0; k < 3; k += 1) {
        const cx = start[0] + nx * (k * 48) + px * 0;
        const cy = start[1] + ny * (k * 48) + py * 0;
        ctx.fillStyle = k === 1 ? '#27e0ff' : 'rgba(39,224,255,0.55)';
        ctx.beginPath();
        ctx.moveTo(cx + nx * 16 - px * 62, cy + ny * 16 - py * 62);
        ctx.lineTo(cx + nx * 34, cy + ny * 34);
        ctx.lineTo(cx + nx * 16 + px * 62, cy + ny * 16 + py * 62);
        ctx.lineTo(cx - nx * 6 + px * 62, cy - ny * 6 + py * 62);
        ctx.lineTo(cx + nx * 8, cy + ny * 8);
        ctx.lineTo(cx - nx * 6 - px * 62, cy - ny * 6 - py * 62);
        ctx.closePath();
        ctx.fill();
      }
    }
    // Start/finish: a checkered band across the track plus the gantry.
    const p0 = t.points[0];
    const h0 = t.heading[0];
    const px0 = -Math.sin(h0);
    const py0 = Math.cos(h0);
    const cell = 16;
    for (let r = -2; r < 2; r += 1) {
      for (let c = -6; c < 6; c += 1) {
        const even = (r + c) % 2 === 0;
        ctx.fillStyle = even ? '#111111' : '#f8f8f8';
        const cx = p0[0] + Math.cos(h0) * (r * cell + cell / 2) + px0 * (c * cell + cell / 2);
        const cy = p0[1] + Math.sin(h0) * (r * cell + cell / 2) + py0 * (c * cell + cell / 2);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(h0);
        ctx.fillRect(-cell / 2, -cell / 2, cell, cell);
        ctx.restore();
      }
    }
    // Gantry posts and banner over the line.
    ctx.fillStyle = '#222831';
    ctx.fillRect(p0[0] + px0 * (t.halfWidth + 8) - 6, p0[1] + py0 * (t.halfWidth + 8) - 6, 12, 12);
    ctx.fillRect(p0[0] - px0 * (t.halfWidth + 8) - 6, p0[1] - py0 * (t.halfWidth + 8) - 6, 12, 12);
    ctx.save();
    ctx.translate(p0[0], p0[1]);
    ctx.rotate(h0 + Math.PI / 2);
    ctx.fillStyle = '#ff5a1f';
    roundRect(ctx, -t.halfWidth - 8, -58, (t.halfWidth + 8) * 2, 26, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EMBER APEX', 0, -44);
    ctx.restore();
    // Tyre stacks guarding the sharp corners.
    for (const s of tyreStacks) {
      ctx.fillStyle = '#22252c';
      ctx.beginPath();
      ctx.arc(s.x, s.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3d424e';
      ctx.beginPath();
      ctx.arc(s.x, s.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#17191f';
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Trees.
    for (const tree of trees) {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.ellipse(tree.x + 5, tree.y + 6, tree.r, tree.r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2f6b2f';
      ctx.beginPath();
      ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3f8a3a';
      ctx.beginPath();
      ctx.arc(tree.x - tree.r * 0.25, tree.y - tree.r * 0.25, tree.r * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSkids(world) {
    ctx.lineCap = 'round';
    for (const s of world.skids) {
      ctx.strokeStyle = `rgba(15,15,18,${0.55 * s.life})`;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    for (const p of world.smoke) {
      ctx.fillStyle = `rgba(235,235,235,${0.35 * p.life})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const p of world.sparks) {
      ctx.fillStyle = `rgba(255,210,90,${p.life * 2.4})`;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
  }

  function drawCar(car, isPlayer, time) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    roundRect(ctx, -CAR.length / 2 + 3, -CAR.width / 2 + 4, CAR.length, CAR.width, 9);
    ctx.fill();
    // Boost flame.
    if (car.boostTimer > 0) {
      ctx.fillStyle = '#27e0ff';
      ctx.beginPath();
      ctx.moveTo(-CAR.length / 2, -9);
      ctx.lineTo(-CAR.length / 2 - 22 - Math.sin(time * 40) * 6, 0);
      ctx.lineTo(-CAR.length / 2, 9);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#bff6ff';
      ctx.beginPath();
      ctx.moveTo(-CAR.length / 2, -5);
      ctx.lineTo(-CAR.length / 2 - 13, 0);
      ctx.lineTo(-CAR.length / 2, 5);
      ctx.closePath();
      ctx.fill();
    }
    // Wheels.
    ctx.fillStyle = '#14161a';
    const wl = CAR.length / 2 - 8;
    const ww = CAR.width / 2 - 2;
    ctx.fillRect(-wl - 2, -ww - 5, 12, 6);
    ctx.fillRect(wl - 10, -ww - 5, 12, 6);
    ctx.fillRect(-wl - 2, ww - 1, 12, 6);
    ctx.fillRect(wl - 10, ww - 1, 12, 6);
    // Body: nose, cabin, stripe and number — each car its own colour.
    ctx.fillStyle = car.color;
    roundRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 9);
    ctx.fill();
    ctx.fillStyle = car.dark;
    roundRect(ctx, -CAR.length / 2 + 4, -CAR.width / 2 + 3, 10, CAR.width - 6, 5);
    ctx.fill();
    ctx.fillStyle = '#1b2a3a';
    roundRect(ctx, -6, -CAR.width / 2 + 4, 16, CAR.width - 8, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(2, -CAR.width / 2 + 5, 3, CAR.width - 10);
    // Headlights.
    ctx.fillStyle = '#fff6c9';
    ctx.fillRect(CAR.length / 2 - 2, -CAR.width / 2 + 3, 3, 5);
    ctx.fillRect(CAR.length / 2 - 2, CAR.width / 2 - 8, 3, 5);
    // Number on the roof.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.number), -14, 0);
    // Player marker: a white ring so the camera car is unmistakable.
    if (isPlayer) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCars(world, time) {
    // Back-to-front by y so overlapping cars read correctly.
    const sorted = [...world.cars].sort((a, b) => a.y - b.y);
    for (const car of sorted) drawCar(car, car.name === 'YOU', time);
  }

  // ---- HUD and screens (drawn in screen space, on top of the world) ----

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(12,16,24,0.72)';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawMinimap(world) {
    const t = world.track;
    const mw = 208;
    const mh = 128;
    const x0 = viewW - mw - 14;
    const y0 = 12;
    panel(x0, y0, mw, mh);
    const scale = Math.min((mw - 24) / WORLD.width, (mh - 24) / WORLD.height);
    const ox = x0 + (mw - WORLD.width * scale) / 2;
    const oy = y0 + (mh - WORLD.height * scale) / 2;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 200; // the asphalt, in world units inside the scaled map
    ctx.beginPath();
    t.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#ff5a1f';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(t.points[0][0], t.points[0][1]);
    ctx.lineTo(t.points[4][0], t.points[4][1]);
    ctx.stroke();
    for (const car of world.cars) {
      ctx.fillStyle = car.name === 'YOU' ? '#ffffff' : car.color;
      ctx.beginPath();
      ctx.arc(car.x, car.y, car.name === 'YOU' ? 26 : 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0c1018';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('CORAL COAST CIRCUIT', x0 + 8, y0 + mh - 8);
  }

  function drawHud(world, bestLap) {
    const player = world.cars[5];
    const speedKmh = Math.round(player.speed * KMH_PER_PX);
    // Top-left: lap and position.
    panel(12, 12, 196, 66);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    const lapText = player.finished ? 'FINISH' : `LAP ${Math.min(player.lap + 1, TOTAL_LAPS)}/${TOTAL_LAPS}`;
    ctx.fillText(lapText, 26, 40);
    ctx.fillStyle = '#ffc93c';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(`P${player.place || 6} / ${RACER_COUNT}`, 26, 66);
    // Top-centre: race time and best lap (the results screen covers it).
    if (world.screen !== SCREEN_FINISH) {
      panel(viewW / 2 - 110, 12, 220, 66);
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillText('TIME', viewW / 2 - 55, 32);
      ctx.fillText('BEST LAP', viewW / 2 + 55, 32);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText(formatTime(world.raceTime), viewW / 2 - 55, 60);
      ctx.fillText(formatTime(player.bestLap || bestLap), viewW / 2 + 55, 60);
    }
    // Bottom-left: speed on top, boost bar below it.
    panel(12, viewH - 78, 210, 66);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(String(speedKmh), 26, viewH - 46);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText('km/h', 96, viewH - 46);
    const bw = 180;
    const bx = 26;
    const by = viewH - 32;
    ctx.fillStyle = '#27e0ff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText('BOOST', bx, by - 4);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, bx + 46, by - 11, bw - 46, 8, 4);
    ctx.fill();
    if (player.boostTimer > 0) {
      ctx.fillStyle = '#27e0ff';
      roundRect(ctx, bx + 46, by - 11, (bw - 46) * (player.boostTimer / 1.2), 8, 4);
      ctx.fill();
    }
    // Centre message (GO!, FINAL LAP, BOOST!, FINISH...).
    if (world.messageTimer > 0 && world.message) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(12,16,24,0.8)';
      ctx.strokeText(world.message, viewW / 2, 150);
      ctx.fillStyle = world.message.startsWith('FINISH') ? '#7ee081' : '#ffffff';
      ctx.fillText(world.message, viewW / 2, 150);
    }
    if (player.wrongWay && world.screen === SCREEN_RACE) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillStyle = '#ff5a5a';
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(12,16,24,0.8)';
      ctx.strokeText('WRONG WAY', viewW / 2, 200);
      ctx.fillText('WRONG WAY', viewW / 2, 200);
    }
    drawMinimap(world);
  }

  function drawCountdown(world) {
    const lights = world.countdownShown;
    const cx = viewW / 2;
    const cy = 120;
    for (let i = 0; i < 3; i += 1) {
      const lit = lights <= 3 - i && lights >= 1;
      ctx.fillStyle = 'rgba(12,16,24,0.72)';
      ctx.beginPath();
      ctx.arc(cx - 64 + i * 64, cy, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = lit ? '#ff3b30' : '#3a2020';
      ctx.beginPath();
      ctx.arc(cx - 64 + i * 64, cy, 20, 0, Math.PI * 2);
      ctx.fill();
      if (lit) {
        ctx.fillStyle = 'rgba(255,80,60,0.35)';
        ctx.beginPath();
        ctx.arc(cx - 64 + i * 64, cy, 26, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (lights === 4) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillText('GET READY', cx, cy + 56);
    }
  }

  function drawTitle(world, bestLap) {
    ctx.fillStyle = 'rgba(10,14,22,0.45)';
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5a1f';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('SUNSET COAST GRAND PRIX', viewW / 2, 96);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 72px system-ui, sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(10,14,22,0.7)';
    ctx.strokeText('EMBER APEX', viewW / 2, 168);
    ctx.fillText('EMBER APEX', viewW / 2, 168);
    ctx.fillStyle = '#ffe9d6';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('Coral Coast Circuit  ·  3 laps  ·  6 cars  ·  boost pads, drift, glory', viewW / 2, 206);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Press SPACE or click to race', viewW / 2, 268);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('↑ / W accelerate    ↓ / S brake    ← → steer    SPACE drift    P pause    M mute', viewW / 2, 306);
    ctx.fillText('Stay on the asphalt — the grass is slow. Hit the cyan pads for boost.', viewW / 2, 334);
    if (bestLap > 0) {
      ctx.fillStyle = '#ffc93c';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText(`Your best lap: ${formatTime(bestLap)}`, viewW / 2, 372);
    }
  }

  function drawResults(world) {
    ctx.fillStyle = 'rgba(10,14,22,0.55)';
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText('RACE COMPLETE', viewW / 2, 74);
    const rows = world.results.length ? world.results : [...world.cars].sort((a, b) => (a.finishTime || Infinity) - (b.finishTime || Infinity));
    const x0 = viewW / 2 - 250;
    let y = 122;
    ctx.font = 'bold 20px system-ui, sans-serif';
    rows.forEach((car, i) => {
      const you = car.name === 'YOU';
      if (you) {
        ctx.fillStyle = 'rgba(255,90,31,0.25)';
        roundRect(ctx, x0 - 12, y - 24, 524, 32, 8);
        ctx.fill();
      }
      ctx.fillStyle = i === 0 ? '#ffc93c' : '#ffffff';
      ctx.textAlign = 'left';
      ctx.fillText(`${i + 1}`, x0, y);
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(x0 + 44, y - 7, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${car.name}  #${car.number}`, x0 + 64, y);
      ctx.textAlign = 'right';
      ctx.fillText(car.finishTime ? formatTime(car.finishTime) : 'DNF', x0 + 500, y);
      if (car.bestLap) {
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.font = '15px system-ui, sans-serif';
        ctx.fillText(`best ${formatTime(car.bestLap)}`, x0 + 500, y + 18);
        ctx.font = 'bold 20px system-ui, sans-serif';
      }
      y += 40;
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Press R to race again', viewW / 2, y + 16);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10,14,22,0.55)';
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText('PAUSED', viewW / 2, viewH / 2);
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText('P to resume  ·  R to restart', viewW / 2, viewH / 2 + 36);
  }

  return {
    resize,
    /**
     * Paint one frame. `screen` is the world screen; `cameraTarget` the car
     * the camera follows; `bestLap` the saved best lap for the title screen.
     * `time` is the animation clock (fixed in screenshot mode).
     */
    draw(world, screen, cameraTarget, bestLap, time) {
      resize();
      ctx.clearRect(0, 0, viewW, viewH);
      const player = world.cars[5] || cameraTarget;
      // Camera: follow the target with a look-ahead in its direction of
      // travel; the title screen pulls back to show the whole circuit.
      let zoom = CAMERA.zoom;
      let cx = player.x + Math.cos(player.angle) * CAMERA.lookAhead;
      let cy = player.y + Math.sin(player.angle) * CAMERA.lookAhead;
      if (screen === SCREEN_TITLE) {
        zoom = 0.42;
        cx = WORLD.width / 2;
        cy = WORLD.height / 2 - 60;
      } else if (screen === SCREEN_COUNTDOWN) {
        zoom = 0.78;
        cx = player.x + 260;
        cy = player.y;
      }
      // Keep the view inside the world so no bare page background shows.
      const halfW = viewW / 2 / zoom;
      const halfH = viewH / 2 / zoom;
      cx = Math.max(halfW, Math.min(WORLD.width - halfW, cx));
      cy = Math.max(halfH, Math.min(WORLD.height - halfH, cy));
      ctx.save();
      ctx.translate(viewW / 2, viewH / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-cx, -cy);
      drawBackground(world);
      drawTrack(world, time);
      drawSkids(world);
      drawCars(world, time);
      ctx.restore();
      if (screen === SCREEN_TITLE) drawTitle(world, bestLap);
      else if (screen === SCREEN_COUNTDOWN) { drawHud(world, bestLap); drawCountdown(world); }
      else if (screen === SCREEN_RACE) drawHud(world, bestLap);
      else if (screen === SCREEN_FINISH) { drawHud(world, bestLap); drawResults(world); }
    },
    drawPaused,
    get viewW() { return viewW; },
    get viewH() { return viewH; },
  };
}
