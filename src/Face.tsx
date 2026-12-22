// Original drawn characters. The mouth moves while the browser reads their lines.
export default function Face({ who, talking }: { who: "customer" | "journalist"; talking: boolean }) {
  const woman = who === "customer";
  const skin = woman ? "#8a5a3c" : "#c98e68";
  return (
    <svg className={talking ? "face talking" : "face"} viewBox="0 0 120 120" role="img"
      aria-label={woman ? "Drawing of Naledi" : "Drawing of Sam"}>
      <rect width="120" height="120" fill={woman ? "#f2c94c" : "#9fc3d9"} />
      <path d="M18 120c4-24 22-33 42-33s38 9 42 33z" fill={woman ? "#2f6f5e" : "#37414d"} />
      <rect x="50" y="72" width="20" height="20" rx="8" fill={skin} />
      {woman && <circle cx="60" cy="22" r="17" fill="#1d1512" />}
      <ellipse cx="60" cy="54" rx="29" ry="33" fill={skin} />
      <path fill={woman ? "#1d1512" : "#4a3628"}
        d={woman ? "M31 52c-2-26 14-33 29-33s31 7 29 33c-7-14-16-19-29-19s-22 5-29 19z"
          : "M31 46c0-20 13-28 30-28 18 0 30 10 28 30-6-12-8-15-12-17-10 6-28 8-41 6-2 2-4 5-5 9z"} />
      <g className="eyes" fill="#17100c">
        <ellipse cx="49" cy="54" rx="3.4" ry="4" />
        <ellipse cx="71" cy="54" rx="3.4" ry="4" />
      </g>
      <path d="M42 46q7-4 13 0M65 46q6-4 13 0" stroke="#17100c" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      {woman ? <g fill="#e8603c"><circle cx="31" cy="66" r="4" /><circle cx="89" cy="66" r="4" /></g>
        : <g stroke="#1f2933" strokeWidth="2.2" fill="none"><circle cx="49" cy="54" r="9" /><circle cx="71" cy="54" r="9" /><path d="M58 54h4" /></g>}
      <ellipse className="mouth" cx="60" cy="71" rx="9" ry="2.6" fill="#4a1f1a" />
    </svg>
  );
}
