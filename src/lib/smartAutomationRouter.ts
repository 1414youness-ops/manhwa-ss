import { parseClockTimeMinutes, validateChapterPlanAgainstArc } from "./arcChapterCausality";
import type {
  ChapterEntry,
  NarrativeGateIssue,
  NarrativeGateReport,
  PanelGateStatus,
  PanelRenderLane,
  SceneAnchor,
  StoryboardPanel,
  StudioProject,
} from "../types/studio";

export interface PanelLaneDecision {
  lane: PanelRenderLane;
  reasonAr: string;
}

export interface Gate3Decision {
  gateStatus: PanelGateStatus;
  verdict: "pass" | "warn" | "fail";
  shouldRetryOnce: boolean;
  reasonAr: string;
}

const HERO_CUES_RE =
  /splash|climax|reveal|dramatic|explosion|leap|attack|fight|chase|storm|low[-\s]?angle|high[-\s]?angle|dutch|bird|worm|ذروة|انفجار|هجوم|قتال|مطاردة|سقوط|كشف|صدمة|عاصفة|لقطة بطولية|منظور حاد/i;

const INSERT_OR_DIALOGUE_RE =
  /clock|watch|phone|screen|ticket|letter|note|document|react|dialogue|listen|answer|reply|nod|whisper|blink|stare|pause|ساعة|هاتف|شاشة|تذكرة|رسالة|ورقة|رد فعل|حوار|يصمت|يستمع|يهمس|ينظر|يتأمل|يرد|يسأل/i;

/**
 * Gate 1: Deterministic pre-generation narrative & continuity check.
 * Costs ZERO image credits and blocks broken chapters before rendering.
 */
export function runNarrativeGateCheck(
  project: StudioProject,
  chapter: ChapterEntry,
): NarrativeGateReport {
  const issues: NarrativeGateIssue[] = [];

  // 1) Reuse existing causality auditor for clock regressions & missing beat props
  const causality = validateChapterPlanAgainstArc(project, chapter);
  for (const ci of causality.issues) {
    issues.push({
      id: `ng-c-${ci.id}`,
      severity: ci.severity,
      category:
        ci.category.includes("زمن") || ci.category.includes("ساعة")
          ? "clock"
          : ci.category.includes("مقتنى") || ci.category.includes("غرض")
            ? "prop"
            : "scene",
      sceneIndex: ci.sceneIndex,
      messageAr: ci.message,
    });
  }

  // 2) Check clock progression across consecutive scenes inside the chapter
  let prevMins: number | null = null;
  let prevSceneLabel = "";
  const scenes = chapter.plan.scenes || [];
  for (let sIdx = 0; sIdx < scenes.length; sIdx++) {
    const sc = scenes[sIdx];
    const sceneNum = sIdx + 1;
    const mins = parseClockTimeMinutes(sc.clockTime);
    if (mins !== null && prevMins !== null && mins < prevMins && prevMins - mins < 600) {
      issues.push({
        id: `ng-clock-${sceneNum}`,
        severity: "error",
        category: "clock",
        sceneIndex: sceneNum,
        messageAr: `رجوع زمني في المشهد ${sceneNum}: الساعة «${sc.clockTime}» أقدم من «${prevSceneLabel}» دون إشارة فلاشباك.`,
      });
    }
    if (mins !== null) {
      prevMins = mins;
      prevSceneLabel = sc.clockTime || "";
    }
  }

  // 3) Check consecutive identical camera framing & 180° screen-side flips within same scene
  const sortedPanels = [...chapter.panels].sort((a, b) => a.orderIndex - b.orderIndex);
  let sameAngleStreak = 1;
  const charSideByScene = new Map<string, "left" | "center" | "right">();

  for (let i = 0; i < sortedPanels.length; i++) {
    const pan = sortedPanels[i];
    const prev = sortedPanels[i - 1];
    if (
      prev &&
      prev.sceneIndex === pan.sceneIndex &&
      prev.shotType.trim() === pan.shotType.trim() &&
      prev.cameraAngle.trim() === pan.cameraAngle.trim()
    ) {
      sameAngleStreak++;
      if (sameAngleStreak >= 3) {
        issues.push({
          id: `ng-cam-${pan.id}`,
          severity: "warning",
          category: "camera",
          sceneIndex: pan.sceneIndex,
          messageAr: `تكرار زاوية الكاميرا (${pan.shotType}) في ${sameAngleStreak} لوحات متتالية داخل المشهد ${pan.sceneIndex}.`,
        });
      }
    } else {
      sameAngleStreak = 1;
    }

    if (pan.screenSides) {
      for (const [charId, side] of Object.entries(pan.screenSides)) {
        const key = `${pan.sceneIndex}:${charId}`;
        const prevSide = charSideByScene.get(key);
        if (prevSide && prevSide !== "center" && side !== "center" && prevSide !== side) {
          issues.push({
            id: `ng-side-${pan.id}-${charId}`,
            severity: "warning",
            category: "screen-side",
            sceneIndex: pan.sceneIndex,
            messageAr: `انقلاب موضع شخصية بين اليمين واليسار داخل المشهد ${pan.sceneIndex} (قد يكسر قاعدة 180°).`,
          });
        }
        charSideByScene.set(key, side);
      }
    }
  }

  const hasError = issues.some((x) => x.severity === "error");
  const status: NarrativeGateReport["status"] = hasError ? "blocked" : "pass";
  const summaryAr = hasError
    ? `توقفت البوابة مؤقتًا لوجود ${issues.filter((x) => x.severity === "error").length} تعارض منطقي أو زمني قبل بدء التوليد.`
    : issues.length > 0
      ? `اجتاز الفصل بوابة السرد مع ${issues.length} تنبيه إخراجي بسيط.`
      : "اجتاز الفصل بوابة السرد والتسلسل الزمني بنجاح — جاهز للتوليد.";

  return {
    status,
    issues,
    checkedAt: new Date().toISOString(),
    summaryAr,
  };
}

