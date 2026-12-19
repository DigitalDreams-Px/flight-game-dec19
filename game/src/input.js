// Keyboard + mouse input. Arrows/WASD fly, mouse drag also flies,
// wheel works the throttle, single keys toggle gear/camera/pause/help.

export class Input {
  constructor(canvas, onAction) {
    this.keys = new Set();
    this.mousePitch = 0;
    this.mouseRoll = 0;
    this.dragging = false;
    this.wheelThrottle = null;
    this.onAction = onAction;
    window.addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if (!e.repeat) {
        if (k === "g") onAction("gear");
        if (k === "c") onAction("camera");
        if (k === "p" || k === "escape") onAction("pause");
        if (k === "h") onAction("help");
        if (k === "m") onAction("mute");
        if (k === " ") onAction("drop");
        if (k === "enter") onAction("confirm");
        if (k >= "1" && k <= "4") onAction("sortie" + k);
      }
      this.keys.add(k);
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()));
    canvas.addEventListener("pointerdown", (e) => {
      this.dragging = true;
      this.dragX = e.clientX; this.dragY = e.clientY;
      onAction("pointer", e);
    });
    window.addEventListener("pointerup", () => {
      this.dragging = false;
      this.mousePitch = 0; this.mouseRoll = 0;
    });
    window.addEventListener("pointermove", (e) => {
      if (!this.dragging) return;
      this.mouseRoll = Math.max(-1, Math.min(1, (e.clientX - this.dragX) / 170));
      this.mousePitch = Math.max(-1, Math.min(1, (this.dragY - e.clientY) / 170));
    });
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      onAction("wheel", e.deltaY < 0 ? 0.07 : -0.07);
    }, { passive: false });
  }

  read() {
    const k = this.keys;
    let pitch = 0, roll = 0;
    if (k.has("arrowup") || k.has("w")) pitch += 1;
    if (k.has("arrowdown") || k.has("s")) pitch -= 1;
    if (k.has("arrowleft") || k.has("a")) roll -= 1;
    if (k.has("arrowright") || k.has("d")) roll += 1;
    if (this.dragging) { pitch += this.mousePitch; roll += this.mouseRoll; }
    return {
      pitch: Math.max(-1, Math.min(1, pitch)),
      roll: Math.max(-1, Math.min(1, roll)),
      throttleUp: k.has("shift") || k.has("r") || k.has("=") || k.has("+"),
      throttleDown: k.has("control") || k.has("f") || k.has("-") || k.has("_"),
      throttleSet: null,
      brake: k.has("b"),
    };
  }
}
