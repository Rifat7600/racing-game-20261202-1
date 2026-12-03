// Metro Rush GP — main loop, input, screens and ?scene= presets.
// Scenes are deterministic attract-mode snapshots for screenshots:
//   cover — title over the starting grid
//   menu  — title over a mid-track view
//   race  — lap 2, mid-pack fight at the hairpin
//   crash — two cars touching at the corner, sparks in the air
// In scene mode the player's car is AI-driven so the shot is alive without
// any input. No random numbers are used anywhere in the game.

const Main = (() => {
  const input = { up: false, down: false, left: false, right: false, handbrake: false };
  const params = new URLSearchParams(window.location.search);
  const scene = params.get('scene') || '';
  const attract = scene === 'race' || scene === 'crash';

  const el = (id) => document.getElementById(id);
  const posEl = el('pos');
  const lapEl = el('lap');
  const timeEl = el('time');
  const lapTimeEl = el('laptime');
  const bestEl = el('best');
  const speedEl = el('speed');
  const gearEl = el('gear');
  const msgEl = el('msg');
  const subMsgEl = el('submsg');
  const menuEl = el('menu');
  const pausedEl = el('paused');
  const finishEl = el('finish');

  let lastT = 0;
  let accumulated = 0;

  function showOverlay(which) {
    menuEl.classList.toggle('hidden', which !== 'menu');
    pausedEl.classList.toggle('hidden', which !== 'paused');
    finishEl.classList.toggle('hidden', which !== 'finished');
  }

  function updateHud() {
    const s = Race.state;
    const p = s.player;
    if (!p) return;
    posEl.innerHTML = p.position + '<small>/' + s.cars.length + '</small>';
    lapEl.textContent = 'LAP ' + Math.min(Race.TOTAL_LAPS, p.lap + 1) + '/' + Race.TOTAL_LAPS;
    timeEl.textContent = 'TIME ' + Race.fmtTime(s.raceTime);
    lapTimeEl.textContent = 'LAP ' + Race.fmtTime(s.raceTime - p.lapStartTime);
    bestEl.textContent = 'BEST ' + Race.fmtTime(p.bestLapTime || null);
    const kmh = Math.round(p.speed * 0.55);
    speedEl.innerHTML = kmh + ' <small>km/h</small>';
    const phase = Race.state.phase;
    gearEl.textContent = p.offTrack ? 'OFF TRACK' : p.drifting ? 'DRIFT'
      : (phase === 'menu' || phase === 'countdown') ? 'READY' : 'DRIVE';
    if (s.message) {
      msgEl.textContent = s.message;
      msgEl.classList.remove('hidden');
    } else {
      msgEl.classList.add('hidden');
    }
    if (s.subMessage) {
      subMsgEl.textContent = s.subMessage;
      subMsgEl.classList.remove('hidden');
    } else {
      subMsgEl.classList.add('hidden');
    }
    if (s.phase === 'finished') {
      el('finish-title').textContent = s.finishRank === 1 ? 'YOU WIN!' : 'RACE COMPLETE';
      el('res-pos').textContent = Race.ordinal(s.finishRank) + ' / ' + s.cars.length;
      el('res-time').textContent = Race.fmtTime(s.raceTime);
      el('res-best').textContent = Race.fmtTime(p.bestLapTime || null);
    }
  }

  function applyScene() {
    if (scene === 'cover') {
      Race.setupRace();
      Race.state.phase = 'menu';
      const g = Track.pointAt(Track.totalLength - 40);
      Render.setCamera(g.x + 120, g.y + 60);
      showOverlay('menu');
      return;
    }
    if (scene === 'menu') {
      Race.setupRace();
      Race.state.phase = 'menu';
      const p = Track.pointAt(Track.totalLength * 0.52);
      Render.setCamera(p.x, p.y);
      showOverlay('menu');
      return;
    }
    if (scene === 'race') {
      Race.setupRace();
      const s = Race.state;
      s.phase = 'racing';
      s.raceTime = 74.2;
      // Lap 2, bunched at the hairpin (u ~ 0.42 of the lap), player 3rd.
      const baseU = Track.totalLength * 0.42;
      const spots = [0, -38, -160, -118, -205, -76];
      const speeds = [235, 228, 204, 216, 192, 228];
      s.cars.forEach((car, i) => {
        const u = baseU + spots[i];
        const p = Track.pointAt(u);
        const px = -Math.sin(p.angle);
        const py = Math.cos(p.angle);
        const lane = i % 2 === 0 ? -16 : 18;
        car.x = p.x + px * lane;
        car.y = p.y + py * lane;
        car.angle = p.angle;
        car.u = u;
        car.totalU = u + Track.totalLength;
        car.prevU = u;
        car.nearIndex = p.index;
        car.dist = car.startOffset + Track.totalLength + u;
        car.prevDist = car.dist - 1;
        car.lap = 1;
        car.lapStartTime = 38.4;
        car.bestLapTime = 35.8;
        const sp = speeds[i];
        car.vx = Math.cos(p.angle) * sp;
        car.vy = Math.sin(p.angle) * sp;
        car.speed = sp;
        car.gatesHit = 1;
      });
      Race.showMessage('', '');
      showOverlay(null);
      return;
    }
    if (scene === 'crash') {
      Race.setupRace();
      const s = Race.state;
      s.phase = 'racing';
      s.raceTime = 41.6;
      // Player and the yellow car touch at the top-right sweeper.
      const baseU = Track.totalLength * 0.30;
      s.cars.forEach((car, i) => {
        const u = baseU - i * 46;
        const p = Track.pointAt(u);
        const px = -Math.sin(p.angle);
        const py = Math.cos(p.angle);
        const lane = i === 0 ? -14 : i === 2 ? 14 : (i % 2 === 0 ? -16 : 18);
        car.x = p.x + px * lane;
        car.y = p.y + py * lane;
        car.angle = p.angle;
        car.u = u;
        car.totalU = u;
        car.prevU = u;
        car.nearIndex = p.index;
        car.dist = car.startOffset + u;
        car.prevDist = car.dist - 1;
        car.lap = 0;
        car.lapStartTime = 0;
        const sp = 205 - i * 14;
        car.vx = Math.cos(p.angle) * sp;
        car.vy = Math.sin(p.angle) * sp;
        car.speed = sp;
        car.gatesHit = 1;
      });
      // The two leaders overlap and throw sparks.
      const a = s.cars[0];
      const b = s.cars[2];
      b.x = a.x + 24;
      b.y = a.y + 10;
      b.angle = a.angle + 0.35;
      Race.spawnSparks(a.x + 12, a.y + 5, 16, a.angle);
      Race.spawnSmoke(a.x, a.y, 6);
      s.crashSparks = true;
      Race.showMessage('CONTACT!', '');
      s.messageT = 0;
      showOverlay(null);
      return;
    }
    // No scene: normal menu.
    Race.setupRace();
    Race.state.phase = 'menu';
    const g = Track.pointAt(Track.totalLength - 40);
    Render.setCamera(g.x + 120, g.y + 60);
    showOverlay('menu');
  }

  function loop(t) {
    requestAnimationFrame(loop);
    if (!lastT) lastT = t;
    let dt = (t - lastT) / 1000;
    lastT = t;
    if (dt > 0.1) dt = 0.1;
    const s = Race.state;
    if (s.phase === 'racing' || s.phase === 'countdown') {
      accumulated += dt;
      const step = 1 / 60;
      let guard = 0;
      while (accumulated >= step && guard < 5) {
        Race.step(step, input, attract);
        accumulated -= step;
        guard++;
      }
    } else if (s.phase === 'menu') {
      // Gentle idle: the grid sits still, the camera holds.
      Race.stepParticles(dt);
    }
    if (s.phase === 'finished') {
      // The field keeps circulating behind the results panel.
      const saved = s.phase;
      s.phase = 'racing';
      Race.step(dt, input, true);
      s.phase = saved;
    }
    Render.frame();
    updateHud();
    // Overlay follows phase (except scene mode, which set its own).
    if (!scene) {
      if (s.phase === 'menu') showOverlay('menu');
      else if (s.phase === 'paused') showOverlay('paused');
      else if (s.phase === 'finished') showOverlay('finished');
      else showOverlay(null);
    }
  }

  function onKey(e, down) {
    const k = e.key;
    if (k === 'ArrowUp' || k === 'w' || k === 'W') input.up = down;
    else if (k === 'ArrowDown' || k === 's' || k === 'S') input.down = down;
    else if (k === 'ArrowLeft' || k === 'a' || k === 'A') input.left = down;
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') input.right = down;
    else if (k === ' ') input.handbrake = down;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(k)) {
      e.preventDefault();
    }
    if (!down) return;
    const s = Race.state;
    if (k === 'Enter') {
      AudioSys.unlock();
      if (s.phase === 'menu') Race.startCountdown();
    } else if (k === 'p' || k === 'P') {
      if (s.phase === 'racing' || s.phase === 'countdown') {
        s.pausedFrom = s.phase;
        s.phase = 'paused';
      } else if (s.phase === 'paused') {
        s.phase = s.pausedFrom;
      }
    } else if (k === 'm' || k === 'M') {
      AudioSys.toggleMute();
    } else if (k === 'r' || k === 'R') {
      if (s.phase === 'finished' || s.phase === 'paused') {
        Race.setupRace();
        Race.state.phase = 'menu';
        if (!scene) showOverlay('menu');
      }
    }
  }

  window.addEventListener('keydown', (e) => onKey(e, true));
  window.addEventListener('keyup', (e) => onKey(e, false));
  window.addEventListener('mousedown', () => AudioSys.unlock());

  applyScene();
  requestAnimationFrame(loop);
})();
