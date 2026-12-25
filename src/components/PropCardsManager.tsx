import { ImagePlus, Loader2, Pin, Plus, Sparkles, Trash2, Upload, X } from "lucide-react";
import { useState } from "react";
import { GRASP_LIST, normalizeCanonicalPropDesc, STARTER_PROP_CARDS } from "../lib/precisionEngine";
import type { GraspArchetype, PropCard, StudioProject, VfxOverlayAsset } from "../types/studio";

interface PropCardsManagerProps {
  project: StudioProject;
  onUpdateProject: (updater: (prev: StudioProject) => StudioProject) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

const VFX_PRESETS: Array<{ name: string; category: VfxOverlayAsset["category"]; promptEn: string; bgMode: "white" | "black" }> = [
  { name: "خطوط مطر درامية", category: "rain", promptEn: "sharp diagonal anime rain streaks overlay", bgMode: "black" },
  { name: "غبار جوي مضاء", category: "dust", promptEn: "subtle floating warm dust motes in air beam", bgMode: "black" },
  { name: "دخان رمادي كثيف", category: "smoke", promptEn: "stylized dark fantasy drifting smoke plume", bgMode: "white" },
  { name: "شرارات كهربائية", category: "sparks", promptEn: "crisp amber spark embers and tiny electric arcs", bgMode: "black" },
  { name: "خطوط سرعة حركية", category: "speedlines", promptEn: "dynamic radial black ink manga speed lines", bgMode: "white" },
];

function resolveImageAdapter(providerId?: string): string {
  if (!providerId || providerId === "gemini-image") return "gemini-image";
  if (providerId === "cloudflare-ai") return "cloudflare-ai";
  if (providerId === "pollinations-free") return "pollinations-free";
  if (providerId === "a1111-webui") return "a1111-webui";
  if (providerId === "custom-image") return "openai-compatible";
  return "comfyui";
}

export function PropCardsManager({
  project,
  onUpdateProject,
  onNotify,
}: PropCardsManagerProps) {
  const propsList = project.propCards || [];
  const vfxList = project.vfxLibrary || [];

  const [newName, setNewName] = useState("");
  const [newDescEn, setNewDescEn] = useState("");
  const [newDescAr, setNewDescAr] = useState("");
  const [newGrasp, setNewGrasp] = useState<GraspArchetype>("pinch");
  const [generatingPropId, setGeneratingPropId] = useState<string | null>(null);
  const [vfxBusy, setVfxBusy] = useState(false);
  const [vfxName, setVfxName] = useState("");
  const [vfxPrompt, setVfxPrompt] = useState("");
  const [vfxBgMode, setVfxBgMode] = useState<"white" | "black">("black");

  const handleLoadStarters = () => {
    const existingIds = new Set(propsList.map((p) => p.id));
    const toAdd = STARTER_PROP_CARDS.filter((p) => !existingIds.has(p.id));
    if (toAdd.length === 0) {
      onNotify("البطاقات الجاهزة مضافة بالفعل.");
      return;
    }
    onUpdateProject((prev) => ({
      ...prev,
      propCards: [...(prev.propCards || []), ...toAdd],
    }));
    onNotify(`تمت إضافة ${toAdd.length} بطاقات مقتنيات قياسية.`);
  };

  const handleAddProp = () => {
    if (!newName.trim() || (!newDescEn.trim() && !newDescAr.trim())) {
      onNotify("أدخل اسم المقتنى ووصفه النصي الموجز أولًا.", true);
      return;
    }
    const card: PropCard = {
      id: `prop-${Date.now()}`,
      name: newName.trim(),
      canonicalDescAr: normalizeCanonicalPropDesc(newDescAr || newDescEn),
      canonicalDescEn: normalizeCanonicalPropDesc(newDescEn || newDescAr),
      defaultGrasp: newGrasp,
      useRefInCloseUp: false,
    };
    onUpdateProject((prev) => ({
      ...prev,
      propCards: [card, ...(prev.propCards || [])],
    }));
    setNewName("");
    setNewDescEn("");
    setNewDescAr("");
    onNotify("تم حفظ بطاقة المقتنى النصية (12–18 كلمة).");
  };

  const handleUpdateProp = (id: string, patch: Partial<PropCard>) => {
    onUpdateProject((prev) => ({
      ...prev,
      propCards: (prev.propCards || []).map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  };

  const handleDeleteProp = (id: string) => {
    onUpdateProject((prev) => ({
      ...prev,
      propCards: (prev.propCards || []).filter((p) => p.id !== id),
    }));
  };

  const handleUploadPropRef = (propId: string, file?: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      handleUpdateProp(propId, { heroImageUrl: dataUrl, useRefInCloseUp: true });
      onNotify("تم رفع الصورة المرجعية للمقتنى وتفعيل استخدامها في اللقطات القريبة.");
    };
    reader.readAsDataURL(file);
  };

  const handleGeneratePropRef = async (prop: PropCard) => {
    const cue = (prop.canonicalDescEn || prop.canonicalDescAr || prop.name).trim();
    if (!cue) return;
    setGeneratingPropId(prop.id);
    try {
      const prompt = [
        "clean isolated object prop reference sheet on plain neutral white background",
        "manhwa crisp ink lineweight and 2-step cel shading",
        cue,
        "centered single item, clear material texture, zero hands, zero people, zero text",
      ].join(", ");
      const res = await fetch("/api/providers/image-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adapter: resolveImageAdapter(project.selectedImageProviderId),
          modelOverride: project.selectedImageModel || undefined,
          prompt,
          compactPrompt: `isolated manhwa prop illustration of ${cue}, plain white background, single object, crisp ink lineart`,
          negativePrompt: "hands, fingers, person, character, text, watermark, cluttered background, multiple duplicate objects",
          aspectRatio: "1:1",
          size: "1024x1024",
          strictReferenceLock: false,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.imageUrl) {
        onNotify(json.error || "تعذّر توليد مرجع المقتنى من مزود الصور — يمكنك رفع صورة يدويًا.", true);
        return;
      }
      handleUpdateProp(prop.id, {
        heroImageUrl: String(json.imageUrl),
        useRefInCloseUp: true,
      });
      onNotify(`تم توليد الصورة المرجعية للمقتنى «${prop.name}».`);
    } catch {
      onNotify("تعذّر الاتصال بخادم الصور لتوليد مرجع المقتنى.", true);
    } finally {
      setGeneratingPropId(null);
    }
  };

  const handleGenerateVfx = async (opts?: { name: string; category: VfxOverlayAsset["category"]; promptEn: string; bgMode: "white" | "black" }) => {
    const payload = opts || {
      name: vfxName.trim() || "تأثير مخصص",
      category: "smoke" as const,
      promptEn: vfxPrompt.trim(),
      bgMode: vfxBgMode,
    };
    if (!payload.promptEn) {
      onNotify("أدخل وصف المؤثر البصري بالإنجليزية أولًا.", true);
      return;
    }
    setVfxBusy(true);
    try {
      const res = await fetch("/api/studio/generate-vfx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: project.id, ...payload }),
      });
      const data = await res.json();
      if (!res.ok || !data.vfx) {
        onNotify(data.error || "تعذّر توليد المؤثر الشفاف.", true);
        return;
      }
      onUpdateProject((prev) => ({
        ...prev,
        vfxLibrary: [data.vfx as VfxOverlayAsset, ...(prev.vfxLibrary || [])],
      }));
      setVfxName("");
      setVfxPrompt("");
      onNotify(`تم توليد طبقة VFX شفافة: ${data.vfx.name}`);
    } catch {
      onNotify("تعذّر الاتصال بخادم توليد المؤثرات.", true);
    } finally {
      setVfxBusy(false);
    }
  };

  return (
    <div dir="rtl" className="space-y-8">
      {/* Canonical Text Prop Cards */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-ink">بطاقات المقتنيات (Props)</h3>
            <p className="text-xs text-muted mt-0.5">
              تُحقن أولًا كوصف نصي موحّد (12–18 كلمة) مع مسكة اليد المناسبة. الصورة المرجعية اختيارية وتُستخدم فقط للمقتنيات المفصلية في اللقطات القريبة (عند تفعيل «مرجع في المقربة» أو تثبيتها بالدبوس).
            </p>
          </div>
          <button
            type="button"
            onClick={handleLoadStarters}
            className="text-xs font-semibold text-accent hover:opacity-80 whitespace-nowrap shrink-0 cursor-pointer"
          >
            إضافة البطاقات الجاهزة (ساعة، هاتف، تذكرة، كشاف، ملف)
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5 p-3 rounded-xl bg-sheet border border-line">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="اسم المقتنى (مثال: ساعة الجيب)"
            className="px-3 py-2 rounded-lg bg-paper border border-line text-sm text-ink"
          />
          <input
            value={newDescAr}
            onChange={(e) => setNewDescAr(e.target.value)}
            placeholder="وصف عربي مختصر (12–18 كلمة)"
            className="px-3 py-2 rounded-lg bg-paper border border-line text-sm text-ink"
          />
          <input
            value={newDescEn}
            onChange={(e) => setNewDescEn(e.target.value)}
            placeholder="English canonical cue (12-18 words)"
            dir="ltr"
            className="px-3 py-2 rounded-lg bg-paper border border-line text-sm text-ink"
          />
          <div className="flex items-center gap-2">
            <select
              value={newGrasp}
              onChange={(e) => setNewGrasp(e.target.value as GraspArchetype)}
              className="flex-1 px-2.5 py-2 rounded-lg bg-paper border border-line text-xs text-ink"
            >
              {GRASP_LIST.map((g) => (
                <option key={g.id} value={g.id}>
                  مسكة: {g.labelAr}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAddProp}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-accent text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              إضافة
            </button>
          </div>
        </div>

        {propsList.length === 0 ? (
          <p className="text-sm text-muted py-6 text-center border border-dashed border-line rounded-xl">
            لا توجد مقتنيات مسجلة بعد — اضغط على «إضافة البطاقات الجاهزة» للبدء بسرعة.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {propsList.map((prop) => {
              const isBusy = generatingPropId === prop.id;
              return (
                <div
                  key={prop.id}
                  className="p-3.5 rounded-xl bg-sheet border border-line flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-ink">{prop.name}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          title="تثبيت كمرجع دائم في كل اللوحات"
                          onClick={() => handleUpdateProp(prop.id, { pinnedRef: !prop.pinnedRef })}
                          className={`p-1 rounded cursor-pointer ${
                            prop.pinnedRef ? "text-accent bg-accent/10" : "text-muted hover:text-ink"
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="حذف"
                          onClick={() => handleDeleteProp(prop.id)}
                          className="p-1 rounded text-muted hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {prop.heroImageUrl ? (
                      <div className="relative rounded-lg overflow-hidden border border-line bg-paper h-28 flex items-center justify-center">
                        <img
                          src={prop.heroImageUrl}
                          alt={prop.name}
                          className="w-full h-full object-contain"
                        />
                        <button
                          type="button"
                          title="إزالة الصورة المرجعية"
                          onClick={() => handleUpdateProp(prop.id, { heroImageUrl: null })}
                          className="absolute top-1.5 left-1.5 p-1 rounded-md bg-paper/90 border border-line text-muted hover:text-rose-500 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : null}

                    <p className="text-xs text-muted leading-relaxed">{prop.canonicalDescAr}</p>
                    <p dir="ltr" className="text-[11px] font-mono text-muted/80 leading-snug">
                      {prop.canonicalDescEn}
                    </p>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-line">
                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={prop.defaultGrasp}
                        onChange={(e) =>
                          handleUpdateProp(prop.id, { defaultGrasp: e.target.value as GraspArchetype })
                        }
                        className="text-[11px] bg-paper border border-line rounded px-2 py-1 text-ink"
                      >
                        {GRASP_LIST.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.labelAr}
                          </option>
                        ))}
                      </select>
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-muted cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(prop.useRefInCloseUp)}
                          onChange={(e) =>
                            handleUpdateProp(prop.id, { useRefInCloseUp: e.target.checked })
                          }
                        />
                        مرجع في المقربة
                      </label>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleGeneratePropRef(prop)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-paper border border-line text-[11px] font-medium text-ink hover:border-accent disabled:opacity-50 cursor-pointer"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <ImagePlus className="w-3 h-3 text-accent" />
                        )}
                        {prop.heroImageUrl ? "إعادة توليد المرجع" : "توليد صورة مرجعية"}
                      </button>
                      <label className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-paper border border-line text-[11px] font-medium text-muted hover:text-ink hover:border-accent cursor-pointer whitespace-nowrap">
                        <Upload className="w-3 h-3" />
                        رفع
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            handleUploadPropRef(prop.id, e.target.files?.[0]);
                            e.currentTarget.value = "";
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Transparent VFX Overlays Library */}
      <section className="space-y-4 pt-6 border-t border-line">
        <div>
          <h3 className="text-lg font-bold text-ink">مكتبة طبقات المؤثرات الشفافة (VFX)</h3>
          <p className="text-xs text-muted mt-0.5">
            توليد عناصر دخان ومطر وغبار وشرارات معزولة كملفات PNG شفافة لإضافتها فوق أي لوحة داخل المحرّر.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {VFX_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              disabled={vfxBusy}
              onClick={() => handleGenerateVfx(preset)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sheet border border-line text-xs font-medium text-ink hover:border-accent disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-accent" />
              {preset.name}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 p-3 rounded-xl bg-sheet border border-line">
          <input
            value={vfxName}
            onChange={(e) => setVfxName(e.target.value)}
            placeholder="اسم المؤثر"
            className="px-3 py-2 rounded-lg bg-paper border border-line text-sm text-ink"
          />
          <input
            value={vfxPrompt}
            onChange={(e) => setVfxPrompt(e.target.value)}
            placeholder="وصف المؤثر بالإنجليزية"
            dir="ltr"
            className="md:col-span-2 px-3 py-2 rounded-lg bg-paper border border-line text-sm text-ink"
          />
          <div className="flex items-center gap-2">
            <select
              value={vfxBgMode}
              onChange={(e) => setVfxBgMode(e.target.value as "white" | "black")}
              className="px-2 py-2 rounded-lg bg-paper border border-line text-xs text-ink"
            >
              <option value="black">خلفية سوداء</option>
              <option value="white">خلفية بيضاء</option>
            </select>
            <button
              type="button"
              disabled={vfxBusy}
              onClick={() => handleGenerateVfx()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-accent text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {vfxBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              توليد
            </button>
          </div>
        </div>

        {vfxList.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {vfxList.map((item) => (
              <div
                key={item.id}
                className="rounded-xl overflow-hidden bg-sheet border border-line flex flex-col"
              >
                <div
                  className="aspect-square flex items-center justify-center p-2"
                  style={{
                    backgroundImage:
                      "linear-gradient(45deg, #1e293b 25%, transparent 25%), linear-gradient(-45deg, #1e293b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1e293b 75%), linear-gradient(-45deg, transparent 75%, #1e293b 75%)",
                    backgroundSize: "14px 14px",
                    backgroundPosition: "0 0, 0 7px, 7px -7px, -7px 0",
                    backgroundColor: "#0f172a",
                  }}
                >
                  <img src={item.imageUrl} alt={item.name} className="w-full h-full object-contain" />
                </div>
                <div className="px-2 py-1.5 flex items-center justify-between gap-1 text-[11px] text-ink">
                  <span className="truncate">{item.name}</span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateProject((prev) => ({
                        ...prev,
                        vfxLibrary: (prev.vfxLibrary || []).filter((v) => v.id !== item.id),
                      }))
                    }
                    className="text-muted hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </section>
    </div>
  );
}
