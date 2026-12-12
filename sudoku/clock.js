// A foreground heartbeat detects gaps from sleep or OS suspension even when
// the browser does not deliver a visibility or focus event.
const maximumGap = 3000;

export function createPlayClock(addTime, now = () => Date.now()) {
  let last = null;

  function sample() {
    if (last === null) return;
    const current = now();
    const elapsed = current - last;
    if (elapsed < 0 || elapsed >= maximumGap) {
      last = null;
      return;
    }
    last = current;
    addTime(elapsed);
  }

  return {
    action() {
      sample();
      if (last === null) last = now();
    },
    sample,
    stop() {
      sample();
      last = null;
    },
    get running() { return last !== null; },
  };
}
