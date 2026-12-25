import assert from "node:assert/strict";
import sharp from "sharp";
import { compositeMultiCharacterPanel } from "../../server/poseAndMaskService";
import {
  allocateReferenceSlots,
  compileProviderPrompt,
  compileRegionalBreakPrompt,
  resolveProviderCapabilities,
  shouldDropStandingBodyRef,
} from "./providerCapabilities";
import {
  classifyPanelLane,
  evaluateGate3Decision,
  runNarrativeGateCheck,
} from "./smartAutomationRouter";
import { compileCoverPrompt, inferAutoVfxForPanel } from "./chapterAutoBinder";
import { compilePrecisionPanelPrompt } from "./precisionEngine";
import { sanitizeAndLockStoryText } from "./storyConsistencyGuard";
import { extractInlineSpeechFromActionLine } from "./comicScriptEngine";
import type { ChapterEntry, StoryboardPanel, StudioProject } from "../types/studio";

function makePanel(overrides: Partial<StoryboardPanel> = {}): StoryboardPanel {
  return {
    id: overrides.id || "p1",
    sceneIndex: overrides.sceneIndex ?? 1,
    orderIndex: overrides.orderIndex ?? 1,
    shotType: overrides.shotType || "medium shot",
    cameraAngle: overrides.cameraAngle || "eye-level",
    blockingAxis: "",
    action: overrides.action || "شخصية تقف وتنظر نحو الباب",
    priorState: "",
    resultingState: "",
    lighting: "cold fluorescent",
    colorMood: "slate blue",
    environmentId: "env1",
    characterIds: overrides.characterIds || ["c1"],
    outfitNotes: "",
    exclusions: "",
    englishVisualPrompt: overrides.englishVisualPrompt || "detective standing near wooden desk",
    imageUrl: null,
    seed: 42,
    modelUsed: "",
    workflowVersion: "v1",
    approvalStatus: "pending",
    bubbles: overrides.bubbles || [],
    ...overrides,
  };
}

// 1) Provider capability contract across ALL 5 adapters
for (const [adapter, model] of [
  ["gemini-image", "gemini-3.1-flash-lite-image"],
  ["cloudflare-ai", "@cf/black-forest-labs/flux-2-klein-4b"],
  ["cloudflare-ai", "@cf/black-forest-labs/flux-1-schnell"],
  ["cloudflare-ai", "@cf/stabilityai/stable-diffusion-xl-base-1.0"],
  ["pollinations-free", "flux"],
  ["openai-compatible", "gpt-image-1"],
  ["comfyui", "animagine-xl"],
] as const) {
  const payload = compileProviderPrompt({
    adapter,
    modelOverride: model,
    rawPrompt: "3/4 medium shot in archive room. Avoid: text, blurry hands, extra fingers. Negative: watermark.",
    negativePrompt: "extra fingers, blurry face, watermark, speech bubbles",
    refs: [
      { kind: "character", name: "كريم", viewLabel: "HIGH-RES FACE CROP" },
      { kind: "environment", name: "الأرشيف" },
      { kind: "prop", name: "التذكرة", isHeroProp: true },
    ],
  });

  const caps = resolveProviderCapabilities(adapter, model);
  assert.ok(
    payload.charCount <= caps.maxPromptChars,
    `${adapter}/${model} exceeded maxPromptChars (${payload.charCount} > ${caps.maxPromptChars})`,
  );
  assert.ok(
    !/\bavoid:/i.test(payload.prompt) && !/\bnegative:/i.test(payload.prompt),
    `${adapter}/${model} leaked negative prefix into positive prompt: ${payload.prompt}`,
  );
  if (caps.supportsNegativeParam) {
    assert.ok(payload.negative.length > 0, `${adapter}/${model} should populate separate negative channel`);
  } else {
    assert.equal(payload.negative, "", `${adapter}/${model} must not emit negative channel when unsupported`);
  }
  if (caps.maxImageRefs >= 3 && caps.supportsPropBinding) {
    assert.ok(
      payload.refBindings.some((b) => b.includes("HERO PROP")),
      `${adapter}/${model} missing HERO PROP binding`,
    );
  }
}

