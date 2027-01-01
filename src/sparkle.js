// A short burst of stars for the win overlay: a ring of glowing sparks flying
// out from the result card and fading. Drawn once per win, then stopped.

const TINTS = ['#ffffff', '#9fdcff', '#b98cff', '#ffd76a', '#ff9ec4'];

export function celebrate(canvas) {
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = canvas.clientWidth || window.innerWidth || 320;
  const height = canvas.clientHeight || window.innerHeight || 480;
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const cx = width / 2;
  const cy = height / 2;
  const particles = Array.from({ length: 130 }, () => {
    const angle = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 260;
    return {
      x: cx + Math.cos(angle) * 24,
      y: cy + Math.sin(angle) * 24,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 30,
      size: 0.8 + Math.random() * 2.4,
      life: 0.9 + Math.random() * 0.9,
      age: 0,
      color: TINTS[Math.floor(Math.random() * TINTS.length)],
    };
  });

  let last = 0;
  function frame(now) {
    if (!last) last = now;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    ctx.clearRect(0, 0, width, height);
    let alive = false;

    for (const p of particles) {
      p.age += dt;
      if (p.age >= p.life) continue;
      alive = true;

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.982;
      p.vy = p.vy * 0.982 + 52 * dt;

      const fade = 1 - p.age / p.life;
      ctx.globalAlpha = Math.max(0, fade * fade);

      // Soft halo, then a bright core.
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, fade * 0.28);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 3.2 * fade, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = Math.max(0, fade);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.45 + fade * 0.75), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    if (alive) {
      requestAnimationFrame(frame);
    } else {
      ctx.clearRect(0, 0, width, height);
    }
  }

  requestAnimationFrame(frame);
}
