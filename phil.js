const beatMs = 480;
const danceDuration = 8 * beatMs;

// The body bounces on the half beats. Each limb changes pose on the beat.
const danceTracks = {
  '.phil-sketch': [
    'none',
    'translate(-.4px, -1.5px)', 'translate(-.5px, 0)',
    'translate(-.05px, -1.6px)', 'translate(.45px, 0)',
    'translate(.5px, -1.4px)', 'translate(.3px, 0)',
    'translate(-.1px, -1.55px)', 'translate(-.45px, 0)',
    'translate(-.5px, -1.3px)', 'translate(-.3px, 0)',
    'translate(0, -1.6px)', 'translate(.45px, 0)',
    'translate(.28px, -1.2px)', 'translate(.2px, 0)',
    'translate(.07px, -.55px)', 'none',
  ],
  '.phil-left-arm': [0, 26, -13, 23, -19, 29, -9, 15, 0].map((angle) => `rotate(${angle}deg)`),
  '.phil-right-arm': [0, 17, -31, 22, -33, 12, -27, -8, 0].map((angle) => `rotate(${angle}deg)`),
  '.phil-left-foot': [
    [0, 1], [-17, .89], [8, 1], [-16, .94], [12, 1], [-20, .87], [9, 1], [-5, .97], [0, 1],
  ].map(([angle, lift]) => `rotate(${angle}deg) scaleY(${lift})`),
  '.phil-right-foot': [
    [0, 1], [-9, 1], [21, .87], [-6, 1], [17, .9], [-11, 1], [23, .87], [4, .97], [0, 1],
  ].map(([angle, lift]) => `rotate(${angle}deg) scaleY(${lift})`),
};

const blinkDuration = 430;

function startPortrait(portrait) {
  const sketch = portrait.querySelector('.phil-sketch');
  const eyes = [...portrait.querySelectorAll('[data-phil-eye-y]')].map((eye) => ({
    eye,
    centerY: Number(eye.dataset.philEyeY),
  }));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const tracks = Object.entries(danceTracks).map(([selector, transforms]) => ({
    part: portrait.querySelector(selector),
    frames: transforms.map((transform) => ({ transform, easing: 'ease-in-out' })),
  }));
  let hasDanced = false;
  let blinkTimer;
  let greetingBlinkTimer;
  let blinkFrame;

  function resetEyes() {
    for (const { eye } of eyes) eye.removeAttribute('transform');
  }

  function stopBlink() {
    window.clearTimeout(greetingBlinkTimer);
    window.cancelAnimationFrame(blinkFrame);
    resetEyes();
  }

  function blink() {
    if (reducedMotion.matches || document.hidden) return;

    window.cancelAnimationFrame(blinkFrame);
    let startedAt;
    function draw(now) {
      startedAt ??= now;
      const progress = (now - startedAt) / blinkDuration;
      if (progress >= 1) {
        resetEyes();
        return;
      }

      const closure = Math.min(progress / .3, 1) - Math.max((progress - .6) / .4, 0);
      const scale = 1 - .82 * closure ** 2 * (3 - 2 * closure);
      // Scale around an anchor in the drawing's coordinates, independent of compositing.
      for (const { eye, centerY } of eyes) {
        eye.setAttribute('transform', `matrix(1 0 0 ${scale} 0 ${centerY * (1 - scale)})`);
      }
      blinkFrame = window.requestAnimationFrame(draw);
    }
    blinkFrame = window.requestAnimationFrame(draw);
  }

  function scheduleBlink() {
    window.clearTimeout(blinkTimer);
    if (reducedMotion.matches || document.hidden) return;

    blinkTimer = window.setTimeout(() => {
      blink();
      scheduleBlink();
    }, 4400 + Math.random() * 4000);
  }

  function greet() {
    if (reducedMotion.matches || document.hidden || sketch.hasAttribute('data-dancing')) return;

    sketch.setAttribute('data-dancing', '');
    const [bodyAnimation] = tracks.map(({ part, frames }) => part.animate(frames, danceDuration));
    hasDanced = true;
    const settle = () => sketch.removeAttribute('data-dancing');
    bodyAnimation.finished.then(settle, settle);
    greetingBlinkTimer = window.setTimeout(blink, 1.5 * beatMs);
    scheduleBlink();
  }

  portrait.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'touch') greet();
  });
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) {
      stopBlink();
      for (const animation of portrait.getAnimations({ subtree: true })) animation.cancel();
    }
    scheduleBlink();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopBlink();
    if (!document.hidden && !hasDanced) greet();
    else scheduleBlink();
  });
  greet();
}

const portrait = document.querySelector('.phil-portrait');
if (portrait) {
  if (document.readyState === 'complete') startPortrait(portrait);
  else window.addEventListener('load', () => startPortrait(portrait), { once: true });
}
