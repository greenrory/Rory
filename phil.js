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

const blinkFrames = [
  { transform: 'none', easing: 'ease-in-out' },
  { transform: 'scaleY(.18)', offset: .3 },
  { transform: 'scaleY(.18)', offset: .6, easing: 'ease-in-out' },
  { transform: 'none' },
];

function startPortrait(portrait) {
  const sketch = portrait.querySelector('.phil-sketch');
  const eyes = portrait.querySelectorAll('.phil-eye');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const tracks = Object.entries(danceTracks).map(([selector, transforms]) => ({
    part: portrait.querySelector(selector),
    frames: transforms.map((transform) => ({ transform, easing: 'ease-in-out' })),
  }));
  let hasDanced = false;
  let blinkTimer;

  function blink(delay = 0) {
    if (reducedMotion.matches || document.hidden) return;

    for (const eye of eyes) eye.animate(blinkFrames, { duration: 430, delay });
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
    blink(1.5 * beatMs);
    scheduleBlink();
  }

  portrait.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'touch') greet();
  });
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) {
      for (const animation of portrait.getAnimations({ subtree: true })) animation.cancel();
    }
    scheduleBlink();
  });
  document.addEventListener('visibilitychange', () => {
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
