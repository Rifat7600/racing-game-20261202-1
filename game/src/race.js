// Race state: the starting grid, the countdown, lap and gate logic,
// positions, timing and the particle list. Three laps, six cars.

const Race = (() => {
  const TOTAL_LAPS = 3;
  const CARS = [
    { name: 'YOU', color: '#e8e8e8', stripe: '#d92626', number: '7', isPlayer: true, aiTopSpeed: 308, aiLane: 0, aiLookahead: 150 },
    { name: 'MARLOWE', color: '#2f7fe0', stripe: '#ffffff', number: '12', aiTopSpeed: 312, aiLane: -18, aiLookahead: 150, aiSkill: 1 },
    { name: 'OKAFOR', color: '#f2b705', stripe: '#20242a', number: '23', aiTopSpeed: 306, aiLane: 16, aiLookahead: 140, aiSkill: 1 },
    { name: 'LINDQVIST', color: '#2fbf71', stripe: '#ffffff', number: '4', aiTopSpeed: 300, aiLane: -8, aiLookahead: 135, aiSkill: 1 },
    { name: 'TANAKA', color: '#8b5cf6', stripe: '#ffd23e', number: '31', aiTopSpeed: 296, aiLane: 20, aiLookahead: 130, aiSkill: 1 },
    { name: 'DUBOIS', color: '#ff7a1a', stripe: '#20242a', number: '9', aiTopSpeed: 290, aiLane: -24, aiLookahead: 125, aiSkill: 1 },
  ];

  const state = {
    phase: 'menu', // menu | countdown | racing | paused | finished
    cars: [],
    player: null,
    raceTime: 0,
    countdownT: 0,
    countdownStep: -1,
    message: '',
    messageT: 0,
    subMessage: '',
    particles: [],
    pausedFrom: 'racing',
    finishRank: 0,
    crashSparks: false,
  };

  function gridSlot(i) {
    // Two-by-two grid behind the start line, player last on the grid.
    const row = Math.floor(i / 2);
    const col = i % 2;
    const u = Track.totalLength - 40 - row * 62;
    const p = Track.pointAt(u);
    const px = -Math.sin(p.angle);
    const py = Math.cos(p.angle);
    const side = col === 0 ? -22 : 22;
    return { x: p.x + px * side, y: p.y + py * side, angle: p.angle, u };
  }

  function setupRace() {
    state.cars = [];
    state.particles = [];
    state.raceTime = 0;
    state.crashSparks = false;
    state.countdownT = 0;
    state.countdownStep = -1;
    state.message = '';
    state.subMessage = '';
    // Player starts at the back; the field is ahead, close enough to catch.
    const order = [1, 2, 3, 4, 5, 0];
    order.forEach((specIdx, slot) => {
      const spec = CARS[specIdx];
      const g = gridSlot(slot);
      const car = Car.makeCar({
        name: spec.name, color: spec.color, stripe: spec.stripe,
        number: spec.number, isPlayer: spec.isPlayer,
        x: g.x, y: g.y, angle: g.angle, u: g.u,
        aiTopSpeed: spec.aiTopSpeed, aiLane: spec.aiLane,
        aiLookahead: spec.aiLookahead, aiSkill: spec.aiSkill,
      });
      car.lapStartTime = 0;
      car.startOffset = (Track.totalLength - g.u) % Track.totalLength;
      state.cars.push(car);
      if (car.isPlayer) state.player = car;
    });
    updatePositions();
  }

  function startCountdown() {
    state.phase = 'countdown';
    state.countdownT = 0;
    state.countdownStep = -1;
    showMessage('3', '');
  }

  function showMessage(text, sub) {
    state.message = text;
    state.subMessage = sub || '';
    state.messageT = 0;
  }

  function fmtTime(t) {
    if (t === null || t === undefined || !isFinite(t)) return '--:--.-';
    const m = Math.floor(t / 60);
    const s = t - m * 60;
    const whole = Math.floor(s);
    const tenth = Math.floor((s - whole) * 10);
    return m + ':' + (whole < 10 ? '0' : '') + whole + '.' + tenth;
  }

  function ordinal(n) {
    if (n === 1) return '1st';
    if (n === 2) return '2nd';
    if (n === 3) return '3rd';
    return n + 'th';
  }

  // A car's lap completes only after it passed all three gates in that lap.
  // Distance is measured from the start line: dist is the arc length the
  // car has travelled since the grid, startOffset is its grid slot's
  // distance to the line, so rel is the distance past the line.
  function stepLap(car, dt) {
    void dt;
    const L = Track.totalLength;
    const rel = car.dist - car.startOffset;
    const prevRel = car.prevDist - car.startOffset;
    if (rel < 0) return;
    if (prevRel < 0) car.lapStartTime = state.raceTime;
    const base = car.lap * L;
    for (let g = 0; g < 3; g++) {
      const gate = base + Track.gates[g];
      if (prevRel < gate && rel >= gate) car.gatesHit |= 1 << g;
    }
    const line = (car.lap + 1) * L;
    if (prevRel < line && rel >= line) {
      if (car.gatesHit === 7) {
        car.lap += 1;
        const now = state.raceTime;
        car.lastLapTime = now - car.lapStartTime;
        if (car.bestLapTime === 0 || car.lastLapTime < car.bestLapTime) {
          car.bestLapTime = car.lastLapTime;
        }
        car.lapStartTime = now;
        car.gatesHit = 0;
        if (car.isPlayer) {
          if (car.lap >= TOTAL_LAPS) {
            finishRace(car);
          } else if (car.lap === TOTAL_LAPS - 1) {
            showMessage('FINAL LAP', '');
          } else {
            showMessage('LAP ' + (car.lap + 1), fmtTime(car.lastLapTime));
          }
        }
      } else {
        car.gatesHit = 0;
      }
    }
  }

  function updatePositions() {
    const ranked = state.cars.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      if (a.lap !== b.lap) return b.lap - a.lap;
      return b.totalU - a.totalU;
    });
    ranked.forEach((car, i) => {
      car.position = i + 1;
    });
  }

  function finishRace(player) {
    player.finished = true;
    player.finishTime = state.raceTime;
    updatePositions();
    state.finishRank = player.position;
    state.phase = 'finished';
    showMessage('', '');
    AudioSys.fanfare();
  }

  function spawnSparks(x, y, n, baseAngle) {
    for (let i = 0; i < n; i++) {
      const a = baseAngle + (i / n) * Math.PI * 2;
      const sp = 90 + (i % 5) * 45;
      state.particles.push({
        kind: 'spark', x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.35 + (i % 3) * 0.08, maxLife: 0.5,
        size: 2.5, color: i % 2 ? '#ffb347' : '#ffe08a',
      });
    }
  }

  function spawnSmoke(x, y, n) {
    for (let i = 0; i < n; i++) {
      state.particles.push({
        kind: 'smoke', x: x + (i - n / 2) * 4, y: y + (i % 2) * 6 - 3,
        vx: -18 + i * 7, vy: -26 - i * 4,
        life: 0.7 + (i % 4) * 0.12, maxLife: 1.0,
        size: 7 + (i % 3) * 3, color: '#c8ccd2',
      });
    }
  }

  function stepParticles(dt) {
    const ps = state.particles;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life -= dt;
      if (p.life <= 0) {
        ps.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'smoke') {
        p.size += 14 * dt;
        p.vx *= 1 - 1.4 * dt;
        p.vy *= 1 - 1.4 * dt;
      } else {
        p.vx *= 1 - 2.2 * dt;
        p.vy *= 1 - 2.2 * dt;
      }
    }
    if (ps.length > 220) ps.splice(0, ps.length - 220);
  }

  // One fixed step of the race simulation.
  function step(dt, input, attract) {
    if (state.phase === 'countdown') {
      state.countdownT += dt;
      const stepIdx = Math.floor(state.countdownT);
      if (stepIdx !== state.countdownStep) {
        state.countdownStep = stepIdx;
        if (stepIdx < 3) {
          showMessage(String(3 - stepIdx), '');
          AudioSys.countdownBeep(false);
        } else {
          state.phase = 'racing';
          showMessage('GO!', '');
          AudioSys.countdownBeep(true);
        }
      }
      return;
    }
    if (state.phase !== 'racing') return;

    state.raceTime += dt;
    state.messageT += dt;
    if (state.messageT > 1.6 && state.message === 'GO!') showMessage('', '');

    const player = state.player;
    for (const car of state.cars) {
      if (car.finished) {
        car.throttle = 0.35;
        car.brake = 0;
        car.steer *= 0.9;
      } else if (car.isPlayer && !attract) {
        car.throttle = input.up ? 1 : 0;
        car.brake = input.down ? 1 : 0;
        car.steer = (input.left ? -1 : 0) + (input.right ? 1 : 0);
        car.handbrake = !!input.handbrake;
      } else {
        Car.driveAI(car, player.totalU, dt);
      }
      const prevSpeed = car.speed;
      Car.stepPhysics(car, dt);
      const near = Car.stepTrack(car);
      stepLap(car, dt);
      if (car.scraping && prevSpeed > 120 && Math.abs(car.speed - prevSpeed) > 4) {
        spawnSparks(car.x, car.y, 4, car.angle + Math.PI / 2);
        AudioSys.crash(prevSpeed * 0.5);
      }
      if (car.drifting && car.speed > 140) {
        spawnSmoke(car.x - Math.cos(car.angle) * 16, car.y - Math.sin(car.angle) * 16, 1);
      }
      void near;
    }

    // Car-to-car bumps.
    for (let i = 0; i < state.cars.length; i++) {
      for (let j = i + 1; j < state.cars.length; j++) {
        const hit = Car.collide(state.cars[i], state.cars[j]);
        if (hit > 60) {
          const mx = (state.cars[i].x + state.cars[j].x) / 2;
          const my = (state.cars[i].y + state.cars[j].y) / 2;
          spawnSparks(mx, my, 8, Math.atan2(state.cars[j].y - state.cars[i].y, state.cars[j].x - state.cars[i].x));
          if (state.cars[i].isPlayer || state.cars[j].isPlayer) {
            AudioSys.crash(hit);
            if (hit > 130) showMessage('CONTACT!', '');
          }
        }
      }
    }

    updatePositions();
    stepParticles(dt);

    // Crash-scene demo: the player's car keeps throwing sparks, so the
    // shot always catches the scrape.
    if (state.crashSparks) {
      const bx = player.x - Math.cos(player.angle) * 18;
      const by = player.y - Math.sin(player.angle) * 18;
      spawnSparks(bx, by, 2, player.angle + Math.PI / 2);
      if (Math.floor(state.raceTime * 10) % 3 === 0) spawnSmoke(bx, by, 1);
    }

    // Engine + skid audio from the player's car.
    const ratio = Math.min(1, player.speed / Car.MAX_SPEED);
    AudioSys.setEngine(ratio, state.phase === 'racing');
    AudioSys.setSkid(player.drifting && player.speed > 120 ? 0.7 : player.offTrack ? 0.3 : 0);
  }

  return {
    TOTAL_LAPS, state, setupRace, startCountdown, showMessage,
    fmtTime, ordinal, step, stepParticles, spawnSparks, spawnSmoke,
  };
})();
