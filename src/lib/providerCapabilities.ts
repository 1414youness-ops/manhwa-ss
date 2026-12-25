import { stripNegativeTokensFromPositive } from "./precisionEngine";

export type ImageAdapterId =
  | "gemini-image"
  | "cloudflare-ai"
  | "pollinations-free"
  | "openai-compatible"
  | "comfyui"
  | "a1111-webui";

export type PromptDialect = "relational-edit" | "regional-break" | "node-graph" | "text-prompt";

export interface ProviderCapabilities {
  adapter: ImageAdapterId;
  modelKey: string;
  labelAr: string;
  dialect: PromptDialect;
  maxPromptChars: number;
  maxNegativeChars: number;
  supportsNegativeParam: boolean;
  stripNegativeFromPositive: boolean;
  maxImageRefs: number;
  zeroBasedRefIndex: boolean;
  maxRefDimensionPx?: number;
  supportsPropBinding: boolean;
  supportsSeed: boolean;
  riskOfDualSelfRefBlend: boolean;
  allowPrevPanelChaining: boolean;
  supportsRegionalPrompter: boolean;
  supportsControlNet: boolean;
  supportsADetailer: boolean;
  supportsInpaintMask: boolean;
}

export interface UnifiedRefDescriptor {
  kind: "character" | "environment" | "style" | "prop";
  name: string;
  viewLabel?: string;
  entityType?: "human" | "dragon" | "creature" | "spirit";
  isHeroProp?: boolean;
  screenSide?: "left" | "center" | "right";
}

export interface CompiledProviderPayload {
  capabilities: ProviderCapabilities;
  prompt: string;
  negative: string;
  refBindings: string[];
  truncated: boolean;
  charCount: number;
}

/**
 * Single source of truth for prompt limits, reference indexing, negative-prompt isolation,
 * and spatial/editing capabilities across ALL current & future image providers.
 */