// 2) Gate 2 deterministic 3-lane classifier
const chForClassify: ChapterEntry = {
  id: "ch1",
  number: 1,
  title: "الفصل الأول",
  arcName: "القوس الأول",
  status: "drafting",
  plan: {
    version: 1,
    objective: "تحقيق",
    arcFunction: "",
    closingHook: "",
    allowedReveals: [],
    continuityRequirements: [],
    scenes: [
      { id: "sc1", title: "المكتب", locationName: "المكتب", timeOfDay: "ليل", clockTime: "23:40", conflict: "", outcomeShift: "", charactersInScene: ["كريم"], panelBudget: 3 },
    ],
    approvalStatus: "approved",
    updatedAt: "",
  },
  revisions: [],
  activeRevisionId: null,
  panels: [
    makePanel({ id: "p1", sceneIndex: 1, orderIndex: 1, shotType: "wide establishing" }),
    makePanel({
      id: "p2",
      sceneIndex: 1,
      orderIndex: 2,
      shotType: "medium close-up",
      action: "يرد بصوت هادئ خلال الحوار",
      bubbles: [
        {
          id: "b1",
          kind: "speech",
          speaker: "كريم",
          text: "هل رأيت الساعة؟",
          xPercent: 50,
          yPercent: 20,
          widthPercent: 36,
          tail: "center",
          fontSize: "md",
        },
      ],
    }),
    makePanel({ id: "p3", sceneIndex: 1, orderIndex: 3, shotType: "splash", panelFormat: "splash", action: "انفجار درامي في الظلام" }),
  ],
  latestSnapshot: null,
  continuityIssues: [],
  editedAfterCanon: false,
};

assert.equal(classifyPanelLane(chForClassify.panels[0], chForClassify, 0).lane, "guided");
assert.equal(classifyPanelLane(chForClassify.panels[1], chForClassify, 1).lane, "reuse");
assert.equal(classifyPanelLane(chForClassify.panels[2], chForClassify, 2).lane, "hero");

// 3) Gate 1 catches backward clock regression inside chapter
const chBadClock: ChapterEntry = {
  ...chForClassify,
  plan: {
    ...chForClassify.plan,
    scenes: [
      { id: "sc1", title: "أ", locationName: "المكتب", timeOfDay: "ليل", clockTime: "23:50", conflict: "", outcomeShift: "", charactersInScene: [], panelBudget: 2 },
      { id: "sc2", title: "ب", locationName: "الممر", timeOfDay: "ليل", clockTime: "23:20", conflict: "", outcomeShift: "", charactersInScene: [], panelBudget: 2 },
    ],
  },
};
const fakeProj = {
  id: "proj1",
  title: "اختبار",
  discovery: {
    primaryGenre: "غموض",
    tone: "جدي",
    centralQuestion: "",
    protagonistGoalAndFlaw: "",
    worldTwist: "",
    avoids: "",
  },
  synopsis: { logline: "" },
  chapters: [chBadClock],
  characters: [],
  environments: [],
  outfits: [],
  outline: [],
  arcs: [],
  rules: [],
  facts: [],
  terminology: [],
  modelRuns: [],
  styleProfile: { name: "", lineworkAndTone: "", paletteNotes: "", positiveStylePrompt: "", negativeStylePrompt: "" },
  updatedAt: "",
} as unknown as StudioProject;

const gateReport = runNarrativeGateCheck(fakeProj, chBadClock);
assert.equal(gateReport.status, "blocked");
assert.ok(gateReport.issues.some((i) => i.category === "clock"));

