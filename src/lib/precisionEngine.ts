import type {
  CharacterEntry,
  EnvironmentEntry,
  GraspArchetype,
  OutfitVersion,
  PropCard,
  StoryboardPanel,
  StudioProject,
} from "../types/studio";

export interface GraspSpec {
  id: GraspArchetype;
  labelAr: string;
  shortDescAr: string;
  cueEn: string;
  retryCueEn: string;
  contactShadowEn: string;
}

/**
 * Research-backed HOI (Hand-Object Interaction) 6-grip physical dictionary.
 * Replaces vague "holding X" wording that causes finger distortion and prop melting.
 */
export const GRASP_ARCHETYPES: Record<GraspArchetype, GraspSpec> = {
  pinch: {
    id: "pinch",
    labelAr: "قرص دقيق",
    shortDescAr: "ساعة جيب، تذكرة، مفتاح، عملة",
    cueEn: "precision pinch grip: index finger and thumb press prop rim cleanly at 3/4 angle, other three fingers softly curled inward",
    retryCueEn: "simple side-view pinch between thumb and index finger, small object clear and separate",
    contactShadowEn: "tight dark contact shadow at fingertips meeting metal/paper edge",
  },
  "palm-cradle": {
    id: "palm-cradle",
    labelAr: "احتضان الكف",
    shortDescAr: "هاتف مضيء، دفتر صغير",
    cueEn: "palm cradle grip: hand cups lower back edge of device/notebook, thumb along side bevel, screen tilted slightly toward camera unobstructed",
    retryCueEn: "steady open-palm hold beneath phone/book with screen completely uncovered",
    contactShadowEn: "soft shadow along lower palm touching device casing",
  },
  "power-grip": {
    id: "power-grip",
    labelAr: "قبضة كاملة",
    shortDescAr: "كشاف، حقيبة، مقبض باب",
    cueEn: "power grip: four fingers wrapped firmly around handle cylinder with thumb locked across front, solid wrist alignment",
    retryCueEn: "firm side-profile fist gripping handle straight on with clear thumb lock",
    contactShadowEn: "deep contact shadow inside wrapped fingers around grip",
  },
  "flat-brace": {
    id: "flat-brace",
    labelAr: "إسناد مستوي",
    shortDescAr: "حافة خرسانية، زجاج، طاولة",
    cueEn: "flat palm brace: open palm pressed flush against surface at natural wrist angle",
    retryCueEn: "relaxed flat palm touching glass/table edge from side angle",
    contactShadowEn: "crisp grounded shadow directly underneath flat palm",
  },
  "paper-edge": {
    id: "paper-edge",
    labelAr: "مسكة الحافة",
    shortDescAr: "ملف ورقي، رسالة، مخطط",
    cueEn: "paper edge hold: thumb and curled fingers lightly grip bottom corner of document without blocking text area",
    retryCueEn: "single hand holding lower corner of crisp paper sheet away from body",
    contactShadowEn: "subtle folded shadow beneath gripping thumb on paper corner",
  },
  rest: {
    id: "rest",
    labelAr: "وضع سكون",
    shortDescAr: "اليد غير النشطة مسترخية",
    cueEn: "unloaded resting stance: inactive hand relaxed at side, in coat pocket, or softly out of frame",
    retryCueEn: "hands relaxed in pockets or natural resting pose away from foreground",
    contactShadowEn: "grounded floor contact shadows beneath boots",
  },
};

export const GRASP_LIST: GraspSpec[] = Object.values(GRASP_ARCHETYPES);

/**
 * Human illustrator anti-AI visual craft directive (concise, high-signal).
 */
export const ANTI_AI_CRAFT_CUE =
  "tapered ink lineweight (bold character contour, hairline background detail), crisp 2-step cel-shaded block shadows, dual-tone rim light, dark foreground framing edge for depth separation";