/**
 * Builds deterministic SceneAnchor locks per scene so every panel inside
 * the same scene inherits background, clock time, lighting, and left/right sides.
 */
export function buildSceneAnchorsForChapter(
  project: StudioProject,
  chapter: ChapterEntry,
): SceneAnchor[] {
  const existingByScene = new Map<number, SceneAnchor>();
  for (const a of chapter.sceneAnchors || []) {
    existingByScene.set(a.sceneIndex, a);
  }

  const grouped = new Map<number, StoryboardPanel[]>();
  for (const p of chapter.panels) {
    const arr = grouped.get(p.sceneIndex) || [];
    arr.push(p);
    grouped.set(p.sceneIndex, arr);
  }

  const anchors: SceneAnchor[] = [];
  for (const [sceneIndex, panels] of Array.from(grouped.entries()).sort((a, b) => a[0] - b[0])) {
    const ordered = [...panels].sort((a, b) => a.orderIndex - b.orderIndex);
    const first = ordered[0];
    const planScene = (chapter.plan.scenes || [])[sceneIndex - 1];
    const env = project.environments.find((e) => e.id === first?.environmentId);
    const prevAnchor = existingByScene.get(sceneIndex);

    const sides: Record<string, "left" | "center" | "right"> = {
      ...(prevAnchor?.characterSides || {}),
    };
    const seenChars = Array.from(new Set(ordered.flatMap((p) => p.characterIds)));
    if (seenChars.length === 1 && !sides[seenChars[0]]) {
      sides[seenChars[0]] = "center";
    } else if (seenChars.length >= 2) {
      if (!sides[seenChars[0]]) sides[seenChars[0]] = "right";
      if (!sides[seenChars[1]]) sides[seenChars[1]] = "left";
      for (let k = 2; k < seenChars.length; k++) {
        if (!sides[seenChars[k]]) sides[seenChars[k]] = "center";
      }
    }

    anchors.push({
      sceneIndex,
      environmentId: first?.environmentId || prevAnchor?.environmentId || "",
      backgroundUrl: env?.referenceUrl || prevAnchor?.backgroundUrl || null,
      clockTime: planScene?.clockTime || prevAnchor?.clockTime,
      lighting: first?.lighting || prevAnchor?.lighting,
      baseCameraDirection: first?.cameraAngle || prevAnchor?.baseCameraDirection || "eye-level",
      characterSides: sides,
      lockedAt: prevAnchor?.lockedAt || new Date().toISOString(),
    });
  }
  return anchors;
}

