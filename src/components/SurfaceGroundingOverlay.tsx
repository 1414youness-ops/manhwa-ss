import type { DetectedSurfaceBox } from "../types/studio";

interface SurfaceGroundingOverlayProps {
  surfaces?: DetectedSurfaceBox[];
  showDebugBoxes?: boolean;
}

function parseHHMM(raw?: string): { hours: number; minutes: number; text: string } {
  const m = (raw || "").match(/(\d{1,2}):(\d{2})/);
  if (!m) return { hours: 23, minutes: 54, text: "23:54" };
  const h = Math.max(0, Math.min(23, Number(m[1])));
  const min = Math.max(0, Math.min(59, Number(m[2])));
  return {
    hours: h,
    minutes: min,
    text: `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`,
  };
}

/**
 * Renders razor-sharp zero-hallucination vector overlays (exact analog clock hands,
 * digital display readout, phone screen Arabic message, punched ticket stamp) locked
 * strictly inside normalized [ymin, xmin, ymax, xmax] 0-1000 surface bounding boxes.
 */
export function SurfaceGroundingOverlay({
  surfaces,
  showDebugBoxes = false,
}: SurfaceGroundingOverlayProps) {
  const active = (surfaces || []).filter((s) => s.enabled !== false);
  if (active.length === 0) return null;

  return (
    <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 4 }}>
      {active.map((surf) => {
        const [ymin, xmin, ymax, xmax] = surf.box2d;
        const left = Math.max(0, Math.min(98, xmin / 10));
        const top = Math.max(0, Math.min(98, ymin / 10));
        const width = Math.max(4, Math.min(100 - left, (xmax - xmin) / 10));
        const height = Math.max(4, Math.min(100 - top, (ymax - ymin) / 10));

        const boxStyle: React.CSSProperties = {
          left: `${left}%`,
          top: `${top}%`,
          width: `${width}%`,
          height: `${height}%`,
        };

        if (surf.kind === "clock") {
          const { hours, minutes, text } = parseHHMM(surf.overlayTime || surf.overlayText);
          const minuteAngle = minutes * 6;
          const hourAngle = (hours % 12) * 30 + minutes * 0.5;
          return (
            <div
              key={surf.id}
              style={boxStyle}
              className={`absolute flex items-center justify-center ${
                showDebugBoxes ? "ring-1 ring-amber-400/80" : ""
              }`}
              title={`${surf.label || "ساعة"} (${text})`}
            >
              <svg viewBox="0 0 100 100" className="w-full h-full">
                {/* Clean antique dial disc masking any hallucinated AI hands */}
                <circle
                  cx="50"
                  cy="50"
                  r="43"
                  fill="#f3ead3"
                  fillOpacity="0.94"
                  stroke="#3b2c1a"
                  strokeWidth="3.5"
                />
                {Array.from({ length: 12 }).map((_, i) => {
                  const a = (i * 30 * Math.PI) / 180;
                  const x1 = 50 + Math.sin(a) * 34;
                  const y1 = 50 - Math.cos(a) * 34;
                  const x2 = 50 + Math.sin(a) * 40;
                  const y2 = 50 - Math.cos(a) * 40;
                  return (
                    <line
                      key={i}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="#2a1f12"
                      strokeWidth={i % 3 === 0 ? "3" : "1.5"}
                      strokeLinecap="round"
                    />
                  );
                })}
                {/* Hour hand */}
                <line
                  x1="50"
                  y1="50"
                  x2="50"
                  y2="25"
                  stroke="#18120c"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  transform={`rotate(${hourAngle} 50 50)`}
                />
                {/* Minute hand */}
                <line
                  x1="50"
                  y1="50"
                  x2="50"
                  y2="14"
                  stroke="#18120c"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  transform={`rotate(${minuteAngle} 50 50)`}
                />
                <circle cx="50" cy="50" r="3.6" fill="#9a3412" />
              </svg>
            </div>
          );
        }

        if (surf.kind === "phone" || surf.kind === "screen") {
          const display = surf.overlayText || surf.overlayTime || "23:54";
          return (
            <div
              key={surf.id}
              dir="rtl"
              style={boxStyle}
              className={`absolute flex flex-col items-center justify-center p-1.5 rounded-[3px] bg-slate-950/92 border border-sky-400/70 text-sky-100 text-center leading-tight ${
                showDebugBoxes ? "ring-1 ring-sky-400" : ""
              }`}
            >
              {surf.overlayTime ? (
                <span className="font-mono text-[10px] font-bold text-sky-300 tabular-nums">
                  {surf.overlayTime}
                </span>
              ) : null}
              <span className="text-[10px] font-semibold line-clamp-3">{display}</span>
            </div>
          );
        }

        if (surf.kind === "ticket" || surf.kind === "document") {
          return (
            <div
              key={surf.id}
              dir="rtl"
              style={boxStyle}
              className={`absolute flex items-center justify-center px-1.5 py-0.5 rounded-[2px] bg-[#f5ecd4]/95 border border-[#6e5637] text-[#1c160f] text-center font-mono text-[9.5px] font-bold leading-tight ${
                showDebugBoxes ? "ring-1 ring-amber-500" : ""
              }`}
            >
              <span className="line-clamp-2">{surf.overlayText || surf.overlayTime || "23:54"}</span>
            </div>
          );
        }

        return null;
      })}
    </div>
  );
}