// 4) Gate 3 economic QC policy (80+ / 60-79 / <60 max 1 retry)
assert.equal(evaluateGate3Decision(88, false, 0).gateStatus, "accepted");
assert.equal(evaluateGate3Decision(88, false, 0).shouldRetryOnce, false);
assert.equal(evaluateGate3Decision(72, false, 0).gateStatus, "review");
assert.equal(evaluateGate3Decision(72, false, 0).shouldRetryOnce, false);
assert.equal(evaluateGate3Decision(48, true, 0).gateStatus, "retried");
assert.equal(evaluateGate3Decision(48, true, 0).shouldRetryOnce, true);
assert.equal(evaluateGate3Decision(48, true, 1).gateStatus, "review");
assert.equal(evaluateGate3Decision(48, true, 1).shouldRetryOnce, false);

// 5) Zero-cost auto VFX detection keeps subtle atmospheric VFX and disables automatic speed/impact lines
assert.equal(inferAutoVfxForPanel("مطر غزير في الشارع المظلم")?.effect, "rain");
assert.equal(inferAutoVfxForPanel("دخان وضباب يتصاعد من الممر")?.effect, "smoke");
assert.equal(inferAutoVfxForPanel("غبار قديم داخل الأرشيف")?.effect, "dust");
assert.equal(inferAutoVfxForPanel("شرار انفجار قرب السكة")?.effect, "sparks");
assert.equal(inferAutoVfxForPanel("توهج شاشة الهاتف في الليل")?.effect, "glow");
assert.equal(inferAutoVfxForPanel("ركض وهجوم سريع نحو الباب"), null);
assert.equal(inferAutoVfxForPanel("ضربة وصدمة قوية"), null);

// 6) Multi-character 4-slot allocation gives ONE full-figure ref per character + environment
const twoCharSlots = allocateReferenceSlots({
  charPairs: [
    { faceRef: "c1-face", angleRef: "c1-full" },
    { faceRef: "c2-face", angleRef: "c2-full" },
  ],
  envRef: "env-station",
  propRef: "prop-ticket",
  styleRef: "prev-style",
  maxTotalRefs: 4,
});
assert.deepEqual(twoCharSlots, ["c1-full", "c2-full", "env-station", "prop-ticket"]);

const threeCharSlots = allocateReferenceSlots({
  charPairs: [
    { faceRef: "c1-face", angleRef: "c1-full" },
    { faceRef: "c2-face", angleRef: "c2-full" },
    { faceRef: "c3-face", angleRef: "c3-full" },
  ],
  envRef: "env-station",
  propRef: null,
  styleRef: null,
  maxTotalRefs: 4,
});
assert.deepEqual(threeCharSlots, ["c1-full", "c2-full", "c3-full", "env-station"]);

const oneCharSlots = allocateReferenceSlots({
  charPairs: [{ faceRef: "c1-face", angleRef: "c1-full" }],
  envRef: "env-station",
  propRef: "prop-ticket",
  styleRef: null,
  maxTotalRefs: 4,
});
assert.deepEqual(oneCharSlots, ["c1-face", "c1-full", "env-station", "prop-ticket"]);

// 7) Reference-First precision prompt hides contradictory visualFixed text when portraitUrl is attached
const refProj = {
  ...fakeProj,
  styleProfile: { name: "Test", lineworkAndTone: "crisp ink", colorPaletteDesc: "cool blue", negativeGlobal: "" },
  characters: [
    {
      id: "c1",
      canonicalName: "خالد",
      aliases: [],
      role: "محقق",
      portraitUrl: "/api/media/khaled.jpg",
      visualFixed: {
        ageLook: "late teens",
        build: "thin",
        faceAndEyes: "bright glowing green eyes",
        hair: "bright orange hair",
        marks: "scar",
        palette: "purple",
      },
    },
  ],
  environments: [{ id: "env1", name: "البوابة الرابعة", englishDesc: "abandoned train gate", landmarks: "glass door", lightingDefault: "cold blue", weatherAndTime: "night" }],
  outfits: [
    {
      id: "o1",
      characterId: "c1",
      label: "زي المحقق الرسمي",
      validFromChapter: 1,
      validToChapter: null,
      garmentCategory: "trench-coat",
      frontDesc: "midnight-blue overcoat",
      primaryColorHex: "#1F3557",
    },
  ],
  propCards: [],
} as unknown as StudioProject;
const prec = compilePrecisionPanelPrompt({
  project: refProj,
  panel: makePanel({ id: "px", characterIds: ["c1"], environmentId: "env1" }),
  chars: refProj.characters,
  env: refProj.environments[0],
  pickOutfit: (charId) => refProj.outfits.find((o) => o.characterId === charId),
});
assert.ok(!prec.positivePrompt.includes("bright glowing green eyes"), "Should not inject conflicting eye text when portraitUrl exists");
assert.ok(!prec.positivePrompt.includes("bright orange hair"), "Should not inject conflicting hair text when portraitUrl exists");
assert.ok(prec.positivePrompt.includes("attached reference image"), "Should anchor to attached reference image");

