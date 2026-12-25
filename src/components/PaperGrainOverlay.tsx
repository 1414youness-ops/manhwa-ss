import { useId } from "react";

interface PaperGrainOverlayProps {
  enabled?: boolean;
  opacity?: number;
}

/**
 * Subtle editorial SVG paper-grain overlay that visually unifies raster panel artwork
 * and crisp pure-vector speech balloons into a cohesive printed manhwa feel.
 */
export function PaperGrainOverlay({ enabled = true, opacity = 0.045 }: PaperGrainOverlayProps) {
  const filterId = `sifr-grain-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  if (!enabled) return null;

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full mix-blend-overlay"
      style={{ opacity, zIndex: 9 }}
    >
      <filter id={filterId}>
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.82"
          numOctaves="2"
          stitchTiles="stitch"
        />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width="100%" height="100%" filter={`url(#${filterId})`} />
    </svg>
  );
}
