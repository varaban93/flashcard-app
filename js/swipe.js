// Horizontal swipe on an element, with the element following the finger.
// Calls onSwipe('left' | 'right') when the drag passes the threshold.
// Vertical scrolling keeps working because the element uses `touch-action: pan-y` (CSS).

const THRESHOLD = 70;

export function attachSwipe(element, onSwipe) {
  let startX = 0;
  let startY = 0;
  let dx = 0;
  let tracking = false;

  const ignored = (target) => target.closest('button, input, textarea, select, a, .table-wrap, .code-block');

  element.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (ignored(event.target)) return;
    tracking = true;
    startX = event.clientX;
    startY = event.clientY;
    dx = 0;
  });

  element.addEventListener('pointermove', (event) => {
    if (!tracking) return;
    dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 10) {
      reset();
      return;
    }
    if (Math.abs(dx) > 8) {
      element.setPointerCapture?.(event.pointerId);
      element.style.transition = 'none';
      element.style.transform = `translateX(${dx}px) rotate(${dx / 40}deg)`;
    }
  });

  const finish = () => {
    if (!tracking) return;
    const distance = dx;
    reset();
    if (Math.abs(distance) >= THRESHOLD) onSwipe(distance > 0 ? 'right' : 'left');
  };

  function reset() {
    tracking = false;
    element.style.transition = '';
    element.style.transform = '';
  }

  element.addEventListener('pointerup', finish);
  element.addEventListener('pointercancel', reset);
}