export function inferGraspForText(raw: string): GraspArchetype {
  const t = (raw || "").toLowerCase();
  if (/ساعة\s*جيب|تذكرة|مفتاح|عملة|دبوس|خاتم|pocket\s*watch|ticket|key|coin|pin|ring|locket/.test(t)) {
    return "pinch";
  }
  if (/هاتف|جوال|موبايل|دفتر|مذكرة|phone|smartphone|screen|notebook|journal|device/.test(t)) {
    return "palm-cradle";
  }
  if (/كشاف|مصباح|فانوس|حقيبة|مقبض|سيف|خنجر|flashlight|lantern|torch|bag|handle|sword|weapon/.test(t)) {
    return "power-grip";
  }
  if (/ملف|رسالة|ورق|وثيقة|مخطط|خريطة|file|folder|letter|paper|document|blueprint|map/.test(t)) {
    return "paper-edge";
  }
  if (/زجاج|طاولة|حافة|جدار|درابزين|باب|glass|window|table|desk|ledge|wall|railing|brace|lean/.test(t)) {
    return "flat-brace";
  }
  return "rest";
}

export function simplifyGraspForRetry(current?: GraspArchetype): GraspArchetype {
  if (!current || current === "rest") return "rest";
  if (current === "pinch") return "paper-edge";
  return current;
}

/**
 * Trims canonical prop description strictly to 12-18 words for prompt density.
 */
export function normalizeCanonicalPropDesc(raw: string): string {
  const words = (raw || "")
    .replace(/\s+/g, " ")
    .replace(/[.,;:\n]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  return words.slice(0, 18).join(" ");
}

/**
 * Secondary props stay strictly text-only unless hero close-up or explicitly pinned by user.
 * Protects the lean 3-4 image reference budget for face/outfit/location/prev panel.
 */
export function shouldAttachPropImage(
  panel: Pick<StoryboardPanel, "isHeroPropShot" | "shotType">,
  prop?: PropCard | null,
): boolean {
  if (!prop || !prop.heroImageUrl) return false;
  if (prop.pinnedRef) return true;
  if (panel.isHeroPropShot) return true;
  const isMacroShot = /extreme[-_\s]?close|macro|ecu|قريبة جد|لقطة بطولية|مقربة للمقتنى/i.test(
    panel.shotType || "",
  );
  return Boolean(prop.useRefInCloseUp && isMacroShot);
}

/**
 * Removes negative trigger words & non-visual leakage from positive image prompts.
 * Prevents the "pink elephant" token-poisoning effect (e.g., mentioning "two watches" or "Korean text").
 */
export function stripNegativeTokensFromPositive(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/\[(?:ETHICS|MULTI-ANGLE|SINGLE-SCENE|CONTINUITY|QC_RETRY)[^\]]*\]/gi, " ")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\b(?:no|zero|without|never|avoid|dont|don't)\s+(?:any\s+)?(?:two\s+watches?|duplicate\w*|speech\s+bubbles?|dialogue\s*(?:boxes?|bubbles?|overlays?)|captions?|letters?|text|words?|hangul|korean|arabic|english|chinese|japanese|watermarks?|signatures?|borders?|frames?|floating\s+\w+|extra\s+\w+|human\s+\w+)/gi, " ")
    .replace(/\b(?:hangul|korean|webtoon|manhwa|speech\s*bubbles?|dialogue\s*boxes?|watermark|signature|caption|subtitles?)\b/gi, " ")
    .replace(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]+/g, " ")
    .replace(/\(?\s*[,;·•|]+\s*\)?/g, ", ")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, "")
    .trim();
}

function clipClean(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  const slice = clean.slice(0, maxChars);
  const cut = Math.max(slice.lastIndexOf(", "), slice.lastIndexOf(". "), slice.lastIndexOf(" "));
  return (cut > maxChars * 0.55 ? slice.slice(0, cut) : slice).replace(/[,;\s-]+$/, "").trim();
}

