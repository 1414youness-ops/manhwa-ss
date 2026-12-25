import sharp, { type OverlayOptions } from "sharp";

/**
 * Corner-seeded BFS flood-fill background remover returning a clean transparent PNG buffer.
 * Preserves interior whites (eyes, shirts, paper sheets, highlight glints) while removing solid
 * white/black/flat studio backdrops cleanly.
 */
export async function removeSolidBgToPngBuffer(
  inputBuffer: Buffer,
  tolerance = 36,
): Promise<{ png: Buffer; width: number; height: number; removedRatio: number }> {
  const { data, info } = await sharp(inputBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const buf = Buffer.from(data);
  const tol = Math.min(95, Math.max(12, tolerance));

  const samplePixel = (x: number, y: number): [number, number, number] => {
    const i = (y * w + x) * 4;
    return [buf[i], buf[i + 1], buf[i + 2]];
  };

  const seeds: [number, number, number][] = [
    samplePixel(0, 0),
    samplePixel(w - 1, 0),
    samplePixel(0, h - 1),
    samplePixel(w - 1, h - 1),
    samplePixel(Math.floor(w / 2), 0),
    samplePixel(Math.floor(w / 2), h - 1),
  ];

  const distToBg = (idx: number): number => {
    const r = buf[idx];
    const g = buf[idx + 1];
    const b = buf[idx + 2];
    let best = 999;
    for (const [sr, sg, sb] of seeds) {
      const d = Math.sqrt((r - sr) ** 2 + (g - sg) ** 2 + (b - sb) ** 2);
      if (d < best) best = d;
    }
    return best;
  };

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const p = y * w + x;
    if (visited[p]) return;
    visited[p] = 1;
    if (distToBg(p * 4) <= tol) {
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }

  let removed = 0;
  while (head < tail) {
    const p = queue[head++];
    buf[p * 4 + 3] = 0;
    removed++;
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) push(x - 1, y);
    if (x + 1 < w) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y + 1 < h) push(x, y + 1);
  }

  // 1px soft fringe feather on border pixels touching transparency
  const fringeTol = tol * 1.35;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      const aIdx = p * 4 + 3;
      if (buf[aIdx] === 0) continue;
      const touchesTransparent =
        buf[(p - 1) * 4 + 3] === 0 ||
        buf[(p + 1) * 4 + 3] === 0 ||
        buf[(p - w) * 4 + 3] === 0 ||
        buf[(p + w) * 4 + 3] === 0;
      if (touchesTransparent && distToBg(p * 4) <= fringeTol) {
        buf[aIdx] = Math.round(buf[aIdx] * 0.45);
      }
    }
  }

  const png = await sharp(buf, { raw: { width: w, height: h, channels: 4 } })
    .png({ compressionLevel: 8 })
    .toBuffer();

  return {
    png,
    width: w,
    height: h,
    removedRatio: w * h > 0 ? removed / (w * h) : 0,
  };
}

/**
 * Finds contiguous ink-containing column ranges in a white-background pose row
 * so uneven pose widths slice cleanly without slicing through limbs or props.
 */
