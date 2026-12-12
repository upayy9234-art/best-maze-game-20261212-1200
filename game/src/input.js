// Keyboard, mouse and touch. Keys move the lantern-bearer directly; a mouse
// click charts a path through corridors the bearer then walks; a touch drag
// becomes a floating joystick. All three feed one intent vector.
export function createInput(canvas, toWorld) {
  const keys = new Set();
  const input = {
    keys,
    clickTarget: null,       // {x, y} in cell coordinates, set by mouse
    joystick: null,          // {id, ox, oy, dx, dy} in screen pixels
    pressed: new Set(),      // one-shot actions consumed by the game loop
  };
  const KEYMAP = {
    ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
    ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
    ShiftLeft: "sprint", ShiftRight: "sprint",
  };
  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    const mapped = KEYMAP[e.code];
    if (mapped) { keys.add(mapped); input.clickTarget = null; }
    if (!e.repeat) {
      if (e.code === "Space") input.pressed.add("dash");
      if (e.code === "Enter" || e.code === "NumpadEnter") input.pressed.add("confirm");
      if (e.code === "KeyP" || e.code === "Escape") input.pressed.add("pause");
      if (e.code === "KeyR") input.pressed.add("restart");
      if (e.code === "KeyM") input.pressed.add("mute");
      if (e.code === "KeyH") input.pressed.add("help");
      if (e.code === "KeyF") input.pressed.add("flare");
    }
  });
  window.addEventListener("keyup", (e) => {
    const mapped = KEYMAP[e.code];
    if (mapped) keys.delete(mapped);
  });
  window.addEventListener("blur", () => keys.clear());

  function canvasPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  }
  canvas.addEventListener("pointerdown", (e) => {
    const p = canvasPoint(e);
    if (e.pointerType === "touch") {
      input.joystick = { id: e.pointerId, ox: p.x, oy: p.y, dx: 0, dy: 0 };
    } else {
      const world = toWorld(p.x, p.y);
      if (world) input.clickTarget = world;
      input.pressed.add("confirm");
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (input.joystick && e.pointerId === input.joystick.id) {
      const p = canvasPoint(e);
      input.joystick.dx = p.x - input.joystick.ox;
      input.joystick.dy = p.y - input.joystick.oy;
    }
  });
  const endPointer = (e) => {
    if (input.joystick && e.pointerId === input.joystick.id) input.joystick = null;
  };
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);

  input.axis = function axis() {
    let x = 0, y = 0;
    if (keys.has("left")) x -= 1;
    if (keys.has("right")) x += 1;
    if (keys.has("up")) y -= 1;
    if (keys.has("down")) y += 1;
    if (input.joystick) {
      const mag = Math.hypot(input.joystick.dx, input.joystick.dy);
      if (mag > 14) { x = input.joystick.dx / mag; y = input.joystick.dy / mag; }
    }
    const mag = Math.hypot(x, y);
    if (mag > 1) { x /= mag; y /= mag; }
    return { x, y, sprint: keys.has("sprint") || (input.joystick !== null && Math.hypot(input.joystick.dx, input.joystick.dy) > 90) };
  };
  input.take = function take(action) {
    if (!input.pressed.has(action)) return false;
    input.pressed.delete(action);
    return true;
  };
  return input;
}