export function resolveProviderCapabilities(
  adapter: string,
  modelOverride?: string,
): ProviderCapabilities {
  const m = (modelOverride || "").trim().toLowerCase();

  if (adapter === "gemini-image") {
    return {
      adapter: "gemini-image",
      modelKey: m || "gemini-3.1-flash-lite-image",
      labelAr: "Gemini Images",
      dialect: "relational-edit",
      maxPromptChars: 1800,
      maxNegativeChars: 420,
      supportsNegativeParam: false,
      stripNegativeFromPositive: true,
      maxImageRefs: 4,
      zeroBasedRefIndex: false,
      supportsPropBinding: true,
      supportsSeed: false,
      riskOfDualSelfRefBlend: false,
      allowPrevPanelChaining: true,
      supportsRegionalPrompter: false,
      supportsControlNet: false,
      supportsADetailer: false,
      supportsInpaintMask: false,
    };
  }

  if (adapter === "cloudflare-ai") {
    if (m.includes("schnell")) {
      return {
        adapter: "cloudflare-ai",
        modelKey: "@cf/black-forest-labs/flux-1-schnell",
        labelAr: "Cloudflare Flux Schnell",
        dialect: "text-prompt",
        maxPromptChars: 1400,
        maxNegativeChars: 0,
        supportsNegativeParam: false,
        stripNegativeFromPositive: true,
        maxImageRefs: 0,
        zeroBasedRefIndex: true,
        supportsPropBinding: false,
        supportsSeed: true,
        riskOfDualSelfRefBlend: false,
        allowPrevPanelChaining: false,
        supportsRegionalPrompter: false,
        supportsControlNet: false,
        supportsADetailer: false,
        supportsInpaintMask: false,
      };
    }
    if (m.includes("stable-diffusion-xl") || m.includes("sdxl")) {
      return {
        adapter: "cloudflare-ai",
        modelKey: "@cf/stabilityai/stable-diffusion-xl-base-1.0",
        labelAr: "Cloudflare SDXL",
        dialect: "text-prompt",
        maxPromptChars: 1600,
        maxNegativeChars: 900,
        supportsNegativeParam: true,
        stripNegativeFromPositive: true,
        maxImageRefs: 0,
        zeroBasedRefIndex: false,
        supportsPropBinding: false,
        supportsSeed: true,
        riskOfDualSelfRefBlend: false,
        allowPrevPanelChaining: false,
        supportsRegionalPrompter: false,
        supportsControlNet: false,
        supportsADetailer: false,
        supportsInpaintMask: false,
      };
    }
    // FLUX.2 [klein] 4B on Cloudflare Workers AI:
    // Accepts multipart input_image_0..3 (<=512x512) and expects 0-based `image 0`..`image 3` prompt references.
    return {
      adapter: "cloudflare-ai",
      modelKey: "@cf/black-forest-labs/flux-2-klein-4b",
      labelAr: "Cloudflare Flux 2 Klein",
      dialect: "relational-edit",
      maxPromptChars: 1990,
      maxNegativeChars: 0,
      supportsNegativeParam: false,
      stripNegativeFromPositive: true,
      maxImageRefs: 4,
      zeroBasedRefIndex: true,
      maxRefDimensionPx: 512,
      supportsPropBinding: true,
      supportsSeed: true,
      riskOfDualSelfRefBlend: true,
      allowPrevPanelChaining: false,
      supportsRegionalPrompter: false,
      supportsControlNet: false,
      supportsADetailer: false,
      supportsInpaintMask: false,
    };
  }

  if (adapter === "pollinations-free") {
    return {
      adapter: "pollinations-free",
      modelKey: m || "flux",
      labelAr: "Pollinations",
      dialect: "text-prompt",
      maxPromptChars: 1100,
      maxNegativeChars: 0,
      supportsNegativeParam: false,
      stripNegativeFromPositive: true,
      maxImageRefs: 0,
      zeroBasedRefIndex: false,
      supportsPropBinding: false,
      supportsSeed: true,
      riskOfDualSelfRefBlend: false,
      allowPrevPanelChaining: false,
      supportsRegionalPrompter: false,
      supportsControlNet: false,
      supportsADetailer: false,
      supportsInpaintMask: false,
    };
  }

  if (adapter === "a1111-webui") {
    return {
      adapter: "a1111-webui",
      modelKey: m || "animagine-xl-4.0-opt.safetensors",
      labelAr: "AUTOMATIC1111 WebUI",
      dialect: "regional-break",
      maxPromptChars: 2600,
      maxNegativeChars: 1200,
      supportsNegativeParam: true,
      stripNegativeFromPositive: true,
      maxImageRefs: 3,
      zeroBasedRefIndex: false,
      supportsPropBinding: true,
      supportsSeed: true,
      riskOfDualSelfRefBlend: false,
      allowPrevPanelChaining: true,
      supportsRegionalPrompter: true,
      supportsControlNet: true,
      supportsADetailer: true,
      supportsInpaintMask: true,
    };
  }

  if (adapter === "comfyui") {
    return {
      adapter: "comfyui",
      modelKey: m || "comfy-workflow",
      labelAr: "ComfyUI",
      dialect: "node-graph",
      maxPromptChars: 2400,
      maxNegativeChars: 1200,
      supportsNegativeParam: true,
      stripNegativeFromPositive: true,
      maxImageRefs: 4,
      zeroBasedRefIndex: false,
      supportsPropBinding: true,
      supportsSeed: true,
      riskOfDualSelfRefBlend: false,
      allowPrevPanelChaining: true,
      supportsRegionalPrompter: false,
      supportsControlNet: true,
      supportsADetailer: false,
      supportsInpaintMask: true,
    };
  }

  // openai-compatible (default fallback)
  return {
    adapter: "openai-compatible",
    modelKey: m || "openai-compatible",
    labelAr: "OpenAI المتوافق",
    dialect: "relational-edit",
    maxPromptChars: 2000,
    maxNegativeChars: 600,
    supportsNegativeParam: false,
    stripNegativeFromPositive: true,
    maxImageRefs: 4,
    zeroBasedRefIndex: false,
    supportsPropBinding: true,
    supportsSeed: false,
    riskOfDualSelfRefBlend: true,
    allowPrevPanelChaining: false,
    supportsRegionalPrompter: false,
    supportsControlNet: false,
    supportsADetailer: false,
    supportsInpaintMask: false,
  };
}

