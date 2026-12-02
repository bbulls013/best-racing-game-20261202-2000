// input.js — keyboard driving plus mouse for menus and an optional
// mouse-steer mode (hold the mouse button and move to steer, W still
// accelerates). Keys are tracked as a set so chords like W+A+Space work.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false };
    this.mouseSteer = false;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
      this.mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
    });
    canvas.addEventListener('mousedown', () => { this.mouse.down = true; this.mouse.clicked = true; });
    window.addEventListener('mouseup', () => { this.mouse.down = false; });
  }

  down(...codes) {
    return codes.some((c) => this.keys.has(c));
  }

  takeClick() {
    const c = this.mouse.clicked;
    this.mouse.clicked = false;
    return c ? { x: this.mouse.x, y: this.mouse.y } : null;
  }

  // Driving input for the player car this frame.
  driveInput(viewWidth) {
    let steer = 0;
    if (this.down('KeyA', 'ArrowLeft')) steer -= 1;
    if (this.down('KeyD', 'ArrowRight')) steer += 1;
    if (this.mouseSteer && this.mouse.down) {
      steer = Math.max(-1, Math.min(1, (this.mouse.x - viewWidth / 2) / 260));
    }
    return {
      steer,
      throttle: this.down('KeyW', 'ArrowUp') ? 1 : 0,
      brake: this.down('KeyS', 'ArrowDown') ? 1 : 0,
      handbrake: this.down('Space'),
    };
  }
}

export function pointInRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}
