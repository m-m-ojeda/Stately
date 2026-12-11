// Output formats, safe zones and text anchors.
// Safe zones were measured from assets/safe-zones/*.png (the team's own guides).

export const FPS = 30;

export const FORMATS = {
  '9x16': {
    id: '9x16',
    width: 1080,
    height: 1920,
    safe: { x0: 63, x1: 1014, y0: 267, y1: 1535 },
    // Extra no-go block: TikTok's right-hand buttons.
    blocked: [{ x0: 852, x1: 1080, y0: 1151, y1: 1920 }],
    anchors: {
      top: { x: 538, y: 300, v: 'top', h: 'center' },
      upper: { x: 538, y: 560, v: 'middle', h: 'center' },
      'upper-left': { x: 103, y: 560, v: 'middle', h: 'left' },
      center: { x: 538, y: 900, v: 'middle', h: 'center' },
      'center-left': { x: 103, y: 900, v: 'middle', h: 'left' },
      lower: { x: 538, y: 1060, v: 'middle', h: 'center' },
      'lower-right': { x: 974, y: 1060, v: 'middle', h: 'right' },
      bottom: { x: 457, y: 1500, v: 'bottom', h: 'center' },
    },
  },
  '4x5': {
    id: '4x5',
    width: 1080,
    height: 1350,
    safe: { x0: 102, x1: 979, y0: 252, y1: 1099 },
    blocked: [],
    anchors: {
      top: { x: 540, y: 282, v: 'top', h: 'center' },
      upper: { x: 540, y: 440, v: 'middle', h: 'center' },
      'upper-left': { x: 142, y: 440, v: 'middle', h: 'left' },
      center: { x: 540, y: 675, v: 'middle', h: 'center' },
      'center-left': { x: 142, y: 675, v: 'middle', h: 'left' },
      lower: { x: 540, y: 900, v: 'middle', h: 'center' },
      'lower-right': { x: 939, y: 900, v: 'middle', h: 'right' },
      bottom: { x: 540, y: 1070, v: 'bottom', h: 'center' },
    },
  },
};

// True when pixel (x, y) is inside the format's safe area.
export function isSafe(fmt, x, y) {
  const s = fmt.safe;
  if (x < s.x0 || x > s.x1 || y < s.y0 || y > s.y1) return false;
  for (const b of fmt.blocked) {
    if (x >= b.x0 && x < b.x1 && y >= b.y0 && y < b.y1) return false;
  }
  return true;
}
