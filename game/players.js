/* Senja Strikers — players.js
 * The ten players: movement, stamina and sprint, dribbling, passing,
 * charged shooting, tackles, and the AI — teammates opening space,
 * opponents pressing, and goalkeepers that read the shot.
 */
(function () {
  'use strict';

  var P = null; /* window.PITCH, resolved lazily */
  function pitch() { if (!P) P = window.PITCH; return P; }

  var HOME_COLOR = '#ff7a1a';
  var HOME_DARK = '#c85a00';
  var AWAY_COLOR = '#7b2fbe';
  var AWAY_DARK = '#5a1f8f';
  var GK_HOME_COLOR = '#ffd60a';
  var GK_AWAY_COLOR = '#06d6a0';

  function Player(team, role, num, fx, fy) {
    this.team = team;            /* 'home' | 'away' */
    this.role = role;            /* 'GK' | 'DF' | 'FW' */
    this.num = num;
    this.homeX = fx;             /* formation anchor, 0..1 across the pitch */
    this.homeY = fy;
    this.x = 0; this.y = 0;
    this.vx = 0; this.vy = 0;
    this.r = 14;
    this.faceX = team === 'home' ? 1 : -1;
    this.faceY = 0;
    this.speed = role === 'GK' ? 215 : (role === 'FW' ? 265 : 245);
    this.stamina = 100;
    this.sprinting = false;
    this.exhausted = false;
    this.charge = 0;             /* shot charge 0..1 while Space is held */
    this.charging = false;
    this.kickCd = 0;
    this.stealCd = 0;
    this.collectCd = 0;          /* brief no-collect window after a kick */
    this.stumble = 0;
    this.controlled = false;
  }

  Player.prototype.color = function () {
    if (this.role === 'GK') return this.team === 'home' ? GK_HOME_COLOR : GK_AWAY_COLOR;
    return this.team === 'home' ? HOME_COLOR : AWAY_COLOR;
  };

  Player.prototype.dark = function () {
    if (this.role === 'GK') return this.team === 'home' ? '#a68a00' : '#04966f';
    return this.team === 'home' ? HOME_DARK : AWAY_DARK;
  };

  function createTeams() {
    var home = [
      new Player('home', 'GK', 1, 0.055, 0.50),
      new Player('home', 'DF', 2, 0.24, 0.28),
      new Player('home', 'DF', 3, 0.24, 0.72),
      new Player('home', 'FW', 9, 0.44, 0.36),
      new Player('home', 'FW', 10, 0.44, 0.64)
    ];
    var away = [
      new Player('away', 'GK', 1, 0.055, 0.50),
      new Player('away', 'DF', 4, 0.24, 0.28),
      new Player('away', 'DF', 5, 0.24, 0.72),
      new Player('away', 'FW', 7, 0.44, 0.36),
      new Player('away', 'FW', 11, 0.44, 0.64)
    ];
    return { home: home, away: away };
  }

  function allPlayers(game) { return game.home.concat(game.away); }

  /* Place every player on a kickoff formation. kickoffTeam takes the centre. */
  function resetKickoff(game, kickoffTeam) {
    var Pt = pitch();
    function place(list, flip) {
      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        var fx = flip ? 1 - p.homeX : p.homeX;
        var fy = p.homeY;
        p.x = Pt.x + Pt.w * fx;
        p.y = Pt.y + Pt.h * fy;
        p.vx = 0; p.vy = 0;
        p.faceX = flip ? -1 : 1; p.faceY = 0;
        p.stamina = 100; p.charge = 0; p.charging = false;
        p.kickCd = 0; p.stealCd = 0; p.collectCd = 0; p.stumble = 0;
      }
    }
    place(game.home, false);
    place(game.away, true);
    /* The kickoff taker stands on the ball at the centre spot. */
    var taker = kickoffTeam === 'home' ? game.home[3] : game.away[3];
    taker.x = Pt.x + Pt.w / 2 - (kickoffTeam === 'home' ? 26 : -26);
    taker.y = Pt.y + Pt.h / 2;
    game.ball.reset(Pt.x + Pt.w / 2, Pt.y + Pt.h / 2);
    game.ball.owner = taker;
    game.ball.lastTouch = taker;
    game.controlled = kickoffTeam === 'home' ? taker : game.home[3];
    for (var j = 0; j < game.home.length; j++) game.home[j].controlled = false;
    for (var k = 0; k < game.away.length; k++) game.away[k].controlled = false;
    game.controlled.controlled = true;
  }

  function dist(a, b) {
    var dx = a.x - b.x, dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function moveToward(p, tx, ty, dt, speedMul) {
    var dx = tx - p.x, dy = ty - p.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d < 3) { p.vx *= 0.8; p.vy *= 0.8; return; }
    var sp = p.speed * (speedMul || 1);
    if (p.stumble > 0) sp *= 0.45;
    p.vx = (dx / d) * sp;
    p.vy = (dy / d) * sp;
    p.faceX = dx / d;
    p.faceY = dy / d;
  }

  function applyMove(p, dt) {
    var Pt = pitch();
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    /* Keep everyone on the pitch (goalkeepers stay in their own third). */
    var minX = Pt.x + p.r, maxX = Pt.x + Pt.w - p.r;
    if (p.role === 'GK') {
      if (p.team === 'home') { maxX = Pt.x + Pt.w * 0.16; }
      else { minX = Pt.x + Pt.w * 0.84; }
    }
    if (p.x < minX) p.x = minX;
    if (p.x > maxX) p.x = maxX;
    if (p.y < Pt.y + p.r) p.y = Pt.y + p.r;
    if (p.y > Pt.y + Pt.h - p.r) p.y = Pt.y + Pt.h - p.r;
  }

  function updateStamina(p, dt, wantSprint) {
    var moving = Math.abs(p.vx) > 20 || Math.abs(p.vy) > 20;
    p.sprinting = false;
    if (wantSprint && moving && !p.exhausted && p.stamina > 1) {
      p.sprinting = true;
      p.stamina -= 30 * dt;
      if (p.stamina <= 0) { p.stamina = 0; p.exhausted = true; }
    } else {
      p.stamina += 17 * dt;
      if (p.stamina > 100) p.stamina = 100;
      if (p.exhausted && p.stamina > 28) p.exhausted = false;
    }
  }

  function goalCenter(team) {
    var Pt = pitch();
    var cy = Pt.y + Pt.h / 2;
    /* The goal this team attacks. */
    return team === 'home'
      ? { x: Pt.x + Pt.w, y: cy }
      : { x: Pt.x, y: cy };
  }

  function ownGoalCenter(team) {
    var Pt = pitch();
    var cy = Pt.y + Pt.h / 2;
    return team === 'home'
      ? { x: Pt.x, y: cy }
      : { x: Pt.x + Pt.w, y: cy };
  }

  /* Shoot toward the far post from the keeper: charge sets the power. */
  function shoot(game, p) {
    var ball = game.ball;
    var target = goalCenter(p.team);
    var Pt = pitch();
    var cy = Pt.y + Pt.h / 2;
    /* Aim away from the keeper: pick the post farther from the keeper. */
    var keeper = p.team === 'home' ? game.away[0] : game.home[0];
    var farPost = Math.abs(keeper.y - (cy - Pt.goalHalf + 12)) > Math.abs(keeper.y - (cy + Pt.goalHalf - 12))
      ? cy - Pt.goalHalf + 14 : cy + Pt.goalHalf - 14;
    var aimY = target.y * 0.35 + farPost * 0.65;
    var dx = target.x - p.x, dy = aimY - p.y;
    var d = Math.sqrt(dx * dx + dy * dy) || 1;
    var power = 0.45 + 0.55 * p.charge;
    var speed = 520 + 620 * power;
    ball.kick((dx / d) * speed, (dy / d) * speed, p);
    window.AudioSys.kick(power);
    p.kickCd = 0.35;
    p.charge = 0;
    p.charging = false;
  }

  /* Pass to the best teammate: the clicked one, else the one most in the
   * direction the player faces, weighted toward players making a run. */
  function pass(game, p, target) {
    var ball = game.ball;
    var mates = (p.team === 'home' ? game.home : game.away).filter(function (m) { return m !== p; });
    var best = target || null;
    var bestScore = -1e9;
    if (!best) {
      for (var i = 0; i < mates.length; i++) {
        var m = mates[i];
        var dx = m.x - p.x, dy = m.y - p.y;
        var d = Math.sqrt(dx * dx + dy * dy) || 1;
        var align = (dx / d) * p.faceX + (dy / d) * p.faceY;
        var forward = p.team === 'home' ? dx : -dx;
        var score = align * 2 + (forward / d) * 0.8 - d * 0.0012;
        if (score > bestScore) { bestScore = score; best = m; }
      }
    }
    if (!best) return;
    /* Lead the receiver slightly. */
    var tx = best.x + best.vx * 0.18;
    var ty = best.y + best.vy * 0.18;
    var dx2 = tx - p.x, dy2 = ty - p.y;
    var d2 = Math.sqrt(dx2 * dx2 + dy2 * dy2) || 1;
    var speed = Math.min(640, 300 + d2 * 0.9);
    ball.kick((dx2 / d2) * speed, (dy2 / d2) * speed, p);
    window.AudioSys.pass();
    p.kickCd = 0.3;
    /* The receiver drifts toward the ball to collect it. */
    best.receiveHint = 0.6;
  }

  /* One AI step for a non-controlled outfield player. */
  function aiOutfield(game, p, dt) {
    var Pt = pitch();
    var ball = game.ball;
    var mates = p.team === 'home' ? game.home : game.away;
    var foes = p.team === 'home' ? game.away : game.home;

    /* The carrier decides: shoot when close, pass when pressed, else
     * dribble up-field. Without this the AI would never attack. */
    if (ball.owner === p) {
      p.aiT = (p.aiT || 0) + dt;
      var goal = goalCenter(p.team);
      var gd = Math.sqrt((goal.x - p.x) * (goal.x - p.x) + (goal.y - p.y) * (goal.y - p.y));
      if (gd < 330 && p.kickCd <= 0) {
        p.charge = 0.6 + Math.random() * 0.4;
        shoot(game, p);
        p.aiT = 0;
        return;
      }
      var nearFoe = 1e9;
      for (var f = 0; f < foes.length; f++) {
        var fd = dist(foes[f], p);
        if (fd < nearFoe) nearFoe = fd;
      }
      if (p.aiT > 1.2 && (nearFoe < 75 || Math.random() < 0.4)) {
        pass(game, p, null);
        p.aiT = 0;
        return;
      }
      moveToward(p, goal.x, p.y + (goal.y - p.y) * 0.25, dt, 1.0);
      return;
    }

    var hasBall = ball.owner && ball.owner.team === p.team;
    var oppHasBall = ball.owner && ball.owner.team !== p.team;
    var ballLoose = !ball.owner;

    /* Formation anchor, shifted toward the ball so the shape follows play. */
    var flip = p.team === 'away';
    var ax = Pt.x + Pt.w * (flip ? 1 - p.homeX : p.homeX);
    var ay = Pt.y + Pt.h * p.homeY;
    var shift = 0.30;
    ax += (ball.x - (Pt.x + Pt.w / 2)) * shift * (flip ? -0.4 : 0.4) * 0.4;
    ay += (ball.y - (Pt.y + Pt.h / 2)) * shift * 0.35;

    /* Nearest mate to the ball (excluding the keeper) chases a loose ball. */
    var nearestMate = null, nearestD = 1e9;
    for (var i = 0; i < mates.length; i++) {
      if (mates[i].role === 'GK') continue;
      var d = dist(mates[i], ball);
      if (d < nearestD) { nearestD = d; nearestMate = mates[i]; }
    }
    var nearestFoe = null, foeD = 1e9;
    for (var j = 0; j < foes.length; j++) {
      if (foes[j].role === 'GK') continue;
      var d2 = dist(foes[j], ball);
      if (d2 < foeD) { foeD = d2; nearestFoe = foes[j]; }
    }

    if (ballLoose && nearestMate === p && nearestD < 420) {
      moveToward(p, ball.x, ball.y, dt, 1.08);
      return;
    }
    if (oppHasBall) {
      if (nearestFoe === p) {
        /* Press the carrier, aiming slightly goal-side of him. */
        var carrier = ball.owner;
        var gx = goalCenter(p.team).x;
        var pressX = carrier.x + (carrier.x < gx ? 6 : -6);
        moveToward(p, pressX, carrier.y, dt, 1.12);
        return;
      }
      /* Second defender cuts the passing lane to the most dangerous mate. */
      moveToward(p, ax, ay, dt, 0.95);
      return;
    }
    if (hasBall && ball.owner !== p) {
      /* Support run: push up-field into space away from the carrier. */
      var dir = p.team === 'home' ? 1 : -1;
      var runX = ax + dir * 90;
      var runY = ay + (p.homeY < 0.5 ? -46 : 46);
      moveToward(p, runX, runY, dt, 0.95);
      return;
    }
    moveToward(p, ax, ay, dt, 0.9);
  }

  /* Goalkeeper: hold the line, shuffle with the ball, dive at fast shots. */
  function aiKeeper(game, p, dt) {
    var Pt = pitch();
    var ball = game.ball;
    var own = ownGoalCenter(p.team);
    var cy = Pt.y + Pt.h / 2;
    /* A keeper that caught the ball clears it up-field after a beat —
     * never stands on it while the game waits. */
    if (ball.owner === p) {
      p.holdT = (p.holdT || 0) + dt;
      if (p.holdT > 0.7) {
        p.holdT = 0;
        var dir = p.team === 'home' ? 1 : -1;
        ball.kick(dir * 540, (Math.random() - 0.5) * 380, p);
        window.AudioSys.kick(0.5);
      }
      return;
    }
    p.holdT = 0;
    var ballSpeed = ball.speed();
    var shotComing = !ball.owner && ballSpeed > 420 &&
      ((p.team === 'home' && ball.vx < 0) || (p.team === 'away' && ball.vx > 0));
    if (shotComing) {
      /* Dive: rush the ball's line. */
      var t = Math.abs((own.x - ball.x) / (ball.vx || 1));
      var iy = ball.y + ball.vy * Math.min(t, 0.6);
      moveToward(p, own.x + (p.team === 'home' ? 26 : -26), Math.max(cy - 95, Math.min(cy + 95, iy)), dt, 1.55);
      return;
    }
    /* Shuffle along the goal line, between ball and goal centre. */
    var k = Math.max(-1, Math.min(1, (ball.y - cy) / 260));
    var tx = own.x + (p.team === 'home' ? 22 : -22);
    var ty = cy + k * 62;
    moveToward(p, tx, ty, dt, 1.0);
  }

  /* Try to collect a loose ball, or tackle a carrier. Called for every
   * player each step; returns true when a steal happened. */
  function contestBall(game, p, dt) {
    var ball = game.ball;
    if (p.kickCd > 0) p.kickCd -= dt;
    if (p.stealCd > 0) p.stealCd -= dt;
    if (p.collectCd > 0) p.collectCd -= dt;
    if (p.stumble > 0) p.stumble -= dt;
    var d = dist(p, ball);
    if (ball.owner === p) return false;
    if (ball.owner) {
      /* Tackle the carrier. */
      if (ball.owner.team !== p.team && d < p.r + ball.r + 6 && p.stealCd <= 0) {
        p.stealCd = 0.55;
        if (Math.random() < 0.5) {
          var carrier = ball.owner;
          var ang = Math.atan2(ball.y - p.y, ball.x - p.x) + (Math.random() - 0.5) * 1.2;
          ball.kick(Math.cos(ang) * 260, Math.sin(ang) * 260, p);
          carrier.stumble = 0.5;
          carrier.charging = false;
          carrier.charge = 0;
          return true;
        }
      }
      return false;
    }
    /* Loose ball: collect it (not during your own kick's no-collect window). */
    if (d < p.r + ball.r + 4 && p.collectCd <= 0) {
      ball.owner = p;
      ball.lastTouch = p;
      ball.vx = 0; ball.vy = 0;
      return true;
    }
    return false;
  }

  /* Switch control to the home outfield player best placed to play the ball. */
  function autoSwitch(game) {
    var ball = game.ball;
    if (ball.owner && ball.owner.team === 'home') {
      setControlled(game, ball.owner);
      return;
    }
    var best = null, bestD = 1e9;
    for (var i = 0; i < game.home.length; i++) {
      var p = game.home[i];
      if (p.role === 'GK') continue;
      var d = dist(p, ball);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (best) setControlled(game, best);
  }

  function setControlled(game, p) {
    if (game.controlled === p) return;
    for (var i = 0; i < game.home.length; i++) game.home[i].controlled = false;
    game.controlled = p;
    p.controlled = true;
  }

  /* Main per-frame update for all players. input is read by main.js. */
  function updatePlayers(game, dt, input) {
    var players = allPlayers(game);
    var ball = game.ball;

    /* Control switch: the carrier, or the nearest home outfielder. */
    if (game.phase === 'play' || game.phase === 'golden') autoSwitch(game);

    for (var i = 0; i < players.length; i++) {
      var p = players[i];
      if (p.controlled && (game.phase === 'play' || game.phase === 'golden')) {
        /* Human control. */
        var mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        var my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
        var len = Math.sqrt(mx * mx + my * my) || 1;
        var sprinting = input.sprint && (mx !== 0 || my !== 0);
        updateStamina(p, dt, sprinting);
        var sp = p.speed * (p.sprinting ? 1.5 : 1);
        if (ball.owner === p) sp *= 0.88; /* dribbling is slower */
        if (p.stumble > 0) sp *= 0.45;
        p.vx = (mx / len) * sp * (mx || my ? 1 : 0);
        p.vy = (my / len) * sp * (mx || my ? 1 : 0);
        if (mx || my) { p.faceX = mx / len; p.faceY = my / len; }
        /* Shot charge: hold Space, release to shoot. */
        if (ball.owner === p) {
          if (input.shootHeld) {
            p.charging = true;
            p.charge = Math.min(1, p.charge + dt / 0.7);
          } else if (p.charging && input.shootReleased) {
            shoot(game, p);
          } else if (!input.shootHeld) {
            p.charging = false;
            p.charge = 0;
          }
          if (input.passPressed) pass(game, p, input.passTarget);
        }
      } else if (p.role === 'GK') {
        updateStamina(p, dt, false);
        aiKeeper(game, p, dt);
      } else {
        updateStamina(p, dt, false);
        aiOutfield(game, p, dt);
      }
      if (p.receiveHint > 0) p.receiveHint -= dt;
      applyMove(p, dt);
    }

    /* Ball contests after everyone moved. */
    for (var j = 0; j < players.length; j++) contestBall(game, players[j], dt);

    /* Separation so players never stack on one spot. */
    for (var a = 0; a < players.length; a++) {
      for (var b = a + 1; b < players.length; b++) {
        var pa = players[a], pb = players[b];
        var dx = pb.x - pa.x, dy = pb.y - pa.y;
        var d = Math.sqrt(dx * dx + dy * dy);
        var min = pa.r + pb.r - 2;
        if (d > 0 && d < min) {
          var push = (min - d) / 2;
          var nx = dx / d, ny = dy / d;
          pa.x -= nx * push; pa.y -= ny * push;
          pb.x += nx * push; pb.y += ny * push;
        }
      }
    }
  }

  function drawPlayer(ctx, p, time) {
    /* Shadow. */
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + p.r + 4, p.r * 0.95, p.r * 0.36, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.fill();
    /* Body: kit circle with a darker ring, facing tick, shirt number. */
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = p.color();
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = p.dark();
    ctx.stroke();
    /* Facing tick. */
    ctx.beginPath();
    ctx.moveTo(p.x + p.faceX * (p.r - 2), p.y + p.faceY * (p.r - 2));
    ctx.lineTo(p.x + p.faceX * (p.r + 5), p.y + p.faceY * (p.r + 5));
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.stroke();
    /* Shirt number. */
    ctx.font = 'bold 12px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    /* Controlled marker: a bouncing chevron above the player. */
    if (p.controlled) {
      var bob = Math.sin(time * 0.006) * 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - p.r - 12 + bob);
      ctx.lineTo(p.x - 7, p.y - p.r - 20 + bob);
      ctx.lineTo(p.x + 7, p.y - p.r - 20 + bob);
      ctx.closePath();
      ctx.fillStyle = '#ffe14d';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#7a5b00';
      ctx.stroke();
    }
    /* Shot charge bar above the carrier while charging. */
    if (p.charging && p.charge > 0) {
      var w = 40;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - w / 2, p.y - p.r - 30, w, 7);
      ctx.fillStyle = p.charge > 0.66 ? '#ff3b30' : (p.charge > 0.33 ? '#ffcc00' : '#7ee787');
      ctx.fillRect(p.x - w / 2 + 1, p.y - p.r - 29, (w - 2) * p.charge, 5);
    }
  }

  function drawPlayers(ctx, game, time) {
    var players = allPlayers(game);
    /* Draw away first so the home side reads on top near the ball. */
    var order = players.slice().sort(function (a, b) { return a.y - b.y; });
    for (var i = 0; i < order.length; i++) drawPlayer(ctx, order[i], time);
  }

  window.Players = {
    createTeams: createTeams,
    resetKickoff: resetKickoff,
    updatePlayers: updatePlayers,
    drawPlayers: drawPlayers,
    setControlled: setControlled,
    goalCenter: goalCenter,
    allPlayers: allPlayers
  };
})();
