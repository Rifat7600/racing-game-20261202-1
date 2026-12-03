// Canvas rendering: the city, the road, the cars, particles and the
// minimap. The camera follows the player's car with a little look-ahead.

const Render = (() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const mapCanvas = document.getElementById('minimap');
  const mapCtx = mapCanvas.getContext('2d');
  const VIEW_W = 1280;
  const VIEW_H = 720;

  const camera = { x: 0, y: 0 };

  function drawCity(view) {
    // Ground.
    ctx.fillStyle = '#3d5a3f';
    ctx.fillRect(view.x - 40, view.y - 40, view.w + 80, view.h + 80);
    // Parks.
    for (const p of Track.parks) {
      if (p.x > view.x + view.w || p.x + p.w < view.x || p.y > view.y + view.h || p.y + p.h < view.y) continue;
      ctx.fillStyle = '#4d7a45';
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.fillStyle = '#5d8a52';
      ctx.beginPath();
      ctx.arc(p.x + p.w * 0.3, p.y + p.h * 0.4, 12, 0, Math.PI * 2);
      ctx.arc(p.x + p.w * 0.68, p.y + p.h * 0.62, 15, 0, Math.PI * 2);
      ctx.fill();
    }
    // Buildings with a soft shadow and a lighter roof.
    for (const b of Track.buildings) {
      if (b.x > view.x + view.w || b.x + b.w < view.x || b.y > view.y + view.h || b.y + b.h < view.y) continue;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(b.x + 5, b.y + 6, b.w, b.h);
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(b.x + 5, b.y + 5, b.w - 10, b.h - 10);
      if (b.roof) {
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.fillRect(b.x + 10, b.y + 10, b.w - 20, b.h - 20);
      }
    }
  }

  function drawRoad() {
    const pts = Track.points;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    // White shoulder, then asphalt.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#e8e6df';
    ctx.lineWidth = Track.HALF_WIDTH * 2 + 10;
    ctx.stroke();
    ctx.strokeStyle = '#33383f';
    ctx.lineWidth = Track.HALF_WIDTH * 2;
    ctx.stroke();
    // Centre dashes.
    ctx.strokeStyle = '#d8c25a';
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 34]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Red/white curbs on the sharp corners, outer edge only.
    for (let i = 0; i < Track.count; i += 2) {
      if (!Track.corner[i]) continue;
      const a = pts[i];
      const b = pts[(i + 1) % Track.count];
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);
      const mx = (a[0] + b[0]) / 2 + nx * (Track.HALF_WIDTH + 3);
      const my = (a[1] + b[1]) / 2 + ny * (Track.HALF_WIDTH + 3);
      ctx.fillStyle = (i / 2) % 2 === 0 ? '#d92626' : '#f2f2f2';
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(ang);
      ctx.fillRect(-7, -4, 14, 8);
      ctx.restore();
    }
    // Start / finish chequers.
    const s = Track.pointAt(2);
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    for (let r = -2; r < 2; r++) {
      for (let c = 0; c < 8; c++) {
        const off = -Track.HALF_WIDTH + c * (Track.HALF_WIDTH * 2 / 8);
        const along = r * 9;
        const x = s.x + Math.cos(s.angle) * along + nx * off;
        const y = s.y + Math.sin(s.angle) * along + ny * off;
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f5';
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(s.angle);
        ctx.fillRect(-4.5, -Track.HALF_WIDTH / 8, 9, Track.HALF_WIDTH / 4 + 1);
        ctx.restore();
      }
    }
  }

  function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.roundRect(-Car.LENGTH / 2 + 2, -Car.WIDTH / 2 + 3, Car.LENGTH, Car.WIDTH, 6);
    ctx.fill();
    // Body.
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.roundRect(-Car.LENGTH / 2, -Car.WIDTH / 2, Car.LENGTH, Car.WIDTH, 6);
    ctx.fill();
    // Racing stripe.
    ctx.fillStyle = car.stripe;
    ctx.fillRect(-Car.LENGTH / 2 + 3, -2.5, Car.LENGTH - 6, 5);
    // Windshield and roof.
    ctx.fillStyle = '#1b2b3a';
    ctx.beginPath();
    ctx.roundRect(2, -Car.WIDTH / 2 + 3, 9, Car.WIDTH - 6, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(-Car.LENGTH / 2 + 4, -Car.WIDTH / 2 + 3, 5, Car.WIDTH - 6);
    // Headlights and tail lights.
    ctx.fillStyle = '#fff6b0';
    ctx.fillRect(Car.LENGTH / 2 - 2, -Car.WIDTH / 2 + 2, 2, 4);
    ctx.fillRect(Car.LENGTH / 2 - 2, Car.WIDTH / 2 - 6, 2, 4);
    ctx.fillStyle = '#ff2e2e';
    ctx.fillRect(-Car.LENGTH / 2, -Car.WIDTH / 2 + 2, 2, 4);
    ctx.fillRect(-Car.LENGTH / 2, Car.WIDTH / 2 - 6, 2, 4);
    // Number roundel on the roof.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-4, 0, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#14181d';
    ctx.font = 'bold 8px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(car.number, -4, 0.5);
    ctx.restore();
    // Player marker: a small white ring so the eye finds your car.
    if (car.isPlayer) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(car.x, car.y, Car.RADIUS + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawParticles() {
    for (const p of Race.state.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      if (p.kind === 'smoke') {
        ctx.fillStyle = 'rgba(200,204,210,' + (a * 0.55).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = a;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawMinimap() {
    const mw = mapCanvas.width;
    const mh = mapCanvas.height;
    mapCtx.clearRect(0, 0, mw, mh);
    const sx = mw / Track.WORLD_W;
    const sy = mh / Track.WORLD_H;
    const s = Math.min(sx, sy) * 0.94;
    const ox = (mw - Track.WORLD_W * s) / 2;
    const oy = (mh - Track.WORLD_H * s) / 2;
    mapCtx.beginPath();
    const pts = Track.points;
    mapCtx.moveTo(ox + pts[0][0] * s, oy + pts[0][1] * s);
    for (let i = 4; i < pts.length; i += 4) {
      mapCtx.lineTo(ox + pts[i][0] * s, oy + pts[i][1] * s);
    }
    mapCtx.closePath();
    mapCtx.strokeStyle = '#9aa4b0';
    mapCtx.lineWidth = 5;
    mapCtx.stroke();
    mapCtx.strokeStyle = '#3a4048';
    mapCtx.lineWidth = 3;
    mapCtx.stroke();
    for (const car of Race.state.cars) {
      mapCtx.fillStyle = car.isPlayer ? '#ffffff' : car.color;
      mapCtx.beginPath();
      mapCtx.arc(ox + car.x * s, oy + car.y * s, car.isPlayer ? 4.5 : 3.5, 0, Math.PI * 2);
      mapCtx.fill();
      if (car.isPlayer) {
        mapCtx.strokeStyle = '#ffd23e';
        mapCtx.lineWidth = 1.5;
        mapCtx.stroke();
      }
    }
  }

  function frame() {
    const player = Race.state.player;
    const phase = Race.state.phase;
    if (player && phase !== 'menu') {
      const look = 0.35;
      const tx = player.x + player.vx * look - VIEW_W / 2;
      const ty = player.y + player.vy * look - VIEW_H / 2;
      camera.x += (tx - camera.x) * 0.12;
      camera.y += (ty - camera.y) * 0.12;
    }
    camera.x = Math.max(-60, Math.min(Track.WORLD_W - VIEW_W + 60, camera.x));
    camera.y = Math.max(-60, Math.min(Track.WORLD_H - VIEW_H + 60, camera.y));

    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.translate(-Math.round(camera.x), -Math.round(camera.y));
    const view = { x: camera.x, y: camera.y, w: VIEW_W, h: VIEW_H };
    drawCity(view);
    drawRoad();
    const sorted = Race.state.cars.slice().sort((a, b) => a.y - b.y);
    for (const car of sorted) drawCar(car);
    drawParticles();
    ctx.restore();
    drawMinimap();
  }

  function setCamera(x, y) {
    camera.x = x - VIEW_W / 2;
    camera.y = y - VIEW_H / 2;
  }

  return { frame, setCamera, camera, VIEW_W, VIEW_H };
})();