function buildCompactFraming(shotType: string, cameraAngle: string): string {
  const s = `${shotType} ${cameraAngle}`.toLowerCase();
  let shot = "medium 3/4 shot";
  if (/extreme[-_\s]?close|ecu|قريبة جد|مقربة/.test(s)) shot = "extreme close-up";
  else if (/medium[-_\s]?close|mcu|متوسطة قريبة/.test(s)) shot = "medium close-up";
  else if (/close[-_\s]?up|\bcu\b|قريبة/.test(s)) shot = "close-up";
  else if (/over[-_\s]?(?:the[-_\s]?)?shoulder|ots|فوق الكتف/.test(s)) shot = "over-the-shoulder shot";
  else if (/extreme[-_\s]?wide|ews|تأسيسية|واسعة جد/.test(s)) shot = "wide establishing shot";
  else if (/wide|\bws\b|واسعة|كاملة/.test(s)) shot = "wide full-body shot";

  const mods: string[] = [];
  if (/dutch|tilt|مائل/.test(s)) mods.push("dutch tilt");
  if (/low[-_\s]?angle|منخفض/.test(s)) mods.push("low angle");
  else if (/high[-_\s]?angle|علوية|top[-_\s]?down/.test(s)) mods.push("high angle");
  if (/side|profile|جانب|بروفايل/.test(s)) mods.push("side profile");
  else if (/behind|rear|خلف|ظهر/.test(s)) mods.push("from behind");
  return mods.length ? `${shot}, ${mods.join(", ")}` : shot;
}

function buildEnglishBlockingCue(
  panel: Pick<StoryboardPanel, "blockingAxis" | "screenSides">,
  chars: CharacterEntry[],
): string {
  const parts: string[] = [];
  if (panel.screenSides && chars.length > 0) {
    const sideCues = chars
      .slice(0, 3)
      .map((c) => {
        const side = panel.screenSides?.[c.id];
        return side ? `${c.canonicalName} on screen ${side}` : "";
      })
      .filter(Boolean);
    if (sideCues.length > 0) {
      parts.push(sideCues.join(", "));
    }
  }
  let raw = (panel.blockingAxis || "").trim();
  if (raw) {
    raw = raw
      .replace(/من\s+اليسار\s+(?:إلى|الى)\s+اليمين|يسار\s*(?:إلى|الى|->|-|—)\s*يمين/gi, "left to right")
      .replace(/من\s+اليمين\s+(?:إلى|الى)\s+اليسار|يمين\s*(?:إلى|الى|->|-|—)\s*يسار/gi, "right to left")
      .replace(/على\s+اليسار|جهة\s+اليسار|أقصى\s+اليسار/gi, "on left")
      .replace(/على\s+اليمين|جهة\s+اليمين|أقصى\s+اليمين/gi, "on right")
      .replace(/في\s+الوسط|في\s+المنتصف/gi, "at center")
      .replace(/في\s+المقدمة/gi, "in foreground")
      .replace(/في\s+الخلفية/gi, "in background")
      .replace(/مواجه(?:ة|اً)?\s+لبعضهما|وجهاً\s+لوجه|وجهًا\s+لوجه/gi, "facing each other")
      .replace(/ثابت/gi, "steady framing");
    const cleaned = clipClean(stripNegativeTokensFromPositive(raw), 90);
    if (cleaned && !parts.some((p) => p.toLowerCase().includes(cleaned.toLowerCase()))) {
      parts.push(cleaned);
    }
  }
  return clipClean(parts.join("; "), 95);
}

function extractColorLockPhrase(outfit?: OutfitVersion, char?: CharacterEntry): string {
  if (outfit?.primaryColorHex) {
    return `${outfit.primaryColorHex}`;
  }
  const src = `${outfit?.frontDesc || ""} ${outfit?.materialsAndColors || ""} ${char?.visualFixed.palette || ""}`.toLowerCase();
  const hits = src.match(
    /\b(obsidian|charcoal|black|navy|midnight|indigo|slate|olive|camel|brown|beige|cream|ivory|white|crimson|burgundy|amber|gold|bronze|silver|emerald|blue|green|red|grey|gray|khaki)\b/g,
  );
  return hits ? Array.from(new Set(hits)).slice(0, 3).join("/") : "";
}

