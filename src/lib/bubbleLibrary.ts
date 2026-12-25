import type { BubbleStyleId, DialogueBubble } from "../types/studio";

export type CanonicalBubbleStyleId =
  | "classic"
  | "linked-duo"
  | "ominous-spike"
  | "noir-vortex"
  | "golden-sunburst"
  | "holo-hud"
  | "royal-caption"
  | "soft-petal"
  | "impact-burst"
  | "silent-void"
  | "case-dossier"
  | "clockwork-whisper";

export interface BubbleStyleDefinition {
  id: CanonicalBubbleStyleId;
  labelAr: string;
  shortDescAr: string;
  moodTags: string[];
  kindHint: DialogueBubble["kind"];
  defaultPalette: NonNullable<DialogueBubble["palette"]>;
  fontFamily: NonNullable<DialogueBubble["fontFamily"]>;
  hasTail: boolean;
  isStudioSignature?: boolean;
  preview: {
    bg: string;
    border: string;
    text: string;
    accent?: string;
  };
}

/**
 * Complete 12-style pure-vector manhwa balloon library, including 2 exclusive studio signatures.
 * Zero image-generation cost and razor-sharp Arabic typography at any zoom level.
 */
export const BUBBLE_STYLE_LIBRARY: BubbleStyleDefinition[] = [
  {
    id: "classic",
    labelAr: "البيضاوي الكلاسيكي",
    shortDescAr: "حوار يومي نقي بحد حبري وذيل منحني",
    moodTags: ["حوار", "هادئ", "طبيعي", "تفسير"],
    kindHint: "speech",
    defaultPalette: "auto",
    fontFamily: "comic",
    hasTail: true,
    preview: { bg: "#ffffff", border: "#111827", text: "#0f172a" },
  },
  {
    id: "linked-duo",
    labelAr: "السلسلة المترابطة",
    shortDescAr: "فقاعتان متصلتان بجسر انسيابي للحوار السريع",
    moodTags: ["متتابع", "سريع", "توضيح", "رد"],
    kindHint: "speech",
    defaultPalette: "auto",
    fontFamily: "comic",
    hasTail: true,
    preview: { bg: "#ffffff", border: "#1e293b", text: "#0f172a", accent: "#94a3b8" },
  },
  {
    id: "ominous-spike",
    labelAr: "هالة الأشواك المهددة",
    shortDescAr: "أشواك حبرية شعاعية للصدمة والرهبة",
    moodTags: ["صدمة", "رعب", "خطر", "انكشاف", "خوف"],
    kindHint: "thought",
    defaultPalette: "ink",
    fontFamily: "comic",
    hasTail: false,
    preview: { bg: "#ffffff", border: "#0b0f19", text: "#090d16", accent: "#1e293b" },
  },
  {
    id: "noir-vortex",
    labelAr: "الدوامة المظلمة",
    shortDescAr: "هالة نيلية/فحمية للتهديد والهمس القاتم",
    moodTags: ["تهديد", "ظلام", "شرير", "توتر", "قاتم"],
    kindHint: "speech",
    defaultPalette: "ink",
    fontFamily: "comic",
    hasTail: false,
    preview: { bg: "#0d121f", border: "#e2c285", text: "#f8f4ea", accent: "#475569" },
  },
  {
    id: "golden-sunburst",
    labelAr: "الإشراقة الذهبية",
    shortDescAr: "إطار ذهبي مزدوج وأشعة دافئة للحظات السمو",
    moodTags: ["إلهام", "فخر", "نبيل", "اكتشاف", "أمل"],
    kindHint: "speech",
    defaultPalette: "amber",
    fontFamily: "serif",
    hasTail: true,
    preview: { bg: "#fffcf2", border: "#b4832c", text: "#2e210a", accent: "#eab308" },
  },
  {
    id: "holo-hud",
    labelAr: "بطاقة النظام والزجاج",
    shortDescAr: "لوحة زجاجية للرسائل والإشعارات والأدلة الرقمية",
    moodTags: ["هاتف", "رسالة", "نظام", "إشعار", "شاشة", "توقيت"],
    kindHint: "speech",
    defaultPalette: "ice",
    fontFamily: "comic",
    hasTail: false,
    preview: { bg: "rgba(8,22,40,0.92)", border: "#38bdf8", text: "#e0f2fe", accent: "#7dd3fc" },
  },
  {
    id: "royal-caption",
    labelAr: "إطار المخطوطة والسرد",
    shortDescAr: "صندوق تحريري بإطار مزدوج للتأمل والغموض",
    moodTags: ["سرد", "تأمل", "راوي", "تاريخ", "بداية"],
    kindHint: "narration",
    defaultPalette: "parchment",
    fontFamily: "serif",
    hasTail: false,
    preview: { bg: "#fcf8ee", border: "#3f3224", text: "#1c1917", accent: "#a38d6d" },
  },
  {
    id: "soft-petal",
    labelAr: "غيمة البتلات والهمس",
    shortDescAr: "هالة ناعمة هادئة للذكريات والهمس الخافت",
    moodTags: ["همس", "ذكرى", "حلم", "حنين", "خافت"],
    kindHint: "thought",
    defaultPalette: "violet",
    fontFamily: "serif",
    hasTail: false,
    preview: { bg: "#faf7ff", border: "#9f87c2", text: "#33224a", accent: "#d8ccf0" },
  },
  {
    id: "impact-burst",
    labelAr: "انفجار الصيحة",
    shortDescAr: "نجمة حادة بخطوط سرعة للذروة والقتال",
    moodTags: ["صرخة", "صيحة", "قتال", "ضربة", "تحذير", "انتبه"],
    kindHint: "speech",
    defaultPalette: "crimson",
    fontFamily: "sfx",
    hasTail: false,
    preview: { bg: "#fff5f5", border: "#7f1d1d", text: "#450a0a", accent: "#dc2626" },
  },
  {
    id: "silent-void",
    labelAr: "الصمت الأسود العائم",
    shortDescAr: "نص عائم فوق تظليل جوي للوقفات المشحونة",
    moodTags: ["صمت", "نهاية", "تعليق", "موت", "سكون"],
    kindHint: "narration",
    defaultPalette: "ink",
    fontFamily: "serif",
    hasTail: false,
    preview: { bg: "#090d14", border: "#334155", text: "#f8f6f0", accent: "#64748b" },
  },
  {
    id: "case-dossier",
    labelAr: "بطاقة ملف التحقيق",
    shortDescAr: "توقيع الاستوديو: طابع داكن كهرماني للأدلة والتحقيق",
    moodTags: ["تحقيق", "دليل", "ساعة", "ملاحظة", "تقرير", "جريمة", "سر"],
    kindHint: "narration",
    defaultPalette: "amber",
    fontFamily: "comic",
    hasTail: false,
    isStudioSignature: true,
    preview: { bg: "#14161b", border: "#d4a653", text: "#f7ecd5", accent: "#b4832c" },
  },
  {
    id: "clockwork-whisper",
    labelAr: "همس التروس",
    shortDescAr: "توقيع الاستوديو: بيضاوي فضي متقطع بحافة نحاسية للتوتر الزمني",
    moodTags: ["زمن", "تروس", "عقارب", "دقيقة", "انتظار", "تكتكة"],
    kindHint: "thought",
    defaultPalette: "brass",
    fontFamily: "comic",
    hasTail: true,
    isStudioSignature: true,
    preview: { bg: "#f4f6f9", border: "#9a6b32", text: "#1e2430", accent: "#c59b5c" },
  },
];