function cleanInlinePromptTriggers(raw: string): string {
  if (!raw) return "";
  return stripNegativeTokensFromPositive(raw)
    .replace(/\b(?:avoid|negative|without|no)\s*:\s*[^.\n]*(?:\.|$)/gi, " ")
    .replace(/\[MULTI-ANGLE[^\]]*\]/gi, " ")
    .replace(
      /\b(?:no\s+text|zero\s+text|no\s+title|title\s+text|cover\s+title|typography|overlay\s+typography|watermark|logo|lettering|subtitle|caption|speech\s+bubbles?)\b/gi,
      " ",
    )
    .replace(/\b(?:hangul|chinese|cjk|arabic)\b/gi, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function shouldDropStandingBodyRef(params: {
  capabilities: Pick<ProviderCapabilities, "riskOfDualSelfRefBlend">;
  shotType?: string;
  action?: string;
  poseDirective?: string;
  handAndPropAction?: string;
}): boolean {
  if (!params.capabilities.riskOfDualSelfRefBlend) return false;
  const text = `${params.shotType || ""} ${params.action || ""} ${params.poseDirective || ""} ${params.handAndPropAction || ""}`.toLowerCase();
  return /action|fight|punch|kick|run|sprint|jump|fall|grab|hold|reach|raise|point|shoot|slash|climb|kneel|sit|sitting|crouch|lean|phone|smartphone|watch|drink|open|push|pull|type|write|close[-_\s]?up|medium[-_\s]?close|قتال|ضرب|ركض|قفز|سقوط|إمساك|يمسك|يرفع|يشير|يجلس|جلوس|ينحني|هاتف|جوال|ساعة|يفتح|يدفع|يسحب|قريب|ماكرو|حرك/.test(
    text,
  );
}

export function formatUnifiedRefBinding(
  ref: UnifiedRefDescriptor,
  index: number,
  slotPrefix: "Image" | "image" | "Ref" = "Ref",
  zeroBased = false,
): string {
  const num = zeroBased ? index : index + 1;
  const slot = `${slotPrefix} ${num}`;
  const sideHint = ref.screenSide ? ` on screen ${ref.screenSide}` : "";

  if (ref.kind === "character") {
    if (ref.viewLabel === "HIGH-RES FACE CROP") {
      return `${slot}: FACE of "${ref.name}"${sideHint} (match eyes/brows/hair/glasses/scars 1:1)`;
    }
    if (ref.viewLabel === "TORSO OUTFIT SWATCH ONLY") {
      return `${slot}: OUTFIT COLORS & CUT ONLY of "${ref.name}" (copy coat/shirt/pants colors — ignore standing arms)`;
    }
    if (ref.entityType && ref.entityType !== "human") {
      return `${slot}: ${ref.entityType} "${ref.name}"${sideHint} (keep non-human anatomy)`;
    }
    if (ref.viewLabel && /FULL|ANGLE|SINGLE|FRONT|SIDE|BACK|3\/4/i.test(ref.viewLabel)) {
      return `${slot}: FULL FIGURE & OUTFIT of "${ref.name}"${sideHint} (match exact face, hair, glasses & clothing colors 1:1)`;
    }
    return `${slot}: OUTFIT "${ref.name}"${sideHint} (match exact garment colors and silhouette)`;
  }
  if (ref.kind === "environment") {
    return `${slot}: LOC "${ref.name}" (keep architecture, landmarks & lighting)`;
  }
  if (ref.kind === "prop" || ref.isHeroProp) {
    return `${slot}: HERO PROP "${ref.name}" (ONE single prop matching exact silhouette)`;
  }
  return `${slot}: PREV PANEL (match lighting & color palette only)`;
}

/**
 * Builds a declarative relational lead-in sentence tailored for Qwen/Flux.2 multi-ref edit encoders
 * (explicitly referencing `image 0..3` on Klein or `Ref 1..4` on other multi-ref engines).
 */
export function buildDeclarativeRelationalLead(
  refs: UnifiedRefDescriptor[],
  slotPrefix: "Image" | "image" | "Ref",
  zeroBased: boolean,
): string {
  if (refs.length === 0) return "";
  const charParts: string[] = [];
  const envParts: string[] = [];
  const propParts: string[] = [];
  const seenCharNames = new Map<string, string[]>();

  refs.forEach((r, idx) => {
    const token = `${slotPrefix} ${zeroBased ? idx : idx + 1}`;
    if (r.kind === "character") {
      const prev = seenCharNames.get(r.name) || [];
      prev.push(
        r.viewLabel === "HIGH-RES FACE CROP"
          ? `${token} (face)`
          : r.viewLabel === "TORSO OUTFIT SWATCH ONLY"
            ? `${token} (outfit colors)`
            : `${token}${r.screenSide ? ` on ${r.screenSide}` : ""}`,
      );
      seenCharNames.set(r.name, prev);
    } else if (r.kind === "environment") {
      envParts.push(`inside location from ${token}`);
    } else if (r.kind === "prop" || r.isHeroProp) {
      propParts.push(`with ONE single "${r.name}" from ${token}`);
    }
  });

  for (const [name, tokens] of seenCharNames.entries()) {
    charParts.push(`place "${name}" using ${tokens.join(" + ")}`);
  }

  return [
    charParts.length > 0 ? charParts.join("; ") : "",
    envParts[0] || "",
    propParts[0] || "",
  ]
    .filter(Boolean)
    .join(", ");
}

/**
 * Builds an AUTOMATIC1111 Regional Prompter `BREAK` multi-column prompt
 * separating left/center/right characters cleanly to prevent cross-attention bleeding.
 */
export function compileRegionalBreakPrompt(params: {
  baseStyleScene: string;
  regions: Array<{
    side: "left" | "center" | "right";
    description: string;
  }>;
}): {
  prompt: string;
  columnRatios: string;
} {
  const ordered = [...params.regions].sort((a, b) => {
    const rank = { left: 0, center: 1, right: 2 };
    return rank[a.side] - rank[b.side];
  });
  if (ordered.length <= 1) {
    const one = ordered[0]?.description || "";
    return {
      prompt: [params.baseStyleScene, one].filter(Boolean).join(", "),
      columnRatios: "1",
    };
  }
  const ratios = ordered.map(() => "1").join(",");
  const prompt = [
    params.baseStyleScene.trim(),
    ...ordered.map((r) => r.description.trim()).filter(Boolean),
  ]
    .filter(Boolean)
    .join(" BREAK ");
  return { prompt, columnRatios: ratios };
}

/**
 * Allocates reference image slots cleanly within maxTotalRefs:
 * - Single-character scenes: keep [lead.faceRef, lead.angleRef, envRef, propRef/styleRef].
 * - Multi-character scenes (2+ chars): send ONE full-figure angle ref (face + full outfit)
 *   per character BEFORE burning a second slot on character #1, while ALWAYS reserving
 *   a slot for the environment ref when present so outfits & backgrounds stay locked.
 */
export function allocateReferenceSlots<T>(params: {
  charPairs: Array<{ faceRef: T | null; angleRef: T }>;
  envRef: T | null;
  propRef: T | null;
  styleRef: T | null;
  maxTotalRefs: number;
  allowSecondSlotForLeadInMulti?: boolean;
  allowStyleRef?: boolean;
}): T[] {
  const { charPairs, envRef, propRef, styleRef, maxTotalRefs, allowStyleRef = true } = params;
  if (maxTotalRefs <= 0) return [];

  const effectiveStyleRef = allowStyleRef ? styleRef : null;
  const result: T[] = [];
  const reservedForEnv = envRef ? 1 : 0;
  const charBudget = Math.max(0, maxTotalRefs - reservedForEnv);

  if (charPairs.length === 1) {
    const lead = charPairs[0];
    if (lead.faceRef && result.length < charBudget) {
      result.push(lead.faceRef);
    }
    if (result.length < charBudget) {
      result.push(lead.angleRef);
    }
    if (envRef && result.length < maxTotalRefs) result.push(envRef);
    if (propRef && result.length < maxTotalRefs) result.push(propRef);
    if (effectiveStyleRef && result.length < maxTotalRefs) result.push(effectiveStyleRef);
    return result.slice(0, maxTotalRefs);
  }

  // Multi-character (2+): reserve room for envRef (and propRef if at least 2 chars still fit)
  const canReserveProp = Boolean(propRef && maxTotalRefs - reservedForEnv - 1 >= Math.min(2, charPairs.length));
  const reservedForProp = canReserveProp ? 1 : 0;
  const multiCharBudget = Math.max(0, maxTotalRefs - reservedForEnv - reservedForProp);

  for (let i = 0; i < charPairs.length && result.length < multiCharBudget; i++) {
    result.push(charPairs[i].angleRef);
  }
  if (envRef && result.length < maxTotalRefs) result.push(envRef);
  if (propRef && result.length < maxTotalRefs) result.push(propRef);

  if (
    params.allowSecondSlotForLeadInMulti &&
    charPairs[0]?.faceRef &&
    result.length < maxTotalRefs
  ) {
    result.push(charPairs[0].faceRef);
  }
  if (effectiveStyleRef && result.length < maxTotalRefs) {
    result.push(effectiveStyleRef);
  }
  return result.slice(0, maxTotalRefs);
}

/**
 * Compiles a clean, provider-safe prompt payload across any configured image engine:
 * - Zero negative-token leakage into positive-only models.
 * - Zero-based `image 0..3` bindings on Klein vs 1-based `Ref 1..4` elsewhere.
 * - Declarative spatial relation lead-in for relational-edit models.
 * - Guarantees final prompt stays strictly inside maxPromptChars.
 */
export function compileProviderPrompt(params: {
  adapter: string;
  modelOverride?: string;
  rawPrompt: string;
  compactPrompt?: string;
  negativePrompt?: string;
  refs?: UnifiedRefDescriptor[];
  isReferenceSheet?: boolean;
  slotPrefix?: "Image" | "image" | "Ref";
}): CompiledProviderPayload {
  const capabilities = resolveProviderCapabilities(params.adapter, params.modelOverride);
  const refs = (params.refs || []).slice(0, Math.max(0, capabilities.maxImageRefs));

  const nonHumanRefs = refs.filter(
    (r) => r.kind === "character" && r.entityType && r.entityType !== "human",
  );
  const creatureNegative =
    nonHumanRefs.length > 0
      ? "humanoid dragon, dragon-man, gijinka, half-human beast, human face on dragon, human hair on dragon, dragon wearing clothes"
      : "";

  const negative = capabilities.supportsNegativeParam
    ? [params.negativePrompt?.trim() || "", creatureNegative]
        .filter(Boolean)
        .join(", ")
        .slice(0, capabilities.maxNegativeChars)
    : "";

  const preferredRaw =
    typeof params.compactPrompt === "string" && params.compactPrompt.trim()
      ? params.compactPrompt.trim()
      : params.rawPrompt
          .split("\n")
          .filter(
            (line) =>
              !line.startsWith("REFERENCES_ATTACHED:") &&
              !line.startsWith("EXCLUSIONS:") &&
              !line.startsWith("LETTERING:") &&
              !line.startsWith("Avoid:") &&
              !line.startsWith("Negative:"),
          )
          .join(" ");

  const cleanBody = capabilities.stripNegativeFromPositive
    ? cleanInlinePromptTriggers(preferredRaw)
    : preferredRaw.replace(/\s{2,}/g, " ").trim();

  const slotPrefix: "Image" | "image" | "Ref" =
    params.slotPrefix || (capabilities.zeroBasedRefIndex ? "image" : "Ref");

  const relationalLead =
    !params.isReferenceSheet && capabilities.dialect === "relational-edit" && refs.length > 0
      ? buildDeclarativeRelationalLead(refs, slotPrefix, capabilities.zeroBasedRefIndex)
      : "";

  const framePrefix = params.isReferenceSheet
    ? ""
    : relationalLead
      ? `Single full-bleed comic panel, each character appears once: ${relationalLead}. `
      : "Single full-bleed comic panel, each character appears once. ";

  const nonHumanLock =
    nonHumanRefs.length > 0
      ? ` Non-human anatomy: ${nonHumanRefs
          .map((r) => `${r.name} is strictly a ${r.entityType} creature`)
          .join("; ")}.`
      : "";

  const refBindings = refs.map((r, i) =>
    formatUnifiedRefBinding(r, i, slotPrefix, capabilities.zeroBasedRefIndex),
  );
  const refsClause = refBindings.length > 0 ? ` Refs: ${refBindings.join("; ")}.` : "";

  const reserve = framePrefix.length + nonHumanLock.length + refsClause.length + 2;
  const bodyBudget = Math.max(80, capabilities.maxPromptChars - reserve);
  const truncated = cleanBody.length > bodyBudget;
  const clippedBody = truncated ? cleanBody.slice(0, bodyBudget).trim() : cleanBody;

  const finalPrompt = `${framePrefix}${clippedBody}${nonHumanLock}${refsClause}`
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, capabilities.maxPromptChars);

  return {
    capabilities,
    prompt: finalPrompt,
    negative,
    refBindings,
    truncated,
    charCount: finalPrompt.length,
  };
}