function findHorizontalContentSpans(
  rgbData: Buffer,
  w: number,
  h: number,
  channels: number,
  yStart: number,
  yEnd: number,
): Array<{ left: number; right: number }> {
  const rowH = Math.max(1, yEnd - yStart);
  const inkThreshold = Math.max(2, Math.floor(rowH * 0.008));
  const activeCols = new Uint8Array(w);

  for (let x = 0; x < w; x++) {
    let darkCount = 0;
    for (let y = yStart; y < yEnd; y++) {
      const idx = (y * w + x) * channels;
      const r = rgbData[idx];
      const g = rgbData[idx + 1];
      const b = rgbData[idx + 2];
      // Non-white pixel check
      if (r < 240 || g < 240 || b < 240) {
        darkCount++;
      }
    }
    if (darkCount >= inkThreshold) activeCols[x] = 1;
  }

  const spans: Array<{ left: number; right: number }> = [];
  let inSpan = false;
  let start = 0;
  const minGapPx = Math.max(6, Math.floor(w * 0.012));

  let x = 0;
  while (x < w) {
    if (activeCols[x] && !inSpan) {
      inSpan = true;
      start = x;
    } else if (!activeCols[x] && inSpan) {
      let gapEnd = x;
      while (gapEnd < w && !activeCols[gapEnd]) gapEnd++;
      if (gapEnd - x >= minGapPx || gapEnd >= w) {
        const spanW = x - start;
        if (spanW >= Math.max(28, Math.floor(w * 0.05))) {
          spans.push({ left: start, right: x });
        }
        inSpan = false;
      }
      x = gapEnd;
      continue;
    }
    x++;
  }
  if (inSpan && w - start >= Math.max(28, Math.floor(w * 0.05))) {
    spans.push({ left: start, right: w });
  }
  return spans;
}

/**
 * Slices a generated pure-white pose sheet into individual transparent PNG cutouts.
 * Supports both single-row (4 poses) and 2-row grids (6 poses) with clean fallback grid math.
 */
export async function splitPoseSheetIntoCutouts(
  sheetBuffer: Buffer,
  expectedCount = 4,
): Promise<Array<{ png: Buffer; width: number; height: number }>> {
  const { data, info } = await sharp(sheetBuffer)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const ch = info.channels;

  // Detect whether the sheet is arranged in 1 row or 2 rows by inspecting the middle horizontal band
  const useTwoRows = expectedCount >= 5 || h >= w * 0.8;
  const rowBands: Array<{ top: number; bottom: number }> = useTwoRows
    ? [
        { top: 0, bottom: Math.floor(h * 0.5) },
        { top: Math.floor(h * 0.5), bottom: h },
      ]
    : [{ top: 0, bottom: h }];

  const boxes: Array<{ left: number; top: number; width: number; height: number }> = [];

  for (const band of rowBands) {
    const spans = findHorizontalContentSpans(data, w, h, ch, band.top, band.bottom);
    const expectedPerRow = useTwoRows ? Math.ceil(expectedCount / 2) : expectedCount;

    if (spans.length >= 2 && spans.length <= expectedPerRow + 2) {
      for (const s of spans.slice(0, expectedPerRow)) {
        const padX = Math.floor(Math.min(18, (s.right - s.left) * 0.08));
        const left = Math.max(0, s.left - padX);
        const right = Math.min(w, s.right + padX);
        boxes.push({
          left,
          top: band.top,
          width: Math.max(16, right - left),
          height: Math.max(16, band.bottom - band.top),
        });
      }
    } else {
      const cellW = Math.floor(w / expectedPerRow);
      for (let i = 0; i < expectedPerRow; i++) {
        boxes.push({
          left: i * cellW,
          top: band.top,
          width: i === expectedPerRow - 1 ? w - i * cellW : cellW,
          height: Math.max(16, band.bottom - band.top),
        });
      }
    }
  }

  const results: Array<{ png: Buffer; width: number; height: number }> = [];
  for (const box of boxes.slice(0, Math.max(1, expectedCount))) {
    const cropped = await sharp(sheetBuffer)
      .extract(box)
      .png()
      .toBuffer();
    const cutout = await removeSolidBgToPngBuffer(cropped, 34);
    try {
      const trimmed = await sharp(cutout.png)
        .trim({ threshold: 10 })
        .png({ compressionLevel: 8 })
        .toBuffer({ resolveWithObject: true });
      if (trimmed.info.width >= 20 && trimmed.info.height >= 20) {
        results.push({
          png: trimmed.data,
          width: trimmed.info.width,
          height: trimmed.info.height,
        });
        continue;
      }
    } catch {
      // Fallback to untrimmed cutout
    }
    results.push({
      png: cutout.png,
      width: cutout.width,
      height: cutout.height,
    });
  }

  return results;
}