export interface PrecisionPromptResult {
  positivePrompt: string; // Target 450-700 chars, pure visual, zero RAG, zero negative leaks
  negativePrompt: string; // Isolated negative list
  charCount: number;
  graspUsed: GraspArchetype;
  propTextUsed: string;
  propRefAttached: boolean;
}

/**
 * Compiles a focused 450-700 char Precision Mode image prompt:
 * Framing + Subject/Locked Outfit + Single Active Hand & Physical Grasp + Canonical Text Prop + Location/Dual Light + Anti-AI Ink Craft
 */
export function compilePrecisionPanelPrompt(params: {
  project: StudioProject;
  panel: StoryboardPanel;
  chars: CharacterEntry[];
  pickOutfit: (charId: string) => OutfitVersion | undefined;
  env?: EnvironmentEntry;
  retrySimplify?: boolean;
}): PrecisionPromptResult {
  const { project, panel, chars, pickOutfit, env, retrySimplify = false } = params;

  const matchedProp =
    (panel.activePropId && (project.propCards || []).find((p) => p.id === panel.activePropId)) ||
    (project.propCards || []).find((p) =>
      `${panel.action} ${panel.handAndPropAction || ""} ${panel.englishVisualPrompt || ""}`
        .toLowerCase()
        .includes(p.name.toLowerCase()),
    ) ||
    null;

  const baseGrasp =
    panel.graspType ||
    matchedProp?.defaultGrasp ||
    inferGraspForText(`${panel.handAndPropAction || ""} ${panel.action || ""}`);
  const graspUsed = retrySimplify ? simplifyGraspForRetry(baseGrasp) : baseGrasp;
  const graspSpec = GRASP_ARCHETYPES[graspUsed];

  const propTextUsed = matchedProp
    ? normalizeCanonicalPropDesc(matchedProp.canonicalDescEn || matchedProp.canonicalDescAr)
    : "";
  const propRefAttached = shouldAttachPropImage(panel, matchedProp);

  const framing = buildCompactFraming(panel.shotType || "", panel.cameraAngle || "");

  const subjectPhrase = chars
    .slice(0, 3)
    .map((c) => {
      const hasRef = Boolean(c.portraitUrl && c.portraitUrl.trim());
      const outfit = pickOutfit(c.id);
      if (hasRef) {
        const garmentCue = outfit?.garmentCategory
          ? `${outfit.garmentCategory.replace(/-/g, " ")} outfit`
          : "";
        return clipClean(
          [
            c.canonicalName,
            "(exact face, hair, glasses & outfit from attached reference image)",
            garmentCue,
          ]
            .filter(Boolean)
            .join(" "),
          120,
        );
      }
      const hair = stripNegativeTokensFromPositive(c.visualFixed.hair || "");
      const eyes = stripNegativeTokensFromPositive(c.visualFixed.faceAndEyes || "");
      const wear = stripNegativeTokensFromPositive(outfit?.frontDesc || "");
      const hex = extractColorLockPhrase(outfit, c);
      return clipClean(
        [
          c.canonicalName,
          clipClean(eyes, 40),
          hair ? `${clipClean(hair, 32)} hair` : "",
          wear ? `wearing ${clipClean(wear, 52)}` : "",
          hex ? `(${hex})` : "",
        ]
          .filter(Boolean)
          .join(", "),
        130,
      );
    })
    .join("; ");

  const actionClean = clipClean(
    stripNegativeTokensFromPositive(panel.englishVisualPrompt || panel.poseDirective || ""),
    130,
  );

  const blockingClean = buildEnglishBlockingCue(panel, chars);

  const handClause =
    graspUsed === "rest"
      ? graspSpec.cueEn
      : `${retrySimplify ? graspSpec.retryCueEn : graspSpec.cueEn}, ${graspSpec.contactShadowEn}`;

  const propClause = propTextUsed ? `prop: ONE single ${propTextUsed}` : "";

  const settingClean = env
    ? clipClean(
        stripNegativeTokensFromPositive(env.englishDesc || env.landmarks || env.name),
        85,
      )
    : "";
  const lightClean = clipClean(
    stripNegativeTokensFromPositive(`${panel.lighting || ""} ${panel.colorMood || ""}`),
    55,
  );

  const retryHint = panel.retryBoostHint
    ? clipClean(stripNegativeTokensFromPositive(panel.retryBoostHint), 75)
    : "";

  const parts = [
    `${framing}, single borderless anime illustration.`,
    blockingClean ? `Blocking: ${blockingClean}.` : "",
    retryHint ? `Fix: ${retryHint}.` : "",
    subjectPhrase ? `${subjectPhrase}.` : "Empty architectural scene.",
    actionClean ? `${actionClean}.` : "",
    chars.length > 0 ? `Hands: ${handClause}.` : "",
    propClause ? `${propClause}.` : "",
    settingClean ? `Setting: ${settingClean}.` : "",
    lightClean ? `Lighting: ${lightClean}.` : "",
    `${ANTI_AI_CRAFT_CUE}.`,
  ].filter(Boolean);

  const positivePrompt = clipClean(parts.join(" "), 700);

  const negativePrompt = [
    "text, letters, watermark, signature, speech bubbles, dialogue box, hangul, gibberish signage",
    "extra fingers, fused fingers, mutated hands, floating objects, melted prop, duplicate accessories, two watches",
    "wrong hair color, wrong eye color, recolored outfit, duplicate character, split panel, turnaround sheet",
    "airbrushed plastic skin, 3d cgi render, stiff symmetrical mannequin pose, blurry lineart",
    project.styleProfile.negativeGlobal || "",
  ]
    .filter(Boolean)
    .join(", ");

  return {
    positivePrompt,
    negativePrompt,
    charCount: positivePrompt.length,
    graspUsed,
    propTextUsed,
    propRefAttached,
  };
}

