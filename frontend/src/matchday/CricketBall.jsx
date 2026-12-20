import React, { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { createBall } from "./ball";

export default function CricketBall() {
  const model = useRef(null);
  const canvas = useRef(null);
  const [paused, setPaused] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [visible, setVisible] = useState(false);
  const elapsed = useRef(0);
  const pointer = useRef(0);
  const draw = useRef(null);

  useEffect(() => {
    const fallback = createBall(canvas.current);
    const surface = model.current;
    const poster = canvas.current;
    let closed = false;
    let equipment;
    const showPoster = () => {
      poster.hidden = false;
      surface.hidden = true;
      draw.current = (t, offset) =>
        fallback(-0.86 + Math.sin(t * 0.65) * 0.18 + offset, 0.31 * Math.cos(t * 0.92));
      draw.current(0, 0);
    };
    showPoster();
    surface.addEventListener("webglcontextlost", showPoster);
    if (!navigator.connection?.saveData && window.WebGL2RenderingContext) {
      import("./equipment")
        .then(({ createEquipment }) => {
          if (closed) return;
          const context = surface.getContext("webgl2", { alpha: true, antialias: true });
          if (!context) return;
          equipment = createEquipment(surface, context);
          equipment.draw(0, 0);
          draw.current = equipment.draw;
          poster.hidden = true;
          surface.hidden = false;
        })
        .catch(showPoster);
    }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(poster.parentElement);
    return () => {
      closed = true;
      observer.disconnect();
      surface.removeEventListener("webglcontextlost", showPoster);
      equipment?.dispose();
    };
  }, []);

  useEffect(() => {
    let frame;
    let previous = performance.now();
    function animate(now) {
      if (now - previous >= 32 || !frame) {
        elapsed.current += Math.min(now - previous, 50);
        previous = now;
        const t = elapsed.current / 1000;
        draw.current(t, pointer.current);
      }
      if (visible && !paused) frame = requestAnimationFrame(animate);
    }
    animate(previous);
    return () => cancelAnimationFrame(frame);
  }, [paused, visible]);

  return (
    <div
      className="ball-scene"
      data-paused={paused || !visible}
      onPointerMove={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        pointer.current = (event.clientX - box.left) / box.width - 0.5;
      }}
      onPointerLeave={() => (pointer.current = 0)}
    >
      <div className="ball-trails" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <canvas
        width="960"
        height="640"
        className="equipment"
        aria-hidden="true"
        ref={model}
        hidden
      />
      <canvas width="640" height="640" aria-hidden="true" ref={canvas} />
      <button
        type="button"
        aria-label={paused ? "Play ball animation" : "Pause ball animation"}
        onClick={() => setPaused(!paused)}
      >
        {paused ? <Play size={15} /> : <Pause size={15} />}
      </button>
    </div>
  );
}
