const SIZE = 240;
const FPS = 15;
const FRAMES = 45;

const pulse = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(Math.PI * ((t - a) / (b - a))));
const f = (n) => Number(n.toFixed(3));

export default {
  schemaVersion: 1,
  source: 'docs/assets/devmeet-logo.svg',
  staticOutput: 'docs/assets/devmeet-logo-static.png',
  animatedOutput: 'docs/assets/devmeet-logo-animated.gif',
  width: SIZE,
  height: SIZE,
  fps: FPS,
  frameCount: FRAMES,
  maxFileBytes: 2 * 1024 * 1024,
  gifMaxColors: 128,
  preserveTransparency: true,
  renderFrame({ frameIndex, fps, width, height }) {
    const t = frameIndex / fps;
    const spread = f(3 * pulse(t, 0.5, 1.5));
    const tilt = f(8 * pulse(t, 0.6, 1.4));
    const dot = f(1 + 0.25 * pulse(t, 1.5, 2.3));
    const p = t >= 1.5 && t <= 2.5 ? t - 1.5 : -1;
    const ring =
      p >= 0
        ? `<circle id="ripple" cx="50" cy="14" r="${f(4.5 + 6 * p)}" fill="none" stroke="#FF4655" stroke-width="1.2" opacity="${f(0.7 * (1 - p))}"/>`
        : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 64 64"><defs><linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FCD34D"/><stop offset="0.45" stop-color="#F59E0B"/><stop offset="1" stop-color="#D97706"/></linearGradient></defs><rect id="base" x="2" y="2" width="60" height="60" rx="15" fill="url(#gold)" stroke="#FFE898" stroke-width="1.5"/><g id="glyph" fill="#0A0F1D"><g transform="translate(${-spread} 0)"><path id="bracket-left" d="M 23.5 22.5 L 14 32 L 23.5 41.5 L 26.5 38.5 L 20 32 L 26.5 25.5 Z"/></g><g transform="rotate(${tilt} 32 32)"><polygon id="slash" points="34,18 38,18 29.5,46 25.5,46"/></g><g transform="translate(${spread} 0)"><path id="bracket-right" d="M 40.5 22.5 L 37.5 25.5 L 44 32 L 37.5 38.5 L 40.5 41.5 L 50 32 Z"/></g></g>${ring}<g id="dot" transform="translate(50 14) scale(${dot}) translate(-50 -14)"><circle cx="50" cy="14" r="6" fill="#0A0F1D"/><circle cx="50" cy="14" r="4.5" fill="#FF4655"/><circle cx="48.5" cy="12.5" r="1.5" fill="#FFFFFF"/></g></svg>`;
  },
};