export const STARTER_PROP_CARDS: PropCard[] = [
  {
    id: "prop-pocket-watch",
    name: "ساعة الجيب",
    canonicalDescAr: "ساعة جيب نحاسية دائرية قديمة، غطاء محزز، مينا عاجي متشقق، سلسلة رفيعة",
    canonicalDescEn: "small antique brass round pocket watch, fluted lid, cracked ivory dial, thin chain",
    defaultGrasp: "pinch",
    useRefInCloseUp: true,
  },
  {
    id: "prop-smartphone",
    name: "الهاتف المضيء",
    canonicalDescAr: "هاتف ذكي أسود نحيف مطفأ، حواف معدنية، شاشة زجاجية تعكس ضوءًا باردًا",
    canonicalDescEn: "sleek matte black smartphone, thin aluminum bezel, glowing cool-blue glass screen",
    defaultGrasp: "palm-cradle",
    useRefInCloseUp: false,
  },
  {
    id: "prop-ticket",
    name: "التذكرة المخرومة",
    canonicalDescAr: "تذكرة قطار ورقية صفراء باهتة مخرومة الحافة بطابع كحلي قديم",
    canonicalDescEn: "faded yellow paper train ticket, punched notch edge, worn indigo stamp mark",
    defaultGrasp: "pinch",
    useRefInCloseUp: true,
  },
  {
    id: "prop-flashlight",
    name: "الكشاف اليدوي",
    canonicalDescAr: "كشاف معدني رمادي ثقيل بقبضة محززة وعدسة زجاجية دافئة",
    canonicalDescEn: "heavy matte slate metal flashlight, ribbed grip cylinder, warm glass lens beam",
    defaultGrasp: "power-grip",
    useRefInCloseUp: false,
  },
  {
    id: "prop-case-file",
    name: "ملف التحقيق",
    canonicalDescAr: "ملف كرتوني رمادي برباط خيطي يحتوي أوراق تحقيق مطوية",
    canonicalDescEn: "weathered grey kraft dossier folder with string clasp and stacked cream notes",
    defaultGrasp: "paper-edge",
    useRefInCloseUp: false,
  },
];