// 8) Cover prompt contains zero text/typography/title trigger words on positive-only models
const coverSpec = compileCoverPrompt(refProj, chForClassify);
const compiledCover = compileProviderPrompt({
  adapter: "cloudflare-ai",
  modelOverride: "@cf/black-forest-labs/flux-2-klein-4b",
  rawPrompt: coverSpec.prompt,
  negativePrompt: coverSpec.negativePrompt,
  isReferenceSheet: false,
  slotPrefix: "Image",
});
assert.ok(!/\b(?:typography|no text|cover title|title text|poster)\b/i.test(compiledCover.prompt), `Cover leaked text trigger: ${compiledCover.prompt}`);
assert.ok(!compiledCover.prompt.includes("bright glowing green eyes"), "Cover should respect Reference-First when portraitUrl exists");

// 9) Klein 4-slot edit guard: never chain previous panel & trigger standing-arm crop on holding/action shots
const kleinCaps = resolveProviderCapabilities("cloudflare-ai", "@cf/black-forest-labs/flux-2-klein-4b");
assert.equal(kleinCaps.allowPrevPanelChaining, false);
assert.equal(kleinCaps.riskOfDualSelfRefBlend, true);
const kleinAllocated = allocateReferenceSlots({
  charPairs: [{ faceRef: "c1-face", angleRef: "c1-torso" }],
  envRef: "env-station",
  propRef: null,
  styleRef: "prev-panel",
  maxTotalRefs: 4,
  allowStyleRef: kleinCaps.allowPrevPanelChaining,
});
assert.deepEqual(kleinAllocated, ["c1-face", "c1-torso", "env-station"]);
assert.equal(
  shouldDropStandingBodyRef({ capabilities: kleinCaps, action: "طارق يمسك هاتف مضيء بيده اليمنى" }),
  true,
);

// 10) Precision prompt preserves spatial blockingAxis & screenSides and enforces singular prop wording
const blockingPrec = compilePrecisionPanelPrompt({
  project: {
    ...refProj,
    propCards: [
      {
        id: "prop-phone",
        name: "الهاتف",
        canonicalDescAr: "هاتف ذكي أسود",
        canonicalDescEn: "sleek matte black smartphone",
        defaultGrasp: "palm-cradle",
      },
    ],
  } as StudioProject,
  panel: makePanel({
    id: "p-block",
    characterIds: ["c1"],
    environmentId: "env1",
    blockingAxis: "على اليسار",
    screenSides: { c1: "left" },
    activePropId: "prop-phone",
  }),
  chars: refProj.characters,
  env: refProj.environments[0],
  pickOutfit: (charId) => refProj.outfits.find((o) => o.characterId === charId),
});
assert.ok(blockingPrec.positivePrompt.includes("Blocking: خالد on screen left"), `Expected Blocking in: ${blockingPrec.positivePrompt}`);
assert.ok(blockingPrec.positivePrompt.includes("prop: ONE single sleek matte black smartphone"));

// 11) Story consistency guard & inline speech extraction hygiene
const guarded = sanitizeAndLockStoryText(
  "طارق بمعطفه الرمادي يقف دون أي تفسير خارق وعينه اليسرى توازن",
  refProj.characters,
  refProj.outfits,
);
assert.ok(!guarded.text.includes("تفسير خارق"));
assert.ok(guarded.text.includes("يده اليسرى توازن"));

