let support = null;

/** Whether this browser can create a WebGL context (checked once, browser only). */
export function webglAvailable() {
  if (support === null) {
    try {
      const canvas = document.createElement("canvas");
      support = Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
    } catch {
      support = false;
    }
  }
  return support;
}
