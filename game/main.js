/* Senja Strikers — main.js
 * Bootstrap, game loop, keyboard + mouse input, the match state machine
 * (title → countdown → play → goal → full-time, golden goal on a draw),
 * the scoreboard HUD and every screen. No network, no assets.
 */
(function () {
  'use strict';

  var MATCH_SECONDS = 120; /* 2:00 */
  var GOAL_FREEZE = 2.6;   /* seconds the GOAL banner stays up */

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  var teams = window.Players.createTeams();
  var game = {
    home: teams.home,
    away: teams.away,
    ball: new window.Ball(),
    controlled: teams.home[3],
    phase: 'title',        /* title | countdown | play | golden | goal | fulltime */
    scoreHome: 0,
    scoreAway: 0,
    timeLeft: MATCH_SECONDS,
    countdownT: 0,
    goalT: 0,
    goalScorer: null,      /* 'home' | 'away' */
    winner: null,
    goldenGoal: false,
    pendingFulltime: false,
    paused: false,
    frozen: false,         /* staged screenshots: draw only, never update */
    confetti: [],
    time: 0,
    buttons: []            /* clickable rects on the current screen */
  };
  game.ball.reset(640, 425);

  /* Exposed for play-tests and for shots.js staging. */
  window.__senja = game;

  var input = {
    up: false, down: false, left: false, right: false,
    sprint: false, shootHeld: false, shootReleased: false,
    passPressed: false, passTarget: null
  };

  /* ---------- match control ---------- */

  function startMatch() {
    game.scoreHome = 0;
    game.scoreAway = 0;
    game.timeLeft = MATCH_SECONDS;
    game.goldenGoal = false;
    game.pendingFulltime = false;
    game.winner = null;
    game.goalScorer = null;
    game.confetti.length = 0;
    window.Pitch.setCrowdEnergy(0);
    window.Players.resetKickoff(game, 'home');
    game.phase = 'countdown';
    game.countdownT = 2.4;
    window.AudioSys.unlock();
  }

  function endMatch() {
    game.phase = 'fulltime';
    game.winner = game.scoreHome > game.scoreAway ? 'home'
      : (game.scoreAway > game.scoreHome ? 'away' : 'draw');
    window.AudioSys.whistle(3);
  }

  function onGoal(scorer) {
    if (scorer === 'home') game.scoreHome++;
    else game.scoreAway++;
    game.goalScorer = scorer;
    game.phase = 'goal';
    game.goalT = GOAL_FREEZE;
    spawnConfetti();
    window.Pitch.setCrowdEnergy(1);
    if (scorer === 'home') window.AudioSys.cheer();
    else window.AudioSys.groan();
    if (game.goldenGoal) game.pendingFulltime = true;
  }

  function spawnConfetti() {
    var colors = ['#ff7a1a', '#ffd60a', '#7b2fbe', '#06d6a0', '#ffffff', '#ef476f'];
    for (var i = 0; i < 140; i++) {
      game.confetti.push({
        x: 80 + Math.random() * 1120,
        y: -20 - Math.random() * 120,
        vx: (Math.random() - 0.5) * 60,
        vy: 90 + Math.random() * 160,
        w: 5 + Math.random() * 6,
        h: 4 + Math.random() * 5,
        c: colors[i % colors.length],
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 6
      });
    }
  }

  function afterGoalKickoff() {
    /* The team that conceded kicks off again. */
    var conceder = game.goalScorer === 'home' ? 'away' : 'home';
    window.Players.resetKickoff(game, conceder);
    if (game.pendingFulltime) { endMatch(); return; }
    game.phase = 'countdown';
    game.countdownT = 1.4;
  }

  /* ---------- input ---------- */

  var KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ShiftLeft: 'sprint', ShiftRight: 'sprint',
    Space: 'shootHeld'
  };

  window.addEventListener('keydown', function (e) {
    window.AudioSys.unlock();
    if (e.code === 'Space' || e.code.indexOf('Arrow') === 0) e.preventDefault();
    if (e.repeat) return;
    var mapped = KEYMAP[e.code];
    if (mapped) input[mapped] = true;

    if (e.code === 'KeyM') {
      var m = window.AudioSys.toggleMute();
      game.mutedNote = m ? 'SUARA MATI' : 'SUARA NYALA';
      game.mutedNoteT = 1.2;
    }
    if (e.code === 'KeyP' && (game.phase === 'play' || game.phase === 'golden')) {
      game.paused = !game.paused;
      window.AudioSys.click();
    }
    if (e.code === 'KeyX' && (game.phase === 'play' || game.phase === 'golden')) {
      input.passPressed = true;
    }
    if (e.code === 'Enter' && game.phase === 'title') {
      window.AudioSys.click();
      startMatch();
    }
    if (e.code === 'KeyR' && (game.phase === 'fulltime' || game.phase === 'title' || game.phase === 'play' || game.phase === 'golden')) {
      window.AudioSys.click();
      startMatch();
    }
  });

  window.addEventListener('keyup', function (e) {
    var mapped = KEYMAP[e.code];
    if (mapped) {
      input[mapped] = false;
      if (mapped === 'shootHeld') input.shootReleased = true;
    }
  });

  /* Mouse: menu buttons, or click a teammate to pass to them. */
  canvas.addEventListener('pointerdown', function (e) {
    window.AudioSys.unlock();
    var rect = canvas.getBoundingClientRect();
    var x = (e.clientX - rect.left) * (canvas.width / rect.width);
    var y = (e.clientY - rect.top) * (canvas.height / rect.height);
    /* Buttons first. */
    for (var i = 0; i < game.buttons.length; i++) {
      var b = game.buttons[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        window.AudioSys.click();
        b.action();
        return;
      }
    }
    /* During play, clicking a teammate passes to them. */
    if (game.phase === 'play' || game.phase === 'golden') {
      if (game.ball.owner && game.ball.owner.team === 'home') {
        var best = null, bestD = 70;
        for (var j = 0; j < game.home.length; j++) {
          var p = game.home[j];
          if (p === game.ball.owner) continue;
          var d = Math.sqrt((p.x - x) * (p.x - x) + (p.y - y) * (p.y - y));
          if (d < bestD) { bestD = d; best = p; }
        }
        if (best) {
          input.passTarget = best;
          input.passPressed = true;
        }
      }
    }
  });

  /* ---------- update ---------- */

  function update(dt) {
    game.time += dt;
    if (game.mutedNoteT > 0) game.mutedNoteT -= dt;
    /* Crowd excitement decays slowly after a goal. */
    var ce = window.Pitch.getCrowdEnergy();
    if (ce > 0 && game.phase !== 'goal') window.Pitch.setCrowdEnergy(Math.max(0, ce - dt * 0.12));

    if (game.phase === 'countdown') {
      var prev = Math.ceil(game.countdownT);
      game.countdownT -= dt;
      var now = Math.ceil(game.countdownT);
      if (now !== prev && now > 0) window.AudioSys.beep(false);
      if (game.countdownT <= 0) {
        game.phase = game.goldenGoal ? 'golden' : 'play';
        window.AudioSys.beep(true);
        window.AudioSys.whistle(1);
      }
      return;
    }

    if (game.phase === 'goal') {
      game.goalT -= dt;
      updateConfetti(dt);
      if (game.goalT <= 0) afterGoalKickoff();
      return;
    }

    if (game.phase !== 'play' && game.phase !== 'golden') return;
    if (game.paused) return;

    /* Match clock. */
    if (game.phase === 'play') {
      game.timeLeft -= dt;
      if (game.timeLeft <= 0) {
        game.timeLeft = 0;
        if (game.scoreHome === game.scoreAway) {
          game.goldenGoal = true;
          game.phase = 'golden';
          window.AudioSys.whistle(2);
        } else {
          endMatch();
          return;
        }
      }
    }

    window.Players.updatePlayers(game, dt, input);
    var result = game.ball.step(dt);
    if (result === 'goal-home') onGoal('away');   /* left goal: away scores */
    else if (result === 'goal-away') onGoal('home');
    else if (result === 'post') window.AudioSys.post();
    else if (result === 'wall') window.AudioSys.bounce();

    /* One-shot input flags, consumed. */
    input.shootReleased = false;
    input.passPressed = false;
    input.passTarget = null;
  }

  function updateConfetti(dt) {
    for (var i = game.confetti.length - 1; i >= 0; i--) {
      var c = game.confetti[i];
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      if (c.y > 730) game.confetti.splice(i, 1);
    }
  }

  /* ---------- drawing ---------- */

  function fmtClock() {
    if (game.phase === 'golden' || game.goldenGoal) return 'GOLDEN GOAL';
    var t = Math.max(0, Math.ceil(game.timeLeft));
    var m = Math.floor(t / 60);
    var s = t % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function drawScoreboard() {
    var w = 520, h = 46, x = (1280 - w) / 2, y = 6;
    ctx.save();
    ctx.fillStyle = 'rgba(12,8,28,0.88)';
    roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = '#ff7a1a';
    ctx.lineWidth = 2;
    roundRect(x, y, w, h, 10);
    ctx.stroke();
    ctx.textBaseline = 'middle';
    /* Home name + score. */
    ctx.font = 'bold 20px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ff9a3d';
    ctx.fillText('SENJA', x + 150, y + h / 2 + 1);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(game.scoreHome + ' — ' + game.scoreAway, x + w / 2, y + h / 2 + 1);
    ctx.textAlign = 'left';
    ctx.font = 'bold 20px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#c77dff';
    ctx.fillText('BAYANG', x + w - 150, y + h / 2 + 1);
    /* Clock, right of the board. */
    var cw = 150;
    ctx.fillStyle = game.goldenGoal ? '#ffd60a' : 'rgba(12,8,28,0.88)';
    roundRect(x + w + 10, y, cw, h, 10);
    ctx.fill();
    ctx.strokeStyle = game.goldenGoal ? '#ffd60a' : '#ff7a1a';
    roundRect(x + w + 10, y, cw, h, 10);
    ctx.stroke();
    ctx.fillStyle = game.goldenGoal ? '#241a00' : '#fff';
    ctx.font = 'bold ' + (game.goldenGoal ? 17 : 22) + 'px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(fmtClock(), x + w + 10 + cw / 2, y + h / 2 + 1);
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawStaminaBar() {
    if (game.phase !== 'play' && game.phase !== 'golden') return;
    var p = game.controlled;
    if (!p) return;
    var x = 40, y = 668, w = 190, h = 12;
    ctx.save();
    ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('SPRINT  #' + p.num, x, y - 12);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(x, y, w, h, 6);
    ctx.fill();
    var frac = p.stamina / 100;
    ctx.fillStyle = p.exhausted ? '#ff3b30' : (frac < 0.3 ? '#ffcc00' : '#7ee787');
    if (frac > 0) {
      roundRect(x + 1, y + 1, (w - 2) * frac, h - 2, 5);
      ctx.fill();
    }
    ctx.restore();
  }

  function overlayPanel(x, y, w, h) {
    ctx.save();
    ctx.fillStyle = 'rgba(10,6,26,0.82)';
    roundRect(x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = '#ff7a1a';
    ctx.lineWidth = 2.5;
    roundRect(x, y, w, h, 16);
    ctx.stroke();
    ctx.restore();
  }

  function drawButton(x, y, w, h, label, action) {
    ctx.save();
    ctx.fillStyle = '#ff7a1a';
    roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    roundRect(x, y, w, h, 10);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    ctx.restore();
    game.buttons.push({ x: x, y: y, w: w, h: h, action: action });
  }

  function drawTitle() {
    overlayPanel(290, 150, 700, 420);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ff9a3d';
    ctx.font = 'bold 64px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('SENJA STRIKERS', 640, 215);
    ctx.fillStyle = '#ffe9c9';
    ctx.font = 'bold 24px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('5-a-side street soccer di lapangan kampung', 640, 268);
    ctx.fillStyle = '#c9b8ff';
    ctx.font = '19px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('Senja Strikers (oranye) vs Bayang United (ungu)', 640, 302);
    ctx.fillStyle = '#fff';
    ctx.font = '18px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('WASD / panah — gerak      Spasi tahan — tembak', 640, 352);
    ctx.fillText('X — passing      Shift — sprint      klik rekan — passing', 640, 382);
    ctx.fillText('P — jeda      M — suara      R — ulang', 640, 412);
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 19px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('Pertandingan 2 menit — seri? Golden goal!', 640, 452);
    ctx.restore();
    drawButton(520, 490, 240, 52, '▶  KICK OFF', function () { startMatch(); });
  }

  function drawCountdown() {
    var n = Math.ceil(game.countdownT);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(10,6,26,0.55)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 120px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(n > 0 ? String(n) : 'GO!', 640, 360);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(game.goldenGoal ? 'GOLDEN GOAL — gol berikutnya menang!' : 'Siap-siap…', 640, 470);
    ctx.restore();
  }

  function drawGoalBanner() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var scorerName = game.goalScorer === 'home' ? 'SENJA STRIKERS' : 'BAYANG UNITED';
    var col = game.goalScorer === 'home' ? '#ff7a1a' : '#7b2fbe';
    ctx.fillStyle = 'rgba(10,6,26,0.45)';
    ctx.fillRect(0, 250, 1280, 190);
    ctx.fillStyle = col;
    ctx.font = 'bold 110px "Trebuchet MS", Verdana, sans-serif';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.strokeText('GOOOL!', 640, 320);
    ctx.fillText('GOOOL!', 640, 320);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 28px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(scorerName + '  •  ' + game.scoreHome + ' — ' + game.scoreAway, 640, 400);
    ctx.restore();
    drawConfetti();
  }

  function drawConfetti() {
    for (var i = 0; i < game.confetti.length; i++) {
      var c = game.confetti[i];
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.c;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
  }

  function drawFulltime() {
    overlayPanel(330, 150, 620, 420);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 54px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('FULL TIME', 640, 205);
    var winText = game.winner === 'draw' ? 'IMBANG!' :
      (game.winner === 'home' ? 'SENJA STRIKERS MENANG!' : 'BAYANG UNITED MENANG!');
    ctx.fillStyle = game.winner === 'home' ? '#ff9a3d' : '#c77dff';
    ctx.font = 'bold 30px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(winText, 640, 268);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 64px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(game.scoreHome + '  —  ' + game.scoreAway, 640, 345);
    ctx.fillStyle = '#ffe9c9';
    ctx.font = '19px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(game.goldenGoal ? 'Ditentukan lewat golden goal.' : 'Pertandingan 2 menit selesai.', 640, 405);
    ctx.fillStyle = '#c9b8ff';
    ctx.fillText('Terima kasih sudah main di lapangan kampung!', 640, 436);
    ctx.restore();
    drawButton(520, 490, 240, 52, '↻  MAIN LAGI (R)', function () { startMatch(); });
  }

  function drawPaused() {
    ctx.save();
    ctx.fillStyle = 'rgba(10,6,26,0.6)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 56px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('JEDA', 640, 330);
    ctx.font = '22px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('Tekan P untuk lanjut', 640, 390);
    ctx.restore();
  }

  function drawMutedNote() {
    if (!game.mutedNote || game.mutedNoteT <= 0) return;
    ctx.save();
    ctx.font = 'bold 16px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(game.mutedNote, 1240, 692);
    ctx.restore();
  }

  function draw() {
    game.buttons.length = 0;
    ctx.clearRect(0, 0, 1280, 720);
    window.Pitch.draw(ctx, game.time * 1000);
    game.ball.draw(ctx);
    window.Players.drawPlayers(ctx, game, game.time * 1000);
    drawScoreboard();
    drawStaminaBar();
    if (game.phase === 'title') drawTitle();
    else if (game.phase === 'countdown') drawCountdown();
    else if (game.phase === 'goal') drawGoalBanner();
    else if (game.phase === 'fulltime') drawFulltime();
    if (game.paused && (game.phase === 'play' || game.phase === 'golden')) drawPaused();
    drawMutedNote();
  }

  /* ---------- loop ---------- */

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!game.frozen) update(dt);
    else game.time += dt;
    draw();
    requestAnimationFrame(frame);
  }

  /* Staged screenshots (shots.js) run before the first frame. */
  if (window.Shots && window.Shots.apply) window.Shots.apply(game, startMatch);
  requestAnimationFrame(frame);
})();
