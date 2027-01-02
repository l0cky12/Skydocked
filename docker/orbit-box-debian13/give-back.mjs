/** Runs in the browser, next to noVNC. Two presses of Alt on its own give the control of the computer back. */

const HELD_MS = 300;
const BETWEEN_MS = 400;

/** Takes the key and pointer events of a page in order, and says when the second press of Alt has ended. */
export function doubleAlt() {
  let pressedAt = null;
  let tappedAt = null;
  let buttons = 0;
  const forget = () => {
    pressedAt = null;
    tappedAt = null;
    return false;
  };
  return (event) => {
    if (event.type === 'pointerdown' || event.type === 'pointerup') buttons = event.buttons;
    const isAlone = event.key === 'Alt' && !event.repeat && !event.ctrlKey && !event.shiftKey && !event.metaKey && buttons === 0;
    if (!isAlone) return forget();
    if (event.type === 'keydown') {
      if (pressedAt !== null) return forget();
      if (tappedAt !== null && event.timeStamp - tappedAt > BETWEEN_MS) tappedAt = null;
      pressedAt = event.timeStamp;
      return false;
    }
    if (pressedAt === null || event.timeStamp - pressedAt > HELD_MS) return forget();
    const isSecond = tappedAt !== null;
    pressedAt = null;
    tappedAt = isSecond ? null : event.timeStamp;
    return isSecond;
  };
}

function showNotice(takeControl) {
  const notice = document.createElement('div');
  notice.setAttribute('role', 'status');
  notice.style.cssText = 'position:fixed;z-index:1000;bottom:16px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:12px;padding:10px 12px 10px 16px;border-radius:12px;background:#161616;color:#fff;font:14px/20px system-ui,sans-serif;box-shadow:0 4px 20px #0006';
  const button = document.createElement('button');
  button.textContent = 'Take control';
  button.style.cssText = 'padding:6px 12px;border:0;border-radius:8px;background:#fff;color:#161616;font:inherit;cursor:pointer';
  button.addEventListener('click', takeControl);
  notice.append('You gave control back. You can still watch.', button);
  document.body.append(notice);
  return notice;
}

export function watchViewer(ui) {
  const isDouble = doubleAlt();

  function giveBack() {
    const screen = ui.rfb;
    if (!screen || screen.viewOnly) return;
    screen.viewOnly = true;
    const notice = showNotice(() => {
      screen.viewOnly = false;
      notice.remove();
      screen.focus();
    });
    screen.addEventListener('disconnect', () => notice.remove());
  }

  const follow = (event) => {
    // noVNC still has to send the release of Alt. It sends nothing once the screen is only shown.
    if (isDouble(event)) setTimeout(giveBack);
  };
  // noVNC keeps the keys of the screen to itself, so this listens before it does.
  for (const type of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'blur']) window.addEventListener(type, follow, true);
}