const splitSpeech = extractInlineSpeechFromActionLine('يهتف طارق: «توقف الآن!» وهو يندفع للأمام');
assert.equal(splitSpeech.extractedBubbles.length, 1);
assert.equal(splitSpeech.extractedBubbles[0].text, "توقف الآن!");
assert.ok(!splitSpeech.visualLine.includes("توقف الآن"));

// 12) Klein 4B uses 0-based `image 0`..`image 3`, 512px limit, and declarative relational lead-in
assert.equal(kleinCaps.zeroBasedRefIndex, true);
assert.equal(kleinCaps.maxRefDimensionPx, 512);
const kleinMultiPrompt = compileProviderPrompt({
  adapter: "cloudflare-ai",
  modelOverride: "@cf/black-forest-labs/flux-2-klein-4b",
  rawPrompt: "Two characters talking in hallway",
  refs: [
    { kind: "character", name: "طارق", viewLabel: "FULL FIGURE", screenSide: "right" },
    { kind: "character", name: "ليلى", viewLabel: "FULL FIGURE", screenSide: "left" },
    { kind: "environment", name: "الممر" },
  ],
  slotPrefix: "image",
});
assert.ok(kleinMultiPrompt.prompt.includes("image 0 on right"), `Expected zero-based image 0 in: ${kleinMultiPrompt.prompt}`);
assert.ok(kleinMultiPrompt.prompt.includes("image 1 on left"), `Expected zero-based image 1 in: ${kleinMultiPrompt.prompt}`);
assert.ok(kleinMultiPrompt.prompt.includes("inside location from image 2"), `Expected env image 2 in: ${kleinMultiPrompt.prompt}`);

// 13) AUTOMATIC1111 WebUI capabilities + Regional Prompter BREAK prompt compilation
const a1111Caps = resolveProviderCapabilities("a1111-webui", "animagine-xl-4.0-opt.safetensors");
assert.equal(a1111Caps.dialect, "regional-break");
assert.equal(a1111Caps.supportsRegionalPrompter, true);
assert.equal(a1111Caps.supportsADetailer, true);
assert.equal(a1111Caps.supportsControlNet, true);
const regional = compileRegionalBreakPrompt({
  baseStyleScene: "noir anime hallway, dramatic lighting",
  regions: [
    { side: "right", description: "Tariq in navy trench coat" },
    { side: "left", description: "Layla in camel jacket" },
  ],
});
assert.ok(regional.prompt.includes(" BREAK "), "Expected BREAK delimiter for Regional Prompter");
assert.equal(regional.columnRatios, "1,1");
assert.ok(regional.prompt.indexOf("Layla") < regional.prompt.indexOf("Tariq"), "Left column must precede Right column");

// 14) Split-Pass multi-character compositor outputs valid PNG with exact canvas dimensions
const bgBuf = await sharp({
  create: { width: 800, height: 1200, channels: 3, background: { r: 30, g: 40, b: 60 } },
})
  .png()
  .toBuffer();
const charRightBuf = await sharp({
  create: { width: 220, height: 500, channels: 4, background: { r: 200, g: 80, b: 80, alpha: 1 } },
})
  .png()
  .toBuffer();
const charLeftBuf = await sharp({
  create: { width: 200, height: 480, channels: 4, background: { r: 80, g: 180, b: 200, alpha: 1 } },
})
  .png()
  .toBuffer();
const splitOut = await compositeMultiCharacterPanel({
  backgroundBuffer: bgBuf,
  characters: [
    { cutoutBuffer: charRightBuf, side: "right" },
    { cutoutBuffer: charLeftBuf, side: "left" },
  ],
  width: 800,
  height: 1200,
});
const splitMeta = await sharp(splitOut).metadata();
assert.equal(splitMeta.width, 800);
assert.equal(splitMeta.height, 1200);
assert.ok(splitOut.byteLength > 2000);

console.log("smartAutomationRouter tests passed ✓");
