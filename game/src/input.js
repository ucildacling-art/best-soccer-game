import { CANVAS } from './config.js';

export function createInputController(canvas) {
  const keys = new Set();
  const pendingEvents = [];
  const pointer = {
    x: CANVAS.width * 0.5,
    y: CANVAS.height * 0.5,
    down: false,
  };

  function toLogicalCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return { x: CANVAS.width * 0.5, y: CANVAS.height * 0.5 };
    }
    return {
      x: ((clientX - rect.left) / rect.width) * CANVAS.width,
      y: ((clientY - rect.top) / rect.height) * CANVAS.height,
    };
  }

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!keys.has(e.code)) {
      pendingEvents.push({ type: 'keydown', code: e.code });
    }
    keys.add(e.code);
  }

  function onKeyUp(e) {
    if (keys.has(e.code)) {
      pendingEvents.push({ type: 'keyup', code: e.code });
    }
    keys.delete(e.code);
  }

  function onPointerDown(e) {
    const pos = toLogicalCoords(e.clientX, e.clientY);
    pointer.x = pos.x;
    pointer.y = pos.y;
    pointer.down = true;
    pendingEvents.push({
      type: 'pointerdown',
      x: pos.x,
      y: pos.y,
      button: e.button ?? 0,
    });
  }

  function onPointerMove(e) {
    const pos = toLogicalCoords(e.clientX, e.clientY);
    pointer.x = pos.x;
    pointer.y = pos.y;
  }

  function onPointerUp(e) {
    const pos = toLogicalCoords(e.clientX, e.clientY);
    pointer.x = pos.x;
    pointer.y = pos.y;
    pointer.down = false;
    pendingEvents.push({
      type: 'pointerup',
      x: pos.x,
      y: pos.y,
      button: e.button ?? 0,
    });
  }

  function onContextMenu(e) {
    e.preventDefault();
  }

  function onBlur() {
    keys.clear();
    pointer.down = false;
  }

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('contextmenu', onContextMenu);

  function getMoveVector() {
    let x = 0;
    let y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  function isSprintHeld() {
    return keys.has('ShiftLeft') || keys.has('ShiftRight');
  }

  function isShootHeld() {
    return keys.has('Space');
  }

  function drainEvents() {
    if (pendingEvents.length === 0) return [];
    return pendingEvents.splice(0, pendingEvents.length);
  }

  function destroy() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    canvas.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('contextmenu', onContextMenu);
  }

  return {
    pointer,
    getMoveVector,
    isSprintHeld,
    isShootHeld,
    drainEvents,
    destroy,
  };
}
