'use client'

import { useState, useEffect } from "react";
import Link from "next/link";
import ServiceErrorHint from "../../components/ServiceErrorHint";

type ExperienciaItem = {
  empresa: string;
  cargo: string;
  ubicacion: string;
  fecha_inicio: string;
  fecha_fin: string;
  bullets: string[];
};

type EducacionItem = {
  institucion: string;
  titulo: string;
  ubicacion: string;
  fecha_inicio: string;
  fecha_fin: string;
  detalle: string;
};

type ProyectoItem = {
  nombre: string;
  fecha: string;
  bullets: string[];
};

type Draft = {
  oferta_id: string;
  idioma: string;
  resumen_perfil: string;
  experiencia: ExperienciaItem[];
  educacion: EducacionItem[];
  proyectos: ProyectoItem[];
  skills: string[];
  carta: string;
  generated_at: string;
  edited: boolean;
};

type DocumentoResponse = {
  draft: Draft;
  oferta: { id: string; titulo: string; empresa: string; url: string };
  pdfs_disponibles: boolean;
};

import { API_BASE } from "../../lib/api";

const API = `${API_BASE}/api`;

export default function PostulacionPanel({
  ofertaId,
  initialDoc,
}: {
  ofertaId: string;
  initialDoc: DocumentoResponse | null;
}) {
  const [draft, setDraft] = useState<Draft | null>(initialDoc?.draft ?? null);
  const [pdfsReady, setPdfsReady] = useState(initialDoc?.pdfs_disponibles ?? false);
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [idioma, setIdioma] = useState<"es" | "en">("es");
  const [idiomaSugerido, setIdiomaSugerido] = useState<"es" | "en" | null>(null);

  useEffect(() => {
    fetch(`${API}/documentos/${ofertaId}/idioma-sugerido`)
      .then((r) => r.json())
      .then((d) => {
        const sugerido = d.idioma === "en" ? "en" : "es";
        setIdiomaSugerido(sugerido);
        setIdioma(sugerido);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ofertaId]);

  async function handleGenerate() {
    setGenerating(true);
    setError(null);
    setConfirmRegen(false);
    try {
      const res = await fetch(`${API}/documentos/${ofertaId}/generar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idioma }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail ?? "Error al generar");
      setDraft(data.draft);
      setPdfsReady(false);
      setSaveMsg(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al generar");
    } finally {
      setGenerating(false);
    }
  }

  function handleRegenerarClick() {
    if (draft?.edited) {
      setConfirmRegen(true);
    } else {
      handleGenerate();
    }
  }

  async function handleSave() {
    if (!draft) return;
    setSaving(true);
    setError(null);
    setSaveMsg(null);
    try {
      const res = await fetch(`${API}/documentos/${ofertaId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumen_perfil: draft.resumen_perfil,
          experiencia: draft.experiencia.map((e) => ({ ...e, bullets: e.bullets.map((b) => b.trim()).filter(Boolean) })),
          skills: draft.skills.map((s) => s.trim()).filter(Boolean),
          carta: draft.carta,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail ?? "Error al guardar");
      setDraft(data.draft);
      setSaveMsg("Cambios guardados");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setSaving(false);
    }
  }

  async function handleExport() {
    setExporting(true);
    setError(null);
    try {
      const res = await fetch(`${API}/documentos/${ofertaId}/exportar`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail ?? "Error al exportar");
      setPdfsReady(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al exportar");
    } finally {
      setExporting(false);
    }
  }

  function updateExperienciaBullets(i: number, raw: string) {
    if (!draft) return;
    const bullets = raw.split("\n");
    setDraft({
      ...draft,
      experiencia: draft.experiencia.map((e, idx) => (idx === i ? { ...e, bullets } : e)),
    });
  }

  const needsProfileFix = error && (error.includes("Mi CV") || error.includes("perfil"));

  if (!draft) {
    return (
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-4">
        <p className="text-sm text-zinc-400">
          Genera un CV adaptado y una carta de presentación para esta oferta, a partir de tu perfil en{" "}
          <Link href="/cv" className="text-violet-400 hover:text-violet-300 transition-colors">Mi CV</Link>.
        </p>
        <IdiomaSelector value={idioma} onChange={setIdioma} sugerido={idiomaSugerido} />
        <button
          onClick={handleGenerate}
          disabled={generating}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            generating ? "bg-zinc-700 text-zinc-400 cursor-not-allowed" : "bg-violet-600 hover:bg-violet-500 text-white"
          }`}
        >
          {generating ? "Generando..." : "Generar CV y carta"}
        </button>
        {error && (
          <div>
            <p className="text-xs text-red-400">✗ {error}</p>
            {needsProfileFix ? (
              <Link href="/cv" className="text-xs text-violet-400 hover:text-violet-300 transition-colors">
                → Ir a Mi CV
              </Link>
            ) : (
              <ServiceErrorHint message={error} />
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">

      {/* Acciones */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <span className="px-2 py-0.5 rounded bg-zinc-800 border border-zinc-700 uppercase tracking-wide">{draft.idioma}</span>
            {draft.edited && <span className="text-amber-400">Editado manualmente</span>}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-300 disabled:opacity-50 transition-colors"
            >
              {saving ? "Guardando..." : "Guardar cambios"}
            </button>
            <button
              onClick={handleExport}
              disabled={exporting}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white disabled:opacity-50 transition-colors"
            >
              {exporting ? "Exportando..." : "Exportar PDF"}
            </button>
          </div>
        </div>

        <IdiomaSelector value={idioma} onChange={setIdioma} sugerido={idiomaSugerido} />

        {!confirmRegen ? (
          <button onClick={handleRegenerarClick} disabled={generating} className="text-xs text-zinc-500 hover:text-red-400 transition-colors">
            {generating ? "Regenerando..." : "Regenerar desde cero"}
          </button>
        ) : (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-amber-400">¿Seguro? Se perderán tus cambios manuales.</span>
            <button onClick={handleGenerate} className="text-red-400 hover:text-red-300 transition-colors font-medium">Sí, regenerar</button>
            <button onClick={() => setConfirmRegen(false)} className="text-zinc-500 hover:text-zinc-300 transition-colors">Cancelar</button>
          </div>
        )}

        {saveMsg && <p className="text-xs text-emerald-400">✓ {saveMsg}</p>}
        {error && (
          <div>
            <p className="text-xs text-red-400">✗ {error}</p>
            {needsProfileFix ? (
              <Link href="/cv" className="text-xs text-violet-400 hover:text-violet-300 transition-colors">→ Ir a Mi CV</Link>
            ) : (
              <ServiceErrorHint message={error} />
            )}
          </div>
        )}

        {pdfsReady && (
          <div className="flex items-center gap-4 pt-1 border-t border-zinc-800 mt-1">
            <a
              href={`${API}/documentos/${ofertaId}/cv.pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-violet-400 hover:text-violet-300 transition-colors"
            >
              📄 Descargar CV (PDF)
            </a>
            <a
              href={`${API}/documentos/${ofertaId}/carta.pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-violet-400 hover:text-violet-300 transition-colors"
            >
              ✉️ Descargar carta (PDF)
            </a>
          </div>
        )}
      </div>

      {/* Resumen */}
      <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-2">
        <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest">Resumen para esta oferta</h2>
        <textarea
          value={draft.resumen_perfil}
          onChange={(e) => setDraft({ ...draft, resumen_perfil: e.target.value })}
          rows={3}
          className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-zinc-500 resize-none"
        />
      </section>

      {/* Experiencia (bullets tailored) */}
      {draft.experiencia.length > 0 && (
        <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
          <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest">Experiencia destacada</h2>
          <p className="text-xs text-zinc-600">
            Los bullets se seleccionaron/adaptaron para esta oferta. Empresa, cargo y fechas se editan en{" "}
            <Link href="/cv" className="text-violet-400 hover:text-violet-300 transition-colors">Mi CV</Link>.
          </p>
          {draft.experiencia.map((exp, i) => (
            <div key={i} className="border-t border-zinc-800 pt-3 first:border-t-0 first:pt-0 space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm font-medium text-zinc-200">{exp.cargo} · {exp.empresa}</p>
                <p className="text-xs text-zinc-500 shrink-0">{exp.fecha_inicio} – {exp.fecha_fin || "Actualidad"}</p>
              </div>
              <textarea
                value={exp.bullets.join("\n")}
                onChange={(e) => updateExperienciaBullets(i, e.target.value)}
                rows={Math.max(2, exp.bullets.length)}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-zinc-500 resize-none"
              />
            </div>
          ))}
        </section>
      )}

      {/* Skills */}
      <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-2">
        <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest">Skills destacadas (separadas por coma)</h2>
        <input
          type="text"
          value={draft.skills.join(", ")}
          onChange={(e) => setDraft({ ...draft, skills: e.target.value.split(",").map((s) => s.trim()) })}
          className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-zinc-500"
        />
      </section>

      {/* Carta */}
      <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-2">
        <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest">Carta de presentación</h2>
        <textarea
          value={draft.carta}
          onChange={(e) => setDraft({ ...draft, carta: e.target.value })}
          rows={10}
          className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-zinc-500 resize-none"
        />
      </section>

    </div>
  );
}

function IdiomaSelector({
  value,
  onChange,
  sugerido,
}: {
  value: "es" | "en";
  onChange: (v: "es" | "en") => void;
  sugerido: "es" | "en" | null;
}) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="text-zinc-500">Idioma:</span>
      {(["es", "en"] as const).map((opt) => (
        <button
          key={opt}
          onClick={() => onChange(opt)}
          className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
            value === opt
              ? "bg-violet-600/20 text-violet-300 border border-violet-500/30"
              : "bg-zinc-800 text-zinc-400 border border-zinc-700 hover:border-zinc-500"
          }`}
        >
          {opt === "es" ? "Español" : "English"}
        </button>
      ))}
      {sugerido && (
        <span className="text-zinc-600">sugerencia IA: {sugerido === "es" ? "Español" : "English"}</span>
      )}
    </div>
  );
}