export const BUBBLE_STYLE_MAP: Record<CanonicalBubbleStyleId, BubbleStyleDefinition> =
  BUBBLE_STYLE_LIBRARY.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<CanonicalBubbleStyleId, BubbleStyleDefinition>,
  );

/**
 * Backward-compatible mapper so legacy saved bubbles render cleanly in the new 12-style engine.
 */
export function resolveCanonicalBubbleStyle(
  bubble: Pick<DialogueBubble, "kind" | "bubbleStyle" | "palette">,
): CanonicalBubbleStyleId {
  const s = bubble.bubbleStyle;
  if (s && s in BUBBLE_STYLE_MAP) {
    return s as CanonicalBubbleStyleId;
  }
  if (s === "shout") return "impact-burst";
  if (s === "electronic") return "holo-hud";
  if (s === "dark") return bubble.kind === "narration" ? "silent-void" : "noir-vortex";
  if (s === "whisper") return "clockwork-whisper";
  if (bubble.kind === "narration") {
    return bubble.palette === "ink" ? "silent-void" : "royal-caption";
  }
  if (bubble.kind === "thought") return "ominous-spike";
  return "classic";
}

/**
 * Automatically selects the best bubble style + harmonious palette for a dialogue line and scene mood.
 */
export function suggestBubbleStyleForMood(params: {
  text: string;
  kind?: DialogueBubble["kind"];
  colorMood?: string;
  genre?: string;
}): BubbleStyleDefinition {
  const t = `${params.text || ""} ${params.colorMood || ""} ${params.genre || ""}`.toLowerCase();

  if (/(!{1,}|صرخ|انتبه|توقف|اهرب|مستحيل|لااا)/.test(t)) return BUBBLE_STYLE_MAP["impact-burst"];
  if (/رسالة|إشعار|شاشة|هاتف|اتصال|نظام|خطأ|تنبيه/.test(t)) return BUBBLE_STYLE_MAP["holo-hud"];
  if (/(\d{1,2}:\d{2}|تكتكة|عقرب|ساعة|تروس|الزمن|منتصف الليل)/.test(t)) {
    return params.kind === "narration"
      ? BUBBLE_STYLE_MAP["case-dossier"]
      : BUBBLE_STYLE_MAP["clockwork-whisper"];
  }
  if (/دليل|تحقيق|قضية|تذكرة|ملف|تقرير|بصمة|مشتبه/.test(t)) return BUBBLE_STYLE_MAP["case-dossier"];
  if (/(\.{3,}|…)/.test(t) && params.kind === "narration") return BUBBLE_STYLE_MAP["silent-void"];
  if (/همس|ذكرى|حلم|أمس|الماضي/.test(t)) return BUBBLE_STYLE_MAP["soft-petal"];
  if (/موت|خطر|ظل|تهديد|سأقتلك|انتقام/.test(t)) return BUBBLE_STYLE_MAP["noir-vortex"];
  if (/صدمة|ارتعاب|ماذا؟|كيف يعقل/.test(t)) return BUBBLE_STYLE_MAP["ominous-spike"];
  if (/نور|شمس|وعد|حقيقة|فجر|أمل/.test(t)) return BUBBLE_STYLE_MAP["golden-sunburst"];
  if (params.kind === "narration") return BUBBLE_STYLE_MAP["royal-caption"];
  if (params.kind === "thought") return BUBBLE_STYLE_MAP["ominous-spike"];
  return BUBBLE_STYLE_MAP["classic"];
}

