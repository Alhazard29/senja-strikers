/* Senja Strikers — ball.js
 * The ball: position, velocity, friction, post bounces, goal detection,
 * and a motion trail when it travels fast. Pure canvas, no assets.
 */
(function () {
  'use strict';

  /* Pitch geometry is shared with pitch.js / players.js via window.PITCH. */
  function pitch() { return window.PITCH; }

  function Ball() {
    this.x = 640;
    this.y = 410;
    this.vx = 0;
    this.vy = 0;
    this.r = 11;
    this.owner = null;   /* player object currently dribbling, or null */
    this.lastTouch = null;
    this.trail = [];     /* recent positions for the speed trail */
    this.spin = 0;
  }

  Ball.prototype.reset = function (x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.owner = null;
    this.lastTouch = null;
    this.trail.length = 0;
    this.spin = 0;
  };

  Ball.prototype.kick = function (vx, vy, kicker) {
    this.owner = null;
    this.vx = vx;
    this.vy = vy;
    this.lastTouch = kicker || null;
    /* The kicker cannot instantly re-collect his own kick: give the ball
     * a moment to leave his feet, or every pass and shot dies at once. */
    if (kicker) kicker.collectCd = 0.35;
  };

  Ball.prototype.speed = function () {
    return Math.sqrt(this.vx * this.vx + this.vy * this.vy);
  };

  /* One physics step. Returns 'goal-home' | 'goal-away' | 'post' | null.
   * The pitch walls bounce the ball (street soccer: no throw-ins) except
   * inside a goal mouth, where crossing the line is a goal. */
  Ball.prototype.step = function (dt) {
    var P = pitch();
    if (this.owner) {
      /* Dribbling: the ball rides just ahead of its carrier. */
      var o = this.owner;
      var fx = o.faceX, fy = o.faceY;
      this.x = o.x + fx * (o.r + this.r + 2);
      this.y = o.y + fy * (o.r + this.r + 2);
      this.vx = o.vx;
      this.vy = o.vy;
      this.pushTrail();
      return null;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    /* Rolling friction + a little air drag. */
    var f = Math.pow(0.42, dt);
    this.vx *= f;
    this.vy *= f;
    if (Math.abs(this.vx) < 4 && Math.abs(this.vy) < 4) { this.vx = 0; this.vy = 0; }
    this.spin += this.speed() * dt * 0.02;

    var goalHalf = P.goalHalf;
    var cy = P.y + P.h / 2;

    /* Goal mouths: crossing the line inside the mouth is a goal. */
    if (this.x - this.r <= P.x && Math.abs(this.y - cy) < goalHalf) return 'goal-home';
    if (this.x + this.r >= P.x + P.w && Math.abs(this.y - cy) < goalHalf) return 'goal-away';

    /* Posts: small circles at the mouth corners; the ball pings off them. */
    var posts = [
      { x: P.x, y: cy - goalHalf }, { x: P.x, y: cy + goalHalf },
      { x: P.x + P.w, y: cy - goalHalf }, { x: P.x + P.w, y: cy + goalHalf }
    ];
    for (var i = 0; i < posts.length; i++) {
      var dx = this.x - posts[i].x, dy = this.y - posts[i].y;
      var d = Math.sqrt(dx * dx + dy * dy);
      var min = this.r + 5;
      if (d > 0 && d < min) {
        var nx = dx / d, ny = dy / d;
        var dot = this.vx * nx + this.vy * ny;
        if (dot < 0) {
          this.vx -= 1.7 * dot * nx;
          this.vy -= 1.7 * dot * ny;
        }
        this.x = posts[i].x + nx * min;
        this.y = posts[i].y + ny * min;
        this.pushTrail();
        return 'post';
      }
    }

    /* Walls: bounce, with a soft thud flag the caller can hear. */
    var hitWall = false;
    if (this.x - this.r < P.x) { this.x = P.x + this.r; this.vx = Math.abs(this.vx) * 0.55; hitWall = true; }
    if (this.x + this.r > P.x + P.w) { this.x = P.x + P.w - this.r; this.vx = -Math.abs(this.vx) * 0.55; hitWall = true; }
    if (this.y - this.r < P.y) { this.y = P.y + this.r; this.vy = Math.abs(this.vy) * 0.55; hitWall = true; }
    if (this.y + this.r > P.y + P.h) { this.y = P.y + P.h - this.r; this.vy = -Math.abs(this.vy) * 0.55; hitWall = true; }

    this.pushTrail();
    return hitWall ? 'wall' : null;
  };

  Ball.prototype.pushTrail = function () {
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 14) this.trail.shift();
  };

  Ball.prototype.draw = function (ctx) {
    /* Motion trail, only when the ball is genuinely fast. */
    var sp = this.speed();
    if (sp > 260 && this.trail.length > 2) {
      for (var i = 0; i < this.trail.length; i++) {
        var t = this.trail[i];
        var a = (i / this.trail.length) * 0.28 * Math.min(1, sp / 700);
        ctx.beginPath();
        ctx.arc(t.x, t.y, this.r * (0.35 + 0.5 * i / this.trail.length), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
        ctx.fill();
      }
    }
    /* Soft shadow on the turf. */
    ctx.beginPath();
    ctx.ellipse(this.x + 3, this.y + this.r + 5, this.r * 0.95, this.r * 0.38, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fill();
    /* The ball: white with orange pentagons, spinning as it rolls. */
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.spin);
    ctx.beginPath();
    ctx.arc(0, 0, this.r, 0, Math.PI * 2);
    ctx.fillStyle = '#fdfdf4';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#222';
    ctx.stroke();
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();
    for (var k = 0; k < 5; k++) {
      var ang = (k / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * 8.4, Math.sin(ang) * 8.4, 2.6, 0, Math.PI * 2);
      ctx.fillStyle = '#222';
      ctx.fill();
    }
    ctx.restore();
  };

  window.Ball = Ball;
})();
