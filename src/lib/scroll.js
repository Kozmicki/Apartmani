export function animateScrollTo(target, onUpdate, browser = window) {
  const start = browser.scrollY;
  const maxScroll = Math.max(0, browser.document.documentElement.scrollHeight - browser.innerHeight);
  const end = Math.max(0, Math.min(target, maxScroll));
  let frame = null;

  const update = (position) => {
    browser.scrollTo({ top: position, behavior: "instant" });
    onUpdate();
  };

  if (browser.matchMedia("(prefers-reduced-motion: reduce)").matches || start === end) {
    update(end);
    return () => {};
  }

  const startedAt = browser.performance.now();
  const duration = 800;
  const step = (now) => {
    const progress = Math.min(1, Math.max(0, (now - startedAt) / duration));
    const eased = 1 - (1 - progress) ** 3;
    update(start + (end - start) * eased);
    if (progress < 1) frame = browser.requestAnimationFrame(step);
    else frame = null;
  };
  frame = browser.requestAnimationFrame(step);
  return () => {
    if (frame !== null) browser.cancelAnimationFrame(frame);
    frame = null;
  };
}
