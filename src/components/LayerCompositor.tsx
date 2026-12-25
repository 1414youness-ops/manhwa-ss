import { Eraser, FlipHorizontal2, Layers, Loader2, Paintbrush, Save, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type {
  PanelLayerCharacter,
  PanelLayerOverlay,
  PanelLayerStack,
  StoryboardPanel,
  StudioProject,
} from "../types/studio";

interface LayerCompositorProps {
  project: StudioProject;
  panel: StoryboardPanel;
  onSaveComposite: (imageUrl: string, layerStack: PanelLayerStack) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

type ActiveTab = "mask" | "chars" | "vfx";

export function LayerCompositor({
  project,
  panel,
  onSaveComposite,
  onNotify,
}: LayerCompositorProps) {
  const [tab, setTab] = useState<ActiveTab>("chars");
  const [bgUrl, setBgUrl] = useState<string>(panel.layerStack?.backgroundUrl || panel.imageUrl || "");
  const [charLayers, setCharLayers] = useState<PanelLayerCharacter[]>(
    panel.layerStack?.characters || [],
  );
  const [vfxLayers, setVfxLayers] = useState<PanelLayerOverlay[]>(
    panel.layerStack?.overlays || [],
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // Mask brush state
  const stageRef = useRef<HTMLDivElement | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingMaskRef = useRef(false);
  const [brushSize, setBrushSize] = useState(28);
  const [eraseMode, setEraseMode] = useState(false);
  const [maskPrompt, setMaskPrompt] = useState("");

  // Layer drag state
  const dragRef = useRef<{
    kind: "char" | "vfx";
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    setBgUrl(panel.layerStack?.backgroundUrl || panel.imageUrl || "");
    setCharLayers(panel.layerStack?.characters || []);
    setVfxLayers(panel.layerStack?.overlays || []);
  }, [panel.id]);

  const clearMask = () => {
    const cv = maskCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (ctx) ctx.clearRect(0, 0, cv.width, cv.height);
  };

  const paintMaskPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cv = maskCanvasRef.current;
    if (!cv) return;
    const rect = cv.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * cv.width;
    const y = ((e.clientY - rect.top) / rect.height) * cv.height;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.globalCompositeOperation = eraseMode ? "destination-out" : "source-over";
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.beginPath();
    ctx.arc(x, y, brushSize, 0, Math.PI * 2);
    ctx.fill();
  };

  const handleApplyMaskInpaint = async () => {
    if (!bgUrl || !maskPrompt.trim()) {
      onNotify("اختر صورة مكان وارسم الماسك واكتب وصف التعديل الموضعي أولًا.", true);
      return;
    }
    const cv = maskCanvasRef.current;
    if (!cv) return;

    // Export strict binary mask: black = preserve, white = edit
    const binCanvas = document.createElement("canvas");
    binCanvas.width = cv.width;
    binCanvas.height = cv.height;
    const bctx = binCanvas.getContext("2d");
    if (!bctx) return;
    bctx.fillStyle = "#000000";
    bctx.fillRect(0, 0, binCanvas.width, binCanvas.height);
    bctx.drawImage(cv, 0, 0);
    const maskDataUrl = binCanvas.toDataURL("image/png");

    setBusy("inpaint");
    try {
      const res = await fetch("/api/studio/inpaint-mask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseImageUrl: bgUrl,
          maskDataUrl,
          prompt: maskPrompt.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.imageUrl) {
        onNotify(data.error || "فشل التعديل الموضعي عبر الماسك.", true);
        return;
      }
      setBgUrl(data.imageUrl);
      clearMask();
      setMaskPrompt("");
      onNotify("تم التعديل داخل الماسك فقط مع الحفاظ التام على بقية الصورة.");
    } catch {
      onNotify("تعذّر الاتصال بخادم التعديل الموضعي.", true);
    } finally {
      setBusy(null);
    }
  };

  const addCharacterPose = (imageUrl: string, characterId: string, label: string) => {
    const layer: PanelLayerCharacter = {
      id: `lchar-${Date.now()}`,
      characterId,
      imageUrl,
      label,
      x: 50,
      y: 58,
      scale: 0.72,
      flipX: false,
      shadowOpacity: 0.35,
      zIndex: charLayers.length + 1,
    };
    setCharLayers((prev) => [...prev, layer]);
    setSelectedId(layer.id);
  };

  const addVfxLayer = (imageUrl: string, label: string, kind: PanelLayerOverlay["kind"]) => {
    const layer: PanelLayerOverlay = {
      id: `lvfx-${Date.now()}`,
      kind,
      imageUrl,
      label,
      x: 50,
      y: 50,
      scale: 0.85,
      rotation: 0,
      opacity: 0.78,
      blendMode: "screen",
      zIndex: vfxLayers.length + 1,
    };
    setVfxLayers((prev) => [...prev, layer]);
    setSelectedId(layer.id);
  };

  const loadImageEl = (src: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });

  const renderFlatCompositeDataUrl = async (): Promise<string> => {
    const W = 1024;
    const H = 1536;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas context");

    ctx.fillStyle = "#0b0f17";
    ctx.fillRect(0, 0, W, H);

    if (bgUrl) {
      const bg = await loadImageEl(bgUrl);
      const scale = Math.max(W / bg.width, H / bg.height);
      const dw = bg.width * scale;
      const dh = bg.height * scale;
      ctx.drawImage(bg, (W - dw) / 2, (H - dh) / 2, dw, dh);
    }

    for (const ch of charLayers) {
      const img = await loadImageEl(ch.imageUrl);
      const drawW = W * ch.scale;
      const drawH = (img.height / img.width) * drawW;
      const cx = (ch.x / 100) * W;
      const cy = (ch.y / 100) * H;

      // Grounded contact shadow ellipse
      if (ch.shadowOpacity > 0.02) {
        ctx.save();
        ctx.fillStyle = `rgba(0,0,0,${ch.shadowOpacity})`;
        ctx.beginPath();
        ctx.ellipse(cx, cy + drawH * 0.48, drawW * 0.28, drawW * 0.05, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(cx, cy);
      if (ch.flipX) ctx.scale(-1, 1);
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    }

    for (const ov of vfxLayers) {
      const img = await loadImageEl(ov.imageUrl);
      const drawW = W * ov.scale;
      const drawH = (img.height / img.width) * drawW;
      const cx = (ov.x / 100) * W;
      const cy = (ov.y / 100) * H;
      ctx.save();
      ctx.globalAlpha = ov.opacity;
      ctx.globalCompositeOperation =
        ov.blendMode === "screen" ? "screen" : ov.blendMode === "multiply" ? "multiply" : "source-over";
      ctx.translate(cx, cy);
      ctx.rotate((ov.rotation * Math.PI) / 180);
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    }

    return canvas.toDataURL("image/png");
  };

  const handleSaveFlat = async () => {
    setBusy("save");
    try {
      const dataUrl = await renderFlatCompositeDataUrl();
      const stack: PanelLayerStack = {
        backgroundUrl: bgUrl || undefined,
        characters: charLayers,
        overlays: vfxLayers,
        updatedAt: new Date().toISOString(),
      };
      onSaveComposite(dataUrl, stack);
      onNotify("تم دمج الطبقات وحفظها كصورة للوحة مع إبقاء الطبقات قابلة للتعديل.");
    } catch {
      onNotify("تعذّر دمج الطبقات داخل المتصفح.", true);
    } finally {
      setBusy(null);
    }
  };

  const handleHarmonize = async () => {
    setBusy("harmonize");
    try {
      const dataUrl = await renderFlatCompositeDataUrl();
      const res = await fetch("/api/studio/harmonize-composite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          compositeDataUrl: dataUrl,
          moodNote: `${panel.lighting || ""} ${panel.colorMood || ""}`.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.imageUrl) {
        onNotify(data.error || "تعذّر الدمج البصري الخفيف.", true);
        return;
      }
      const stack: PanelLayerStack = {
        backgroundUrl: bgUrl || undefined,
        characters: charLayers,
        overlays: vfxLayers,
        harmonized: true,
        updatedAt: new Date().toISOString(),
      };
      onSaveComposite(data.imageUrl, stack);
      onNotify("تم تطبيق دمج بصري خفيف وتوحيد الإضاءة والظلال.");
    } catch {
      onNotify("تعذّر الاتصال بخادم الدمج البصري.", true);
    } finally {
      setBusy(null);
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const stage = stageRef.current;
    if (!drag || !stage) return;
    const rect = stage.getBoundingClientRect();
    const dxPct = ((e.clientX - drag.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - drag.startY) / rect.height) * 100;
    const nx = Math.max(5, Math.min(95, drag.origX + dxPct));
    const ny = Math.max(5, Math.min(95, drag.origY + dyPct));
    if (drag.kind === "char") {
      setCharLayers((prev) =>
        prev.map((c) => (c.id === drag.id ? { ...c, x: nx, y: ny } : c)),
      );
    } else {
      setVfxLayers((prev) =>
        prev.map((v) => (v.id === drag.id ? { ...v, x: nx, y: ny } : v)),
      );
    }
  };

  const selectedChar = charLayers.find((c) => c.id === selectedId);
  const selectedVfx = vfxLayers.find((v) => v.id === selectedId);
  const allPoses = (project.poseAssets || []).flatMap((asset) =>
    asset.poses.map((p) => ({
      ...p,
      characterId: asset.characterId,
      charName: project.characters.find((c) => c.id === asset.characterId)?.canonicalName || "",
    })),
  );

  return (
    <div dir="rtl" className="grid grid-cols-1 lg:grid-cols-12 gap-4 p-3.5 rounded-xl bg-sheet border border-line">
      {/* Interactive Stage */}
      <div className="lg:col-span-6 flex flex-col gap-2">
        <div
          ref={stageRef}
          onPointerMove={handleStagePointerMove}
          onPointerUp={() => {
            dragRef.current = null;
          }}
          className="relative aspect-[2/3] w-full rounded-xl overflow-hidden bg-slate-950 border border-line select-none"
        >
          {bgUrl ? (
            <img src={bgUrl} alt="" className="absolute inset-0 w-full h-full object-cover pointer-events-none" />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-xs text-muted">
              لا توجد خلفية بعد — ولّد اللوحة أو اختر خلفية مكان
            </div>
          )}

          {charLayers.map((ch) => (
            <div
              key={ch.id}
              onPointerDown={(e) => {
                if (tab === "mask") return;
                e.stopPropagation();
                setSelectedId(ch.id);
                dragRef.current = {
                  kind: "char",
                  id: ch.id,
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: ch.x,
                  origY: ch.y,
                };
              }}
              style={{
                left: `${ch.x}%`,
                top: `${ch.y}%`,
                width: `${ch.scale * 100}%`,
                transform: `translate(-50%, -50%) scaleX(${ch.flipX ? -1 : 1})`,
                zIndex: ch.zIndex || 5,
              }}
              className={`absolute cursor-move touch-none ${
                selectedId === ch.id ? "ring-2 ring-accent rounded" : ""
              }`}
            >
              <img src={ch.imageUrl} alt={ch.label || ""} className="w-full h-auto pointer-events-none" />
            </div>
          ))}

          {vfxLayers.map((ov) => (
            <div
              key={ov.id}
              onPointerDown={(e) => {
                if (tab === "mask") return;
                e.stopPropagation();
                setSelectedId(ov.id);
                dragRef.current = {
                  kind: "vfx",
                  id: ov.id,
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: ov.x,
                  origY: ov.y,
                };
              }}
              style={{
                left: `${ov.x}%`,
                top: `${ov.y}%`,
                width: `${ov.scale * 100}%`,
                opacity: ov.opacity,
                mixBlendMode: ov.blendMode,
                transform: `translate(-50%, -50%) rotate(${ov.rotation}deg)`,
                zIndex: ov.zIndex || 8,
              }}
              className={`absolute cursor-move touch-none ${
                selectedId === ov.id ? "ring-2 ring-sky-400 rounded" : ""
              }`}
            >
              <img src={ov.imageUrl} alt={ov.label || ""} className="w-full h-auto pointer-events-none" />
            </div>
          ))}

          {/* Mask Drawing Layer */}
          <canvas
            ref={maskCanvasRef}
            width={512}
            height={768}
            onPointerDown={(e) => {
              if (tab !== "mask") return;
              isDrawingMaskRef.current = true;
              paintMaskPoint(e);
            }}
            onPointerMove={(e) => {
              if (tab !== "mask" || !isDrawingMaskRef.current) return;
              paintMaskPoint(e);
            }}
            onPointerUp={() => {
              isDrawingMaskRef.current = false;
            }}
            onPointerLeave={() => {
              isDrawingMaskRef.current = false;
            }}
            className={`absolute inset-0 w-full h-full ${
              tab === "mask" ? "cursor-crosshair pointer-events-auto" : "pointer-events-none"
            }`}
            style={{ zIndex: 12 }}
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy !== null}
            onClick={handleSaveFlat}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-accent text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {busy === "save" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            حفظ الدمج باللوحة
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={handleHarmonize}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-paper border border-line text-xs font-semibold text-ink hover:border-accent disabled:opacity-50 cursor-pointer"
          >
            {busy === "harmonize" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-accent" />}
            دمج بصري خفيف
          </button>
        </div>
      </div>

      {/* Controls Column */}
      <div className="lg:col-span-6 space-y-4">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-paper border border-line">
          {[
            { id: "mask" as const, label: "المكان / الماسك" },
            { id: "chars" as const, label: "الشخصيات والوضعيات" },
            { id: "vfx" as const, label: "المقتنيات والـ VFX" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                tab === t.id ? "bg-sheet text-ink shadow-xs" : "text-muted hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "mask" ? (
          <div className="space-y-3">
            <p className="text-xs text-muted leading-relaxed">
              ارسم بالفرشاة البيضاء فوق المنطقة التي تريد تعديلها فقط. تبقى كل البكسلات خارج الماسك محفوظة بنسبة 1:1.
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setEraseMode(false)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                  !eraseMode ? "border-accent bg-accent/10 text-ink" : "border-line text-muted"
                }`}
              >
                <Paintbrush className="w-3.5 h-3.5" />
                فرشاة تحديد
              </button>
              <button
                type="button"
                onClick={() => setEraseMode(true)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                  eraseMode ? "border-accent bg-accent/10 text-ink" : "border-line text-muted"
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
                ممحاة
              </button>
              <button
                type="button"
                onClick={clearMask}
                className="px-2.5 py-1.5 rounded-lg border border-line text-xs text-muted hover:text-ink cursor-pointer"
              >
                مسح الماسك
              </button>
              <label className="flex items-center gap-1.5 text-[11px] text-muted mr-auto">
                الحجم
                <input
                  type="range"
                  min={8}
                  max={72}
                  value={brushSize}
                  onChange={(e) => setBrushSize(Number(e.target.value))}
                />
              </label>
            </div>
            <textarea
              value={maskPrompt}
              onChange={(e) => setMaskPrompt(e.target.value)}
              rows={3}
              placeholder="مثال: replace the wall clock with an antique dark brass frame without hands..."
              className="w-full px-3 py-2 rounded-lg bg-paper border border-line text-xs text-ink"
            />
            <button
              type="button"
              disabled={busy !== null}
              onClick={handleApplyMaskInpaint}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-accent text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {busy === "inpaint" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5" />}
              تعديل داخل الماسك فقط
            </button>
          </div>
        ) : null}

        {tab === "chars" ? (
          <div className="space-y-3">
            {selectedChar ? (
              <div className="p-3 rounded-lg bg-paper border border-line space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-ink">
                  <span>{selectedChar.label || "طبقة شخصية"}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setCharLayers((prev) =>
                          prev.map((c) => (c.id === selectedChar.id ? { ...c, flipX: !c.flipX } : c)),
                        )
                      }
                      className="p-1 rounded border border-line text-muted hover:text-ink cursor-pointer"
                      title="عكس أفقي"
                    >
                      <FlipHorizontal2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCharLayers((prev) => prev.filter((c) => c.id !== selectedChar.id));
                        setSelectedId(null);
                      }}
                      className="p-1 rounded border border-line text-muted hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <label className="flex items-center justify-between text-[11px] text-muted gap-3">
                  الحجم
                  <input
                    type="range"
                    min={0.25}
                    max={1.4}
                    step={0.02}
                    value={selectedChar.scale}
                    onChange={(e) =>
                      setCharLayers((prev) =>
                        prev.map((c) =>
                          c.id === selectedChar.id ? { ...c, scale: Number(e.target.value) } : c,
                        ),
                      )
                    }
                    className="flex-1"
                  />
                </label>
                <label className="flex items-center justify-between text-[11px] text-muted gap-3">
                  ظل التلامس
                  <input
                    type="range"
                    min={0}
                    max={0.8}
                    step={0.05}
                    value={selectedChar.shadowOpacity}
                    onChange={(e) =>
                      setCharLayers((prev) =>
                        prev.map((c) =>
                          c.id === selectedChar.id
                            ? { ...c, shadowOpacity: Number(e.target.value) }
                            : c,
                        ),
                      )
                    }
                    className="flex-1"
                  />
                </label>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-muted">
                اختر وضعية شفافة من بنك الوضعيات ({allPoses.length})
              </p>
              {allPoses.length === 0 ? (
                <p className="text-xs text-muted p-4 rounded-lg border border-dashed border-line text-center">
                  افتح «بنك وضعيات الفصل» من أعلى الورشة لتوليد وضعيات شفافة أولًا.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2 max-h-64 overflow-y-auto">
                  {allPoses.map((pose) => (
                    <button
                      key={pose.id}
                      type="button"
                      onClick={() => addCharacterPose(pose.imageUrl, pose.characterId, pose.label)}
                      className="p-1.5 rounded-lg bg-paper border border-line hover:border-accent flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <img src={pose.imageUrl} alt={pose.label} className="w-full h-20 object-contain" />
                      <span className="text-[10px] text-ink truncate w-full text-center">
                        {pose.label}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}

        {tab === "vfx" ? (
          <div className="space-y-3">
            {selectedVfx ? (
              <div className="p-3 rounded-lg bg-paper border border-line space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-ink">
                  <span>{selectedVfx.label || "مؤثر VFX"}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setVfxLayers((prev) => prev.filter((v) => v.id !== selectedVfx.id));
                      setSelectedId(null);
                    }}
                    className="p-1 rounded border border-line text-muted hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <label className="flex items-center justify-between text-[11px] text-muted gap-3">
                  الحجم
                  <input
                    type="range"
                    min={0.2}
                    max={1.6}
                    step={0.05}
                    value={selectedVfx.scale}
                    onChange={(e) =>
                      setVfxLayers((prev) =>
                        prev.map((v) =>
                          v.id === selectedVfx.id ? { ...v, scale: Number(e.target.value) } : v,
                        ),
                      )
                    }
                    className="flex-1"
                  />
                </label>
                <label className="flex items-center justify-between text-[11px] text-muted gap-3">
                  الشفافية
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={selectedVfx.opacity}
                    onChange={(e) =>
                      setVfxLayers((prev) =>
                        prev.map((v) =>
                          v.id === selectedVfx.id ? { ...v, opacity: Number(e.target.value) } : v,
                        ),
                      )
                    }
                    className="flex-1"
                  />
                </label>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-muted">
                مكتبة المؤثرات الشفافة ({(project.vfxLibrary || []).length})
              </p>
              {(project.vfxLibrary || []).length === 0 ? (
                <p className="text-xs text-muted p-4 rounded-lg border border-dashed border-line text-center">
                  يمكنك توليد دخان ومطر وغبار شفاف من تبويب «المقتنيات والـ VFX» داخل المراجع.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2 max-h-64 overflow-y-auto">
                  {(project.vfxLibrary || []).map((vfx) => (
                    <button
                      key={vfx.id}
                      type="button"
                      onClick={() => addVfxLayer(vfx.imageUrl, vfx.name, "vfx")}
                      className="p-1.5 rounded-lg bg-paper border border-line hover:border-accent flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <img src={vfx.imageUrl} alt={vfx.name} className="w-full h-16 object-contain" />
                      <span className="text-[10px] text-ink truncate w-full text-center">{vfx.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