/**
 * Gate 2: Zero-cost deterministic 3-lane classifier.
 * - reuse: repeated dialogue, reaction, or clock/phone/ticket insert (uses locked BG + Pose cutout + vector overlay)
 * - hero: splash / climax / dramatic low-high angle / multi-character action
 * - guided: standard narrative panel using SceneAnchor + face/outfit/prop refs (1 image call)
 */
export function classifyPanelLane(
  panel: StoryboardPanel,
  chapter: ChapterEntry,
  indexInChapter: number,
): PanelLaneDecision {
  const textBlob = `${panel.shotType} ${panel.cameraAngle} ${panel.action} ${panel.englishVisualPrompt} ${panel.poseDirective || ""}`;
  const isHeroFormat = panel.panelFormat === "splash" || panel.panelFormat === "tall";
  const isClimaxSpot =
    indexInChapter === chapter.panels.length - 1 && chapter.panels.length >= 8;

  if (
    isHeroFormat ||
    isClimaxSpot ||
    panel.isHeroPropShot ||
    panel.characterIds.length >= 3 ||
    HERO_CUES_RE.test(textBlob)
  ) {
    return {
      lane: "hero",
      reasonAr: "لقطة بطولية أو زاوية درامية تحتاج توليدًا كاملًا بدقة عالية",
    };
  }

  // First panel of a scene establishes the room — keep it guided (unless it's a pure insert)
  const earlierInScene = chapter.panels.filter(
    (p) => p.sceneIndex === panel.sceneIndex && p.orderIndex < panel.orderIndex,
  );
  const isDialogueShot =
    panel.bubbles.length > 0 &&
    panel.characterIds.length <= 1 &&
    earlierInScene.length >= 1;
  const isCloseInsert =
    /insert|close[-\s]?up|extreme close/i.test(panel.shotType) &&
    INSERT_OR_DIALOGUE_RE.test(textBlob);

  if (earlierInScene.length >= 1 && (isDialogueShot || isCloseInsert || INSERT_OR_DIALOGUE_RE.test(textBlob))) {
    return {
      lane: "reuse",
      reasonAr: isCloseInsert
        ? "إدخال تفصيلي أو ساعة/هاتف — يُركَّب بالخلفية الثابتة والفيكتور"
        : "لوحة حوار متكررة — تعيد استخدام خلفية المشهد والوضعية لتوفير التوليد",
    };
  }

  return {
    lane: "guided",
    reasonAr: "لوحة قصصية قياسية — توليد واحد موجّه بمرجع المشهد والشخصية",
  };
}

/**
 * Gate 3: Strict economic QC routing policy.
 * - >= 80 (and no high-severity issue): auto-accept
 * - 60..79: park in Review Queue (0 auto-retries)
 * - < 60: strictly ONE simplified retry, then accept or park in Review Queue
 */
export function evaluateGate3Decision(
  score: number,
  hasHighIssue: boolean,
  currentRetryCount: number,
): Gate3Decision {
  const safeScore = Math.max(0, Math.min(100, Math.round(score)));
  const verdict: "pass" | "warn" | "fail" =
    safeScore >= 80 && !hasHighIssue ? "pass" : safeScore >= 60 ? "warn" : "fail";

  if (verdict === "pass") {
    return {
      gateStatus: "accepted",
      verdict,
      shouldRetryOnce: false,
      reasonAr: "اجتازت اللوحة الفحص الخماسي تلقائيًا.",
    };
  }
  if (verdict === "warn") {
    return {
      gateStatus: "review",
      verdict,
      shouldRetryOnce: false,
      reasonAr: "نتيجة متوسطة (60–79) — أُرسلت للمراجعة دون إعادة توليد لحماية الرصيد.",
    };
  }
  if (currentRetryCount < 1) {
    return {
      gateStatus: "retried",
      verdict,
      shouldRetryOnce: true,
      reasonAr: "نتيجة أقل من 60 — إعادة توليد مبسّطة واحدة فقط.",
    };
  }
  return {
    gateStatus: "review",
    verdict,
    shouldRetryOnce: false,
    reasonAr: "استُنفدت المحاولة التلقائية الوحيدة — أُرسلت للمراجعة اليدوية.",
  };
}
