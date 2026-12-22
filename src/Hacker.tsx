import { useEffect, useRef } from "react";

// The masked hacker from the posters. One half of the mask is listed; the other is its mirror.
const facets: [string, string][] = [
  ["540,372 455,392 540,470", "#5b6478"], ["455,392 392,470 540,470", "#3d4558"], ["392,470 366,560 470,548 540,470", "#2b3243"],
  ["540,470 470,548 540,600", "#4a5367"], ["366,560 372,650 440,632 470,548", "#1e2432"], ["470,548 440,632 498,640 540,600", "#161b27"],
  ["372,650 398,752 470,728 440,632", "#333b4e"], ["440,632 498,640 512,722 470,728", "#485166"], ["498,640 540,600 540,742 512,722", "#6b7489"],
  ["398,752 448,842 500,790 470,728", "#3a3a35"], ["470,728 512,722 540,742 540,800 500,790", "#2e3647"], ["448,842 505,892 540,896 540,800 500,790", "#73643b"],
];
const Half = () => (
  <g>
    <path d="M541 236C402 238 306 340 286 520C276 640 268 760 190 850C90 930-10 1000-60 1200H541Z" fill="#0b0d14" />
    <path d="M540 236C402 238 306 340 286 520C276 640 268 760 190 850C90 930-10 1000-60 1200" fill="none" stroke="#25e08a" strokeWidth="6" />
    <path d="M541 318C430 322 356 408 344 548C334 690 372 822 462 926C490 958 516 972 541 976Z" fill="#030306" />
    {facets.map(([points, fill]) => <polygon key={points} points={points} fill={fill} stroke="#0b0e16" strokeWidth="2.5" strokeLinejoin="round" />)}
    <path d="M366 560L372 650L398 752L448 842" fill="none" stroke="#25e08a" strokeWidth="7" opacity=".55" />
  </g>
);

export function Mask() {
  return (
    <g>
      <Half />
      <g transform="translate(1080 0) scale(-1 1)"><Half /></g>
      <ellipse className="mouth" cx="540" cy="846" rx="52" ry="12" fill="#ffc400" />
      <path d="M478 818L540 826L602 818M486 842L540 849L594 842M500 866L540 871L580 866" fill="none" stroke="#07090f" strokeWidth="9" strokeLinecap="round" />
      <g className="eyes">
        <path d="M408 572L468 604L408 636" fill="none" stroke="#ffc400" strokeWidth="18" />
        <rect x="606" y="620" width="78" height="18" fill="#ffc400" />
      </g>
    </g>
  );
}

export function Hacker() {
  return (
    <svg className="hacker" viewBox="60 215 960 885" aria-hidden="true">
      <Mask />
      <path d="M262 985H818L858 1210H222Z" fill="#23283a" stroke="#ffc400" strokeWidth="4" />
      <g fill="#0b0d14" stroke="#3c4356" strokeWidth="3">
        {[[276, 962, 82], [312, 952, 92], [348, 956, 86], [384, 966, 72], [664, 966, 72], [700, 956, 86], [736, 952, 92], [772, 962, 82]].map(([x, y, h]) => (
          <rect key={x} x={x} y={y} width="32" height={h} rx="16" />
        ))}
      </g>
    </svg>
  );
}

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
