/* Senja Strikers — pitch.js
 * The kampung pitch at dusk: sunset sky, floodlights, the crowd in the
 * stands, striped grass and full pitch markings, both goals with nets.
 * Everything is drawn with canvas primitives — no image assets.
 */
(function () {
  'use strict';

  /* Pitch geometry, shared by ball.js, players.js and main.js. */
  window.PITCH = { x: 40, y: 150, w: 1200, h: 550, goalHalf: 75 };

  /* Deterministic crowd: a fixed-seed generator so every render matches. */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var CROWD_COLORS = ['#ffd166', '#ef476f', '#06d6a0', '#f8f9fa', '#ff9f1c', '#8ecae6', '#e07a5f', '#b5179e'];
  var crowd = [];
  (function buildCrowd() {
    var rnd = mulberry32(20261207);
    for (var row = 0; row < 4; row++) {
      for (var i = 0; i < 150; i++) {
        crowd.push({
          x: 30 + rnd() * 1220,
          y: 86 + row * 15 + rnd() * 5,
          c: CROWD_COLORS[Math.floor(rnd() * CROWD_COLORS.length)],
          ph: rnd() * Math.PI * 2,
          amp: 1 + rnd() * 2.5
        });
      }
    }
  })();

  /* crowdEnergy 0..1 is raised by main.js when a goal is scored. */
  var crowdEnergy = 0;

  function setCrowdEnergy(v) { crowdEnergy = Math.max(0, Math.min(1, v)); }
  function getCrowdEnergy() { return crowdEnergy; }

  function drawSky(ctx, time) {
    var g = ctx.createLinearGradient(0, 0, 0, 170);
    g.addColorStop(0, '#2b1055');
    g.addColorStop(0.45, '#7597de');
    g.addColorStop(0.72, '#ff7e5f');
    g.addColorStop(1, '#feb47b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1280, 170);
    /* Low sun sinking behind the stands. */
    var sunY = 118 + Math.sin(time * 0.0001) * 2;
    var sg = ctx.createRadialGradient(1020, sunY, 4, 1020, sunY, 90);
    sg.addColorStop(0, 'rgba(255,236,180,0.95)');
    sg.addColorStop(0.35, 'rgba(255,170,90,0.55)');
    sg.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(920, sunY - 95, 200, 190);
    ctx.beginPath();
    ctx.arc(1020, sunY, 26, 0, Math.PI * 2);
    ctx.fillStyle = '#ffdf9e';
    ctx.fill();
    /* A few early stars up high. */
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    var stars = [[60, 22], [180, 40], [320, 18], [470, 34], [640, 16], [820, 30], [1150, 24], [1230, 44]];
    for (var i = 0; i < stars.length; i++) {
      ctx.fillRect(stars[i][0], stars[i][1], 2, 2);
    }
  }

  function drawFloodlights(ctx, time) {
    /* Two towers; their cones wash the pitch in warm light. */
    var towers = [{ x: 90, y: 0 }, { x: 1190, y: 0 }];
    for (var i = 0; i < towers.length; i++) {
      var tx = towers[i].x;
      ctx.strokeStyle = '#3a3f5c';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(tx, 8);
      ctx.lineTo(tx, 74);
      ctx.stroke();
      ctx.fillStyle = '#22263d';
      ctx.fillRect(tx - 26, 2, 52, 14);
      ctx.fillStyle = '#fff6c9';
      for (var b = 0; b < 4; b++) {
        ctx.beginPath();
        ctx.arc(tx - 18 + b * 12, 9, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      var cone = ctx.createLinearGradient(tx, 20, tx, 200);
      cone.addColorStop(0, 'rgba(255,244,190,0.20)');
      cone.addColorStop(1, 'rgba(255,244,190,0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(tx - 20, 18);
      ctx.lineTo(tx + 20, 18);
      ctx.lineTo(tx + 150, 210);
      ctx.lineTo(tx - 150, 210);
      ctx.closePath();
      ctx.fill();
    }
    void time;
  }

  function drawCrowd(ctx, time) {
    /* Stand base. */
    ctx.fillStyle = '#241a3d';
    ctx.fillRect(0, 74, 1280, 76);
    ctx.fillStyle = '#31254f';
    ctx.fillRect(0, 74, 1280, 6);
    /* Spectators: dots that hop when the crowd is excited. */
    for (var i = 0; i < crowd.length; i++) {
      var s = crowd[i];
      var hop = crowdEnergy * s.amp * Math.abs(Math.sin(time * 0.012 + s.ph)) * 7;
      ctx.beginPath();
      ctx.arc(s.x, s.y - hop, 4.4, 0, Math.PI * 2);
      ctx.fillStyle = s.c;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(s.x, s.y - hop + 6.5, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fill();
    }
    /* Banners strung along the stand. */
    ctx.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ff7a1a';
    ctx.fillRect(120, 128, 190, 20);
    ctx.fillStyle = '#fff';
    ctx.fillText('SENJA STRIKERS', 215, 138);
    ctx.fillStyle = '#7b2fbe';
    ctx.fillRect(970, 128, 190, 20);
    ctx.fillStyle = '#fff';
    ctx.fillText('BAYANG UNITED', 1065, 138);
  }

  function drawGrass(ctx) {
    var P = window.PITCH;
    /* Mown stripes. */
    var stripes = 12;
    for (var i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 ? '#2f9e4f' : '#2a8f47';
      ctx.fillRect(P.x + (P.w / stripes) * i, P.y, P.w / stripes + 1, P.h);
    }
    /* Worn patches near the goals, kampung style. */
    ctx.fillStyle = 'rgba(190,160,90,0.18)';
    ctx.beginPath();
    ctx.ellipse(P.x + 90, P.y + P.h / 2, 120, 90, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(P.x + P.w - 90, P.y + P.h / 2, 120, 90, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawLines(ctx) {
    var P = window.PITCH;
    var cx = P.x + P.w / 2, cy = P.y + P.h / 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    /* Boundary. */
    ctx.strokeRect(P.x, P.y, P.w, P.h);
    /* Halfway line + centre circle + spot. */
    ctx.beginPath();
    ctx.moveTo(cx, P.y);
    ctx.lineTo(cx, P.y + P.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    /* Penalty boxes, six-yard boxes, arcs and spots, both ends. */
    var sides = [1, -1];
    for (var s = 0; s < sides.length; s++) {
      var dir = sides[s];
      var gx = dir === 1 ? P.x : P.x + P.w;
      var boxX = dir === 1 ? P.x : P.x + P.w - 168;
      ctx.strokeRect(boxX, cy - 150, 168, 300);
      var sixX = dir === 1 ? P.x : P.x + P.w - 72;
      ctx.strokeRect(sixX, cy - 88, 72, 176);
      /* Penalty arc. */
      ctx.beginPath();
      var px = dir === 1 ? P.x + 118 : P.x + P.w - 118;
      var a0 = dir === 1 ? -0.93 : Math.PI - 0.93;
      var a1 = dir === 1 ? 0.93 : Math.PI + 0.93;
      ctx.arc(px, cy, 92, a0, a1);
      ctx.stroke();
      /* Penalty spot. */
      ctx.beginPath();
      ctx.arc(px, cy, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      void gx;
    }
    /* Corner arcs. */
    var corners = [
      [P.x, P.y, 0], [P.x + P.w, P.y, Math.PI / 2],
      [P.x + P.w, P.y + P.h, Math.PI], [P.x, P.y + P.h, -Math.PI / 2]
    ];
    for (var c = 0; c < corners.length; c++) {
      ctx.beginPath();
      ctx.arc(corners[c][0], corners[c][1], 18, corners[c][2], corners[c][2] + Math.PI / 2);
      ctx.stroke();
    }
  }

  function drawGoals(ctx) {
    var P = window.PITCH;
    var cy = P.y + P.h / 2;
    var gh = P.goalHalf;
    var ends = [
      { x: P.x, dir: -1 },       /* home goal, left */
      { x: P.x + P.w, dir: 1 }  /* away goal, right */
    ];
    for (var e = 0; e < ends.length; e++) {
      var gx = ends[e].x, dir = ends[e].dir;
      var nx = gx + dir * 34; /* back of the net */
      /* Net: translucent white mesh. */
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.moveTo(gx, cy - gh);
      ctx.lineTo(nx, cy - gh - 10);
      ctx.lineTo(nx, cy + gh + 10);
      ctx.lineTo(gx, cy + gh);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1;
      for (var i = 0; i <= 6; i++) {
        var yy = cy - gh + (2 * gh * i) / 6;
        ctx.beginPath();
        ctx.moveTo(gx, yy);
        ctx.lineTo(nx, cy - gh - 10 + ((2 * gh + 20) * i) / 6);
        ctx.stroke();
      }
      for (var j = 0; j <= 3; j++) {
        var xx = gx + dir * (34 * j) / 3;
        var topY = cy - gh - 10 * (j / 3);
        var botY = cy + gh + 10 * (j / 3);
        ctx.beginPath();
        ctx.moveTo(xx, topY);
        ctx.lineTo(xx, botY);
        ctx.stroke();
      }
      /* Posts and crossbar. */
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(gx, cy - gh);
      ctx.lineTo(gx, cy + gh);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(gx, cy - gh);
      ctx.lineTo(nx, cy - gh - 10);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(gx, cy + gh);
      ctx.lineTo(nx, cy + gh + 10);
      ctx.stroke();
      /* Post caps: the two points the ball can ping off. */
      ctx.fillStyle = '#ffdd55';
      ctx.beginPath();
      ctx.arc(gx, cy - gh, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(gx, cy + gh, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch(ctx, time) {
    drawSky(ctx, time);
    drawFloodlights(ctx, time);
    drawCrowd(ctx, time);
    drawGrass(ctx);
    drawLines(ctx);
    drawGoals(ctx);
  }

  window.Pitch = {
    draw: drawPitch,
    setCrowdEnergy: setCrowdEnergy,
    getCrowdEnergy: getCrowdEnergy
  };
})();