/**
 * Deterministic pixel-preserving mask composite for localized inpainting:
 * Pixels where mask is BLACK (0) stay 1:1 untouched from baseBuffer.
 * Pixels where mask is WHITE (255) take pixels from editedBuffer (with gentle edge feather).
 */
export async function applyMaskComposite(
  baseBuffer: Buffer,
  editedBuffer: Buffer,
  maskBuffer: Buffer,
): Promise<Buffer> {
  const baseRaw = await sharp(baseBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const w = baseRaw.info.width;
  const h = baseRaw.info.height;

  const editedRaw = await sharp(editedBuffer)
    .resize(w, h, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer();

  // Slightly blur mask by 1.5px to prevent harsh pixel seam at mask edges
  const maskGray = await sharp(maskBuffer)
    .resize(w, h, { fit: "fill" })
    .grayscale()
    .blur(1.5)
    .raw()
    .toBuffer();

  const out = Buffer.from(baseRaw.data);
  const totalPixels = w * h;
  for (let i = 0; i < totalPixels; i++) {
    const m = maskGray[i] / 255;
    if (m <= 0.01) continue; // Keep base pixel 1:1 untouched
    const idx = i * 4;
    if (m >= 0.99) {
      out[idx] = editedRaw[idx];
      out[idx + 1] = editedRaw[idx + 1];
      out[idx + 2] = editedRaw[idx + 2];
      out[idx + 3] = 255;
    } else {
      out[idx] = Math.round(baseRaw.data[idx] * (1 - m) + editedRaw[idx] * m);
      out[idx + 1] = Math.round(baseRaw.data[idx + 1] * (1 - m) + editedRaw[idx + 1] * m);
      out[idx + 2] = Math.round(baseRaw.data[idx + 2] * (1 - m) + editedRaw[idx + 2] * m);
      out[idx + 3] = 255;
    }
  }

  return sharp(out, { raw: { width: w, height: h, channels: 4 } })
    .png({ compressionLevel: 8 })
    .toBuffer();
}

/**
 * Deterministic server-side compositor for Gate 2 "reuse" dialogue/reaction panels.
 * Composites a transparent Pose Bank character cutout over a locked SceneAnchor background
 * with a soft grounded contact shadow and optional horizontal framing crop (left/center/right).
 * Costs ZERO image-generation credits.
 */
export async function compositeReusableDialoguePanel(params: {
  backgroundBuffer: Buffer;
  poseCutoutBuffer?: Buffer | null;
  width?: number;
  height?: number;
  characterSide?: "left" | "center" | "right";
  flipX?: boolean;
  poseScale?: number;
}): Promise<Buffer> {
  const W = params.width || 800;
  const H = params.height || 1200;

  const base = await sharp(params.backgroundBuffer)
    .resize(W, H, { fit: "cover", position: "center" })
    .modulate({ brightness: 0.94, saturation: 0.95 })
    .ensureAlpha()
    .png()
    .toBuffer();

  if (!params.poseCutoutBuffer) {
    return base;
  }

  const targetH = Math.round(H * Math.min(0.92, Math.max(0.45, params.poseScale ?? 0.78)));
  let poseSharp = sharp(params.poseCutoutBuffer).ensureAlpha();
  if (params.flipX) {
    poseSharp = poseSharp.flop();
  }
  const resizedPose = await poseSharp
    .resize({ height: targetH, fit: "inside", withoutEnlargement: false })
    .png()
    .toBuffer({ resolveWithObject: true });

  const pw = resizedPose.info.width;
  const ph = resizedPose.info.height;
  const side = params.characterSide || "center";
  const left =
    side === "left"
      ? Math.max(0, Math.round(W * 0.28 - pw / 2))
      : side === "right"
        ? Math.max(0, Math.min(W - pw, Math.round(W * 0.72 - pw / 2)))
        : Math.max(0, Math.round((W - pw) / 2));
  const top = Math.max(0, Math.min(H - ph, H - ph - Math.round(H * 0.02)));

  // Soft elliptical contact shadow beneath character feet
  const shadowSvg = Buffer.from(
    `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="${left + Math.round(pw / 2)}" cy="${Math.min(H - 8, top + ph - 8)}" rx="${Math.round(pw * 0.32)}" ry="${Math.max(10, Math.round(pw * 0.055))}" fill="rgba(0,0,0,0.28)" />
    </svg>`,
  );

  return sharp(base)
    .composite([
      { input: shadowSvg, top: 0, left: 0 },
      { input: resizedPose.data, top, left },
    ])
    .png({ compressionLevel: 8 })
    .toBuffer();
}

export interface SplitPassCharacterPlacement {
  cutoutBuffer: Buffer;
  side: "left" | "center" | "right";
  flipX?: boolean;
  scale?: number;
}

/**
 * Deterministic server-side Split-Pass layered compositor (`manga-studio` / `TaleDiffusion` bypass):
 * Composites 1-3 independently rendered single-character PNG cutouts (zero cross-attention leakage)
 * over a locked SceneAnchor background with grounded contact shadows and depth-proportion scaling.
 */
export async function compositeMultiCharacterPanel(params: {
  backgroundBuffer: Buffer;
  characters: SplitPassCharacterPlacement[];
  width?: number;
  height?: number;
}): Promise<Buffer> {
  const W = params.width || 800;
  const H = params.height || 1200;

  const base = await sharp(params.backgroundBuffer)
    .resize(W, H, { fit: "cover", position: "center" })
    .modulate({ brightness: 0.93, saturation: 0.95 })
    .ensureAlpha()
    .png()
    .toBuffer();

  if (!params.characters || params.characters.length === 0) {
    return base;
  }

  const composites: OverlayOptions[] = [];
  const count = Math.min(3, params.characters.length);

  // Order center/background slightly smaller behind foreground characters
  const ordered = [...params.characters.slice(0, 3)].sort((a, b) => {
    const rank = (s: "left" | "center" | "right") => (s === "center" ? 0 : 1);
    return rank(a.side) - rank(b.side);
  });

  for (let i = 0; i < ordered.length; i++) {
    const ch = ordered[i];
    const defaultScale = count === 1 ? 0.8 : ch.side === "center" && count >= 3 ? 0.68 : 0.76;
    const targetH = Math.round(H * Math.min(0.92, Math.max(0.45, ch.scale ?? defaultScale)));
    let poseSharp = sharp(ch.cutoutBuffer).ensureAlpha();
    if (ch.flipX) {
      poseSharp = poseSharp.flop();
    }
    const resized = await poseSharp
      .resize({ height: targetH, fit: "inside", withoutEnlargement: false })
      .png()
      .toBuffer({ resolveWithObject: true });

    const pw = resized.info.width;
    const ph = resized.info.height;
    const anchorX =
      ch.side === "left"
        ? count >= 2
          ? W * 0.27
          : W * 0.34
        : ch.side === "right"
          ? count >= 2
            ? W * 0.73
            : W * 0.66
          : W * 0.5;
    const left = Math.max(0, Math.min(W - pw, Math.round(anchorX - pw / 2)));
    const top = Math.max(0, Math.min(H - ph, H - ph - Math.round(H * 0.02)));

    const shadowSvg = Buffer.from(
      `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="${left + Math.round(pw / 2)}" cy="${Math.min(H - 8, top + ph - 8)}" rx="${Math.round(pw * 0.32)}" ry="${Math.max(10, Math.round(pw * 0.055))}" fill="rgba(0,0,0,0.30)" />
      </svg>`,
    );

    composites.push({ input: shadowSvg, top: 0, left: 0 });
    composites.push({ input: resized.data, top, left });
  }

  return sharp(base).composite(composites).png({ compressionLevel: 8 }).toBuffer();
}

