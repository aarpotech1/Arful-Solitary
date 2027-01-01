// Deep-space backdrop: a slowly drifting, parallax starfield over a nebula
// horizon. Painted on one canvas behind the board, throttled to ~30 fps, and
// drawn once when the device asks for reduced motion.

const canvas = document.getElementById('sky');

if (canvas && canvas.getContext) {
  const ctx = canvas.getContext('2d');
  const reducedMotion = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;

  const LAYERS = [
    { count: 90, minSize: 0.5, maxSize: 1.0, minAlpha: 0.25, maxAlpha: 0.55, speed: 3.5, twinkle: 0.5 },
    { count: 46, minSize: 0.9, maxSize: 1.6, minAlpha: 0.4, maxAlpha: 0.8, speed: 8, twinkle: 0.8 },
    { count: 18, minSize: 1.4, maxSize: 2.4, minAlpha: 0.65, maxAlpha: 1, speed: 16, twinkle: 1.2 },
  ];
  const TINTS = ['#ffffff', '#dcebff', '#9fdcff', '#ffc7e6'];

  let width = 0;
  let height = 0;
  let layers = [];
  let nebula = null;

  const rand = (min, max) => min + Math.random() * (max - min);

  function buildNebula() {
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(width));
    off.height = Math.max(1, Math.round(height));
    const octx = off.getContext('2d');

    // Horizon glow: two broad washes rising from the bottom edge.
    octx.globalCompositeOperation = 'lighter';
    const blooms = [
      { x: width * 0.22, y: height * 0.98, r: Math.max(width, height) * 0.85, inner: 'rgba(96, 60, 210, 0.42)', mid: 'rgba(60, 36, 150, 0.16)' },
      { x: width * 0.85, y: height * 1.02, r: Math.max(width, height) * 0.78, inner: 'rgba(30, 160, 190, 0.32)', mid: 'rgba(20, 90, 130, 0.12)' },
      { x: width * 0.55, y: height * 1.08, r: Math.max(width, height) * 0.6, inner: 'rgba(190, 70, 190, 0.18)', mid: 'rgba(90, 30, 120, 0.06)' },
    ];
    for (const bloom of blooms) {
      const g = octx.createRadialGradient(bloom.x, bloom.y, 0, bloom.x, bloom.y, bloom.r);
      g.addColorStop(0, bloom.inner);
      g.addColorStop(0.45, bloom.mid);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      octx.fillStyle = g;
      octx.fillRect(0, 0, width, height);
    }
    return off;
  }

  function seed() {
    layers = LAYERS.map(layer => ({
      ...layer,
      stars: Array.from({ length: layer.count }, () => ({
        x: rand(0, width + 4),
        y: rand(0, height + 4),
        size: rand(layer.minSize, layer.maxSize),
        alpha: rand(layer.minAlpha, layer.maxAlpha),
        phase: rand(0, Math.PI * 2),
        color: TINTS[Math.floor(Math.random() * TINTS.length)],
      })),
    }));
    nebula = buildNebula();
  }

  function resize() {
    width = canvas.clientWidth || window.innerWidth || 320;
    height = canvas.clientHeight || window.innerHeight || 480;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
  }

  function paint(time) {
    ctx.clearRect(0, 0, width, height);

    // Nebula horizon, breathing very slowly.
    if (nebula) {
      const sway = Math.sin(time * 0.12) * width * 0.012;
      const breathe = 0.9 + 0.1 * Math.sin(time * 0.25);
      ctx.globalAlpha = breathe;
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(nebula, sway, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }

    for (const layer of layers) {
      for (const star of layer.stars) {
        const twinkle = 0.7 + 0.3 * Math.sin(time * layer.twinkle + star.phase);
        ctx.globalAlpha = Math.min(1, star.alpha * twinkle);
        ctx.fillStyle = star.color;
        ctx.fillRect(star.x, star.y, star.size, star.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drift(dt) {
    for (const layer of layers) {
      for (const star of layer.stars) {
        star.x += layer.speed * dt;
        star.y += layer.speed * 0.35 * dt;
        if (star.x > width + 2) star.x = -2;
        if (star.y > height + 2) star.y = -2;
      }
    }
  }

  let lastNow = 0;
  function frame(now) {
    // ~30 fps is plenty for stars and kinder to the battery.
    if (lastNow && now - lastNow < 32) {
      requestAnimationFrame(frame);
      return;
    }
    const dt = lastNow ? Math.min(0.06, (now - lastNow) / 1000) : 0.016;
    lastNow = now;
    drift(dt);
    paint(now / 1000);
    requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener('resize', () => {
    resize();
    paint(0);
  });

  paint(0);
  if (!reducedMotion) requestAnimationFrame(frame);
}
