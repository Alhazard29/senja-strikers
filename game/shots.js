/* Senja Strikers — shots.js
 * Staged scenes for the four screenshots. Read from ?shot=cover|title|
 * goal|fulltime and applied once, before the first frame, by main.js.
 * The game itself is untouched: these poses only set state and freeze the
 * update loop so each screenshot is a stable render of the real code.
 */
(function () {
  'use strict';

  var params = new URLSearchParams(window.location.search);
  var shot = params.get('shot') || '';
  window.__shot = shot;

  var PITCH = null;
  function pitch() { if (!PITCH) PITCH = window.PITCH; return PITCH; }

  function place(game, team, spots) {
    /* spots: [playerIndex, xFrac, yFrac, faceX, faceY] across the pitch. */
    var Pt = pitch();
    var list = team === 'home' ? game.home : game.away;
    for (var i = 0; i < spots.length; i++) {
      var s = spots[i];
      var p = list[s[0]];
      p.x = Pt.x + Pt.w * s[1];
      p.y = Pt.y + Pt.h * s[2];
      p.vx = 0; p.vy = 0;
      p.faceX = s[3] || (team === 'home' ? 1 : -1);
      p.faceY = s[4] || 0;
      p.stamina = 100;
      p.charging = false;
      p.charge = 0;
    }
  }

  function freeze(game) {
    game.frozen = true;
    game.paused = false;
  }

  function stageCover(game) {
    /* Mid-match action: Senja lead 1-0, 01:12 left, a shot flying at the
     * Bayang goal while their keeper dives. */
    game.phase = 'play';
    game.scoreHome = 1;
    game.scoreAway = 0;
    game.timeLeft = 72;
    game.goldenGoal = false;
    game.winner = null;
    window.Pitch.setCrowdEnergy(0.35);
    place(game, 'home', [
      [0, 0.06, 0.50, 1, 0],   /* keeper on his line */
      [1, 0.30, 0.26, 1, 0],
      [2, 0.32, 0.74, 1, 0],
      [3, 0.62, 0.55, 1, -0.2], /* the shooter, follow-through */
      [4, 0.50, 0.30, 1, 0.2]
    ]);
    place(game, 'away', [
      [0, 0.94, 0.62, -1, 0.3], /* keeper diving toward the ball */
      [1, 0.72, 0.30, -1, 0],
      [2, 0.74, 0.72, -1, 0],
      [3, 0.58, 0.42, -1, 0],
      [4, 0.45, 0.66, -1, 0]
    ]);
    var shooter = game.home[3];
    window.Players.setControlled(game, shooter);
    /* Ball: loose, fast, on its way to the top corner, trail visible. */
    var Pt = pitch();
    game.ball.reset(Pt.x + Pt.w * 0.78, Pt.y + Pt.h * 0.44);
    game.ball.vx = 720;
    game.ball.vy = -140;
    game.ball.lastTouch = shooter;
    for (var i = 0; i < 12; i++) {
      game.ball.trail.push({
        x: game.ball.x - i * 26,
        y: game.ball.y + i * 5
      });
    }
    freeze(game);
  }

  function stageTitle(game) {
    /* The title screen over the kickoff formation. */
    game.phase = 'title';
    game.scoreHome = 0;
    game.scoreAway = 0;
    game.timeLeft = 120;
    window.Players.resetKickoff(game, 'home');
    window.Pitch.setCrowdEnergy(0.15);
    freeze(game);
  }

  function stageGoal(game) {
    /* The moment after Senja's second: GOAL banner, confetti, the crowd
     * on its feet, the ball in the back of the net. */
    game.phase = 'goal';
    game.goalScorer = 'home';
    game.scoreHome = 2;
    game.scoreAway = 1;
    game.timeLeft = 34;
    game.goalT = 99; /* frozen, so the banner never times out */
    window.Pitch.setCrowdEnergy(1);
    var Pt = pitch();
    /* Ball in the net. */
    game.ball.reset(Pt.x + Pt.w - 18, Pt.y + Pt.h / 2 - 20);
    game.ball.vx = 0;
    game.ball.vy = 0;
    /* Home players rushing to celebrate near the goal. */
    place(game, 'home', [
      [0, 0.10, 0.50, 1, 0],
      [1, 0.78, 0.30, 1, 0],
      [2, 0.80, 0.68, 1, 0],
      [3, 0.88, 0.42, 1, 0],
      [4, 0.84, 0.58, 1, 0]
    ]);
    place(game, 'away', [
      [0, 0.93, 0.60, -1, 0],
      [1, 0.70, 0.28, -1, 0],
      [2, 0.72, 0.74, -1, 0],
      [3, 0.55, 0.40, -1, 0],
      [4, 0.50, 0.66, -1, 0]
    ]);
    window.Players.setControlled(game, game.home[3]);
    /* Confetti already in the air (frozen mid-fall). Positions from a
     * fixed-seed generator so the shot is identical every run. */
    var colors = ['#ff7a1a', '#ffd60a', '#7b2fbe', '#06d6a0', '#ffffff', '#ef476f'];
    var rnd = (function (seed) {
      var a = seed >>> 0;
      return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        var t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    })(77);
    for (var i = 0; i < 130; i++) {
      game.confetti.push({
        x: 60 + rnd() * 1160,
        y: rnd() * 380,
        vx: 0, vy: 0,
        w: 6 + Math.floor(rnd() * 5),
        h: 4 + Math.floor(rnd() * 4),
        c: colors[i % colors.length],
        rot: rnd() * Math.PI,
        vr: 0
      });
    }
    freeze(game);
  }

  function stageFulltime(game) {
    /* Full time: Senja win 3-2, decided by a golden goal. */
    game.phase = 'fulltime';
    game.winner = 'home';
    game.scoreHome = 3;
    game.scoreAway = 2;
    game.timeLeft = 0;
    game.goldenGoal = true;
    window.Pitch.setCrowdEnergy(0.6);
    place(game, 'home', [
      [0, 0.30, 0.50, 1, 0],
      [1, 0.42, 0.34, 1, 0],
      [2, 0.44, 0.66, 1, 0],
      [3, 0.52, 0.44, 1, 0],
      [4, 0.50, 0.58, 1, 0]
    ]);
    place(game, 'away', [
      [0, 0.90, 0.50, -1, 0],
      [1, 0.72, 0.30, -1, 0],
      [2, 0.74, 0.70, -1, 0],
      [3, 0.62, 0.40, -1, 0],
      [4, 0.60, 0.62, -1, 0]
    ]);
    var Pt = pitch();
    game.ball.reset(Pt.x + Pt.w / 2, Pt.y + Pt.h / 2 + 60);
    window.Players.setControlled(game, game.home[3]);
    freeze(game);
  }

  function apply(game /*, startMatch */) {
    if (shot === 'cover') stageCover(game);
    else if (shot === 'title') stageTitle(game);
    else if (shot === 'goal') stageGoal(game);
    else if (shot === 'fulltime') stageFulltime(game);
    /* No ?shot= : the game starts normally on its title screen. */
  }

  window.Shots = { apply: apply, shot: shot };
})();
