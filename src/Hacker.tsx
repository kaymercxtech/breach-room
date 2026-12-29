import { useEffect, useRef } from "react";

export const Hacker = () => <img className="hacker" src="/faces/intruder-big.webp" alt="" />;

// Falling code: random characters that mean nothing. Stands still for people who prefer less motion.
export function Rain() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const g = canvas.getContext("2d");
    if (!g) return;
    const size = 18, chars = "01<>/{}[]$#&*+=?%:;ABCDEFGHKLMNPRSTXZ23456789";
    let drops: number[] = [];
    const step = () => {
      g.fillStyle = "rgba(3, 12, 8, .1)";
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.font = `${size - 3}px "JetBrains Mono", monospace`;
      drops.forEach((y, i) => {
        g.fillStyle = Math.random() < 0.06 ? "#c9ffe4" : "#1fa869";
        g.fillText(chars[Math.floor(Math.random() * chars.length)], i * size, y * size);
        drops[i] = y * size > canvas.height && Math.random() > 0.96 ? 0 : y + 1;
      });
    };
    const fit = () => {
      canvas.width = canvas.offsetWidth; canvas.height = canvas.offsetHeight;
      drops = Array.from({ length: Math.ceil(canvas.width / size) }, () => Math.floor(Math.random() * -30));
      for (let i = 0; i < 90; i++) step();
    };
    fit();
    addEventListener("resize", fit);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = still ? undefined : setInterval(step, 90);
    return () => { removeEventListener("resize", fit); clearInterval(timer); };
  }, []);
  return <canvas ref={ref} className="rain" aria-hidden="true" />;
}
