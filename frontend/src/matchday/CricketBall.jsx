import React, { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { createBall } from "./ball";

export default function CricketBall() {
  const canvas = useRef(null);
  const [paused, setPaused] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [visible, setVisible] = useState(false);
  const elapsed = useRef(0);
  const pointer = useRef(0);
  const draw = useRef(null);

  useEffect(() => {
    draw.current = createBall(canvas.current);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(canvas.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let frame;
    let previous = performance.now();
    function animate(now) {
      if (now - previous >= 32 || !frame) {
        elapsed.current += Math.min(now - previous, 50);
        previous = now;
        const t = elapsed.current / 1000;
        draw.current(
          -0.86 + Math.sin(t * 0.65) * 0.18 + pointer.current,
          0.31 * Math.cos(t * 0.92),
        );
      }
      if (visible && !paused) frame = requestAnimationFrame(animate);
    }
    animate(previous);
    return () => cancelAnimationFrame(frame);
  }, [paused, visible]);

  return (
    <div className="ball-scene" data-paused={paused || !visible}>
      <div className="ball-trails" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <canvas
        width="640"
        height="640"
        aria-hidden="true"
        ref={canvas}
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          pointer.current = (event.clientX - box.left) / box.width - 0.5;
        }}
        onPointerLeave={() => {
          pointer.current = 0;
        }}
      />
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