export function getBubblePaletteColors(
  styleId: CanonicalBubbleStyleId,
  palette?: DialogueBubble["palette"],
): { fill: string; stroke: string; text: string; accent: string } {
  const def = BUBBLE_STYLE_MAP[styleId] || BUBBLE_STYLE_MAP.classic;
  const p = palette && palette !== "auto" ? palette : def.defaultPalette;

  if (styleId === "holo-hud") {
    if (p === "crimson") return { fill: "rgba(32,10,16,0.92)", stroke: "#fb7185", text: "#ffe4e6", accent: "#fda4af" };
    if (p === "amber") return { fill: "rgba(28,20,8,0.92)", stroke: "#f59e0b", text: "#fef3c7", accent: "#fcd34d" };
    return { fill: "rgba(7,19,36,0.94)", stroke: "#38bdf8", text: "#e0f2fe", accent: "#7dd3fc" };
  }
  if (styleId === "case-dossier") {
    if (p === "crimson") return { fill: "#191114", stroke: "#d96b75", text: "#fbe8ea", accent: "#9e3b46" };
    if (p === "ice") return { fill: "#11161e", stroke: "#7aa6d6", text: "#e7f1fb", accent: "#4a78a8" };
    return { fill: "#14161b", stroke: "#d4a653", text: "#f7ecd5", accent: "#b4832c" };
  }
  if (styleId === "noir-vortex" || styleId === "silent-void" || p === "ink") {
    return {
      fill: "#0b0f18",
      stroke: p === "crimson" ? "#fb7185" : p === "ice" ? "#7dd3fc" : "#e2c285",
      text: "#f8f4ea",
      accent: "#334155",
    };
  }
  if (p === "crimson") return { fill: "#fff5f5", stroke: "#7f1d1d", text: "#450a0a", accent: "#dc2626" };
  if (p === "ice") return { fill: "#f0f9ff", stroke: "#0c4a6e", text: "#082f49", accent: "#0284c7" };
  if (p === "amber") return { fill: "#fffcf2", stroke: "#9a6b25", text: "#2c1e08", accent: "#eab308" };
  if (p === "brass") return { fill: "#f5f6f8", stroke: "#8f6230", text: "#1e2430", accent: "#c59b5c" };
  if (p === "violet") return { fill: "#faf7ff", stroke: "#8d75b2", text: "#2d1f42", accent: "#d8ccf0" };
  if (p === "parchment") return { fill: "#fcf8ee", stroke: "#3b2f21", text: "#1c1917", accent: "#9b8667" };

  return {
    fill: def.preview.bg,
    stroke: def.preview.border,
    text: def.preview.text,
    accent: def.preview.accent || "#94a3b8",
  };
}
