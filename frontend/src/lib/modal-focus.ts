const locks = new WeakMap<HTMLElement, { count: number; wasInert: boolean }>();

export function inertOutside(element: HTMLElement | null) {
  if (!element) return;

  const targets = new Set<HTMLElement>();
  let current = element;

  while (current.parentElement && current !== element.ownerDocument.body) {
    for (const sibling of current.parentElement.children) {
      if (
        sibling instanceof HTMLElement &&
        sibling !== current &&
        !sibling.matches('script, style, [aria-live]')
      ) {
        targets.add(sibling);
      }
    }

    current = current.parentElement;
  }

  for (const target of targets) {
    const lock = locks.get(target);

    if (lock) {
      lock.count += 1;
    } else {
      locks.set(target, { count: 1, wasInert: target.inert });
      target.inert = true;
    }
  }

  return () => {
    for (const target of targets) {
      const lock = locks.get(target);

      if (!lock) continue;

      lock.count -= 1;

      if (lock.count === 0) {
        target.inert = lock.wasInert;
        locks.delete(target);
      }
    }
  };
}
