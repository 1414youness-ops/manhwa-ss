import { CheckCircle2, Loader2, RefreshCw, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { GRASP_LIST } from "../lib/precisionEngine";
import type { ChapterPoseAsset, GraspArchetype, StudioProject } from "../types/studio";

interface PoseBankModalProps {
  open: boolean;
  onClose: () => void;
  project: StudioProject;
  chapterId?: string;
  onUpdateProject: (updater: (prev: StudioProject) => StudioProject) => void;
  onPickPose?: (poseUrl: string, characterId: string, labelAr: string) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function PoseBankModal({
  open,
  onClose,
  project,
  chapterId,
  onUpdateProject,
  onPickPose,
  onNotify,
}: PoseBankModalProps) {
  const [characterId, setCharacterId] = useState<string>(project.characters[0]?.id || "");
  const [propCardId, setPropCardId] = useState<string>("");
  const [graspType, setGraspType] = useState<GraspArchetype>("rest");
  const [poseCount, setPoseCount] = useState<number>(4);
  const [busy, setBusy] = useState(false);
  const [regenPoseId, setRegenPoseId] = useState<string | null>(null);

  if (!open) return null;

  const assets = (project.poseAssets || []).filter(
    (a) => !chapterId || !a.chapterId || a.chapterId === chapterId,
  );

  const handleGenerateBank = async () => {
    const cid = characterId || project.characters[0]?.id;
    if (!cid) {
      onNotify("أضف شخصية واحدة على الأقل في خطوة المراجع أولًا.", true);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/studio/generate-pose-bank", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          characterId: cid,
          chapterId,
          propCardId: propCardId || undefined,
          graspType,
          poseCount,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.asset) {
        onNotify(data.error || "تعذّر توليد بنك الوضعيات.", true);
        return;
      }
      onUpdateProject((prev) => ({
        ...prev,
        poseAssets: [data.asset as ChapterPoseAsset, ...(prev.poseAssets || [])],
      }));
      onNotify(`تم توليد وتقطيع ${data.asset.poses.length} وضعيات شفافة بنجاح.`);
    } catch {
      onNotify("تعذّر الاتصال بخادم توليد الوضعيات.", true);
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerateSingle = async (assetId: string, poseId: string, actionCueEn: string) => {
    setRegenPoseId(poseId);
    try {
      const res = await fetch("/api/studio/regenerate-pose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          assetId,
          poseId,
          actionCueEn,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.asset) {
        onNotify(data.error || "فشلت إعادة رسم الوضعية.", true);
        return;
      }
      onUpdateProject((prev) => ({
        ...prev,
        poseAssets: (prev.poseAssets || []).map((a) =>
          a.id === assetId ? (data.asset as ChapterPoseAsset) : a,
        ),
      }));
      onNotify("تم استبدال الوضعية بنسخة جديدة شفافة.");
    } catch {
      onNotify("تعذّر الاتصال بالخادم لإعادة رسم الوضعية.", true);
    } finally {
      setRegenPoseId(null);
    }
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-sheet border border-line overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-ink">بنك وضعيات الفصل (خلفيات شفافة PNG)</h2>
            <p className="text-xs text-muted mt-0.5">
              ولّد 4–6 وضعيات مترابطة للشخصية دفعة واحدة مع تقطيع تلقائي وإمكانية إعادة رسم أي وضعية واحدة فقط.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto flex-1">
          {/* Generator Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 p-3.5 rounded-xl bg-paper border border-line">
            <select
              value={characterId}
              onChange={(e) => setCharacterId(e.target.value)}
              className="px-2.5 py-2 rounded-lg bg-sheet border border-line text-xs text-ink"
            >
              {project.characters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.canonicalName}
                </option>
              ))}
            </select>

            <select
              value={propCardId}
              onChange={(e) => setPropCardId(e.target.value)}
              className="px-2.5 py-2 rounded-lg bg-sheet border border-line text-xs text-ink"
            >
              <option value="">بدون مقتنى مرتبط</option>
              {(project.propCards || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <select
              value={graspType}
              onChange={(e) => setGraspType(e.target.value as GraspArchetype)}
              className="px-2.5 py-2 rounded-lg bg-sheet border border-line text-xs text-ink"
            >
              {GRASP_LIST.map((g) => (
                <option key={g.id} value={g.id}>
                  مسكة: {g.labelAr}
                </option>
              ))}
            </select>

            <select
              value={poseCount}
              onChange={(e) => setPoseCount(Number(e.target.value))}
              className="px-2.5 py-2 rounded-lg bg-sheet border border-line text-xs text-ink"
            >
              <option value={4}>4 وضعيات (صف واحد)</option>
              <option value={6}>6 وضعيات (صفان)</option>
            </select>

            <button
              type="button"
              disabled={busy || project.characters.length === 0}
              onClick={handleGenerateBank}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-accent text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              توليد وتقطيع
            </button>
          </div>

          {/* Saved Pose Banks */}
          {assets.length === 0 ? (
            <p className="text-sm text-muted py-12 text-center border border-dashed border-line rounded-xl">
              لم يُولّد أي بنك وضعيات لهذا الفصل بعد.
            </p>
          ) : (
            <div className="space-y-5">
              {assets.map((asset) => {
                const char = project.characters.find((c) => c.id === asset.characterId);
                return (
                  <div key={asset.id} className="space-y-3 p-3.5 rounded-xl bg-paper border border-line">
                    <div className="flex items-center justify-between text-xs text-muted">
                      <span className="font-bold text-ink">{char?.canonicalName || "شخصية"}</span>
                      <span className="tabular-nums">{asset.poses.length} وضعيات شفافة</span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {asset.poses.map((pose) => {
                        const isRegen = regenPoseId === pose.id;
                        return (
                          <div
                            key={pose.id}
                            className="rounded-xl overflow-hidden bg-sheet border border-line flex flex-col"
                          >
                            <div
                              className="aspect-[3/4] flex items-center justify-center p-2 relative"
                              style={{
                                backgroundImage:
                                  "linear-gradient(45deg, #1e293b 25%, transparent 25%), linear-gradient(-45deg, #1e293b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1e293b 75%), linear-gradient(-45deg, transparent 75%, #1e293b 75%)",
                                backgroundSize: "14px 14px",
                                backgroundPosition: "0 0, 0 7px, 7px -7px, -7px 0",
                                backgroundColor: "#0f172a",
                              }}
                            >
                              <img
                                src={pose.imageUrl}
                                alt={pose.label}
                                className="w-full h-full object-contain"
                              />
                              {isRegen ? (
                                <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                                  <Loader2 className="w-6 h-6 text-white animate-spin" />
                                </div>
                              ) : null}
                            </div>

                            <div className="p-2 space-y-1.5">
                              <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-ink">
                                <span className="truncate">{pose.label}</span>
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                              </div>
                              <div className="flex items-center gap-1.5">
                                {onPickPose ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onPickPose(pose.imageUrl, asset.characterId, pose.label);
                                      onClose();
                                    }}
                                    className="flex-1 px-2 py-1 rounded bg-accent text-white text-[10.5px] font-semibold hover:opacity-90 cursor-pointer"
                                  >
                                    إدراج بالمحرّر
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  disabled={isRegen}
                                  onClick={() =>
                                    handleRegenerateSingle(
                                      asset.id,
                                      pose.id,
                                      pose.actionCueEn || pose.label || "dynamic 3/4 character pose",
                                    )
                                  }
                                  title="إعادة رسم هذه الوضعية فقط"
                                  className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded bg-subtle border border-line text-[10.5px] text-ink hover:border-accent disabled:opacity-50 cursor-pointer"
                                >
                                  <RefreshCw className="w-3 h-3" />
                                  إعادة رسم
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
