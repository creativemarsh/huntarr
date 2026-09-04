'use client'

import { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import ServiceErrorHint from "../components/ServiceErrorHint";
import { API_BASE } from "../lib/api";
import { Seguimiento, ESTADO_OPTIONS, fetchSeguimiento, postSeguimiento } from "../lib/seguimiento";

type ScoredJob = {
  id: string;
  titulo: string;
  empresa: string;
  ubicacion: string;
  url: string;
  descripcion: string;
  es_remoto: boolean;
  score: number;
  razon: string;
  criterio_ia?: string;
  scored_at: string;
  feedback?: "up" | "down" | null;
};

type BatchResult = { oferta_id: string; titulo: string; status: "generated" | "skipped" | "error"; message: string };

function scoreBadge(score: number) {
  if (score >= 80) return "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
  if (score >= 60) return "bg-yellow-500/15 text-yellow-400 border-yellow-500/30";
  if (score >= 40) return "bg-orange-500/15 text-orange-400 border-orange-500/30";
  return "bg-zinc-800 text-zinc-500 border-zinc-700";
}

function scoreLabel(score: number) {
  if (score >= 80) return "Muy relevante";
  if (score >= 60) return "Relevante";
  if (score >= 40) return "Poco relevante";
  return "No relevante";
}

export default function IAPanel() {
  const [results, setResults]         = useState<ScoredJob[]>([]);
  const [running, setRunning]         = useState(false);
  const [currentJob, setCurrentJob]   = useState("");
  const [progress, setProgress]       = useState<{ current: number; total: number } | null>(null);
  const [error, setError]             = useState<string | null>(null);
  const [minScore, setMinScore]       = useState(0);
  const [loading, setLoading]         = useState(true);
  const [modelInfo, setModelInfo]     = useState<{ proveedor: string; modelo: string } | null>(null);
  const [stale, setStale]             = useState(false);
  const [generadas, setGeneradas]     = useState<Set<string>>(new Set());
  const [seguimiento, setSeguimiento] = useState<Record<string, Seguimiento>>({});
  const [selected, setSelected]       = useState<Set<string>>(new Set());
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [batchTitulo, setBatchTitulo] = useState("");
  const [batchError, setBatchError]   = useState<string | null>(null);
  const [batchSummary, setBatchSummary] = useState<string | null>(null);
  const esRef = useRef<EventSource | null>(null);
  const batchEsRef = useRef<EventSource | null>(null);

  useEffect(() => {
    fetch(`${API_BASE}/api/ia/status`)
      .then(r => r.json())
      .then(s => {
        if (s.running) {
          setRunning(true);
          setLoading(false);
          connectSSE();
        } else {
          loadResults();
        }
      })
      .catch(() => { loadResults(); });
    loadGeneradas();
    loadSeguimiento();
    fetch(`${API_BASE}/api/config`)
      .then(r => r.json())
      .then(d => setModelInfo({ proveedor: d.proveedor, modelo: d.modelo_filtro }))
      .catch(() => {});
    fetch(`${API_BASE}/api/ia/stale`)
      .then(r => r.json())
      .then(d => setStale(d.stale === true))
      .catch(() => {});
  }, []);

  async function loadResults() {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/ia/results`);
      const data = await res.json();
      setResults(data);
    } catch {}
    setLoading(false);
  }

  async function loadGeneradas() {
    try {
      const res = await fetch(`${API_BASE}/api/documentos/generados`);
      const data = await res.json();
      setGeneradas(new Set<string>(data.ids ?? []));
    } catch {}
  }

  async function loadSeguimiento() {
    try {
      const data = await fetchSeguimiento();
      setSeguimiento(data ?? {});
    } catch {}
  }

  async function updateSeguimiento(jobId: string, patch: Partial<Seguimiento>) {
    try {
      const updated = await postSeguimiento(jobId, patch);
      setSeguimiento(s => ({ ...s, [jobId]: updated }));
    } catch {}
  }

  function connectSSE() {
    if (esRef.current) esRef.current.close();
    const es = new EventSource(`${API_BASE}/api/ia/events`);
    esRef.current = es;

    es.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.type === "scored") {
        setResults(prev => {
          const exists = prev.find(r => r.id === msg.result.id);
          const updated = exists
            ? prev.map(r => r.id === msg.result.id ? msg.result : r)
            : [...prev, msg.result];
          return updated.sort((a, b) => b.score - a.score);
        });
      } else if (msg.type === "progress") {
        setCurrentJob(msg.titulo);
        setProgress({ current: msg.current, total: msg.total });
      } else if (msg.type === "done") {
        setRunning(false);
        setCurrentJob("");
        setStale(false);
        loadResults();
        es.close();
      } else if (msg.type === "error") {
        setError(msg.message);
        setRunning(false);
        es.close();
      }
    };

    es.onerror = () => { setRunning(false); es.close(); };
  }

  async function handleCancel() {
    try {
      await fetch(`${API_BASE}/api/ia/cancel`, { method: "POST" });
    } catch {}
  }

  async function handleClear() {
    try {
      await fetch(`${API_BASE}/api/ia/scores`, { method: "DELETE" });
      setResults([]);
      setStale(false);
    } catch {}
  }

  async function handleScore() {
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/ia/score`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail ?? "Error al iniciar");
      setRunning(true);
      setProgress(null);
      connectSSE();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al iniciar scoring");
    }
  }

  async function handleFeedback(jobId: string, rating: "up" | "down") {
    try {
      const res = await fetch(`${API_BASE}/api/ia/feedback/${jobId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating }),
      });
      const data = await res.json();
      setResults(prev => prev.map(r => r.id === jobId ? { ...r, feedback: data.rating ?? null } : r));
    } catch {}
  }

  function toggleSelect(id: string) {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function connectBatchSSE() {
    if (batchEsRef.current) batchEsRef.current.close();
    const es = new EventSource(`${API_BASE}/api/documentos/batch/events`);
    batchEsRef.current = es;

    let generated = 0, skipped = 0, failed = 0;

    es.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.type === "item") {
        const r: BatchResult = msg.result;
        if (r.status === "generated") generated++;
        else if (r.status === "skipped") skipped++;
        else failed++;
      } else if (msg.type === "progress") {
        setBatchTitulo(msg.titulo);
        setBatchProgress({ current: msg.current, total: msg.total });
      } else if (msg.type === "done") {
        setBatchRunning(false);
        setBatchTitulo("");
        setBatchSummary(`Generados: ${generated} · Omitidos (editados): ${skipped} · Errores: ${failed}`);
        setSelected(new Set());
        loadGeneradas();
        es.close();
      } else if (msg.type === "error") {
        setBatchError(msg.message);
        setBatchRunning(false);
        es.close();
      }
    };

    es.onerror = () => { setBatchRunning(false); es.close(); };
  }

  async function handleBatchGenerate() {
    setBatchError(null);
    setBatchSummary(null);
    try {
      const res = await fetch(`${API_BASE}/api/documentos/batch/generar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oferta_ids: Array.from(selected) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail ?? "Error al iniciar");
      setBatchRunning(true);
      setBatchProgress(null);
      connectBatchSSE();
    } catch (e) {
      setBatchError(e instanceof Error ? e.message : "Error al iniciar generación en lote");
    }
  }

  async function handleBatchCancel() {
    try {
      await fetch(`${API_BASE}/api/documentos/batch/cancel`, { method: "POST" });
    } catch {}
  }

  const filtered = useMemo(() => {
    return results.filter(r => r.score >= minScore && !seguimiento[r.id]?.archivado);
  }, [results, minScore, seguimiento]);

  const counts = useMemo(() => ({
    top: results.filter(r => r.score >= 80).length,
    relevant: results.filter(r => r.score >= 60).length,
    all: results.length,
  }), [results]);

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-200">Calificación de ofertas</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              {loading
                ? "Cargando..."
                : results.length === 0
                  ? "Sin resultados. Califica las ofertas scrapeadas."
                  : `${results.length} oferta(s) calificadas`}
            </p>
            {modelInfo && (
              <p className="text-xs text-zinc-600 mt-1">
                {modelInfo.proveedor} · <span className="font-mono">{modelInfo.modelo}</span>
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {!running && results.length > 0 && (
              <button
                onClick={handleClear}
                className="px-3 py-2 rounded-lg text-xs font-medium text-zinc-500 hover:text-red-400 hover:bg-zinc-800 transition-colors"
              >
                Limpiar
              </button>
            )}
            {running && (
              <button
                onClick={handleCancel}
                className="px-4 py-2 rounded-lg text-sm font-medium text-zinc-400 hover:text-red-400 hover:bg-zinc-800 border border-zinc-700 transition-colors"
              >
                Cancelar
              </button>
            )}
            <button
              onClick={handleScore}
              disabled={running}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                running
                  ? "bg-zinc-700 text-zinc-400 cursor-not-allowed"
                  : "bg-violet-600 hover:bg-violet-500 text-white"
              }`}
            >
              {running ? "Calificando..." : results.length > 0 ? "Re-calificar" : "Calificar ofertas"}
            </button>
          </div>
        </div>

        {/* Banner scores obsoletos */}
        {stale && !running && results.length > 0 && (
          <div className="flex items-center gap-2 mt-2 px-3 py-2 bg-yellow-500/10 border border-yellow-500/20 rounded-lg">
            <span className="text-yellow-400 text-xs">⚠ El perfil cambió desde la última calificación — los scores pueden estar desactualizados.</span>
          </div>
        )}

        {running && (
          <div className="space-y-2 mt-2">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <span className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-pulse" />
              {currentJob
                ? <span>Evaluando: <span className="text-zinc-200 font-mono truncate">{currentJob}</span></span>
                : "Iniciando..."}
            </div>
            {progress && (
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-zinc-500">
                  <span>{progress.current} / {progress.total}</span>
                  <span>{Math.round((progress.current / progress.total) * 100)}%</span>
                </div>
                <div className="h-1 bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-violet-500 rounded-full transition-all duration-300"
                    style={{ width: `${(progress.current / progress.total) * 100}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="mt-2">
            <p className="text-xs text-red-400">✗ {error}</p>
            <ServiceErrorHint message={error} />
          </div>
        )}
      </div>

      {/* Filtro por score */}
      {results.length > 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400">Score mínimo</span>
            <div className="flex items-center gap-3">
              {([0, 60, 80] as const).map(preset => (
                <button
                  key={preset}
                  onClick={() => setMinScore(preset)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                    minScore === preset
                      ? "bg-violet-600/20 text-violet-300 border border-violet-500/30"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  {preset === 0 ? `Todas (${counts.all})` : preset === 60 ? `≥60 (${counts.relevant})` : `≥80 (${counts.top})`}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={minScore}
              onChange={e => setMinScore(Number(e.target.value))}
              className="flex-1 accent-violet-500 h-1"
            />
            <span className={`w-10 text-right text-sm font-semibold tabular-nums ${
              minScore >= 80 ? "text-emerald-400" : minScore >= 60 ? "text-yellow-400" : "text-zinc-400"
            }`}>
              {minScore}
            </span>
          </div>
          {filtered.length !== results.length && (
            <p className="text-xs text-zinc-500">{filtered.length} de {results.length} ofertas</p>
          )}
        </div>
      )}

      {/* Selección y generación en lote */}
      {!loading && filtered.length > 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 space-y-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-3 text-xs text-zinc-400">
              <span>{selected.size} seleccionada(s)</span>
              <button
                onClick={() => setSelected(new Set(filtered.map(j => j.id)))}
                className="text-violet-400 hover:text-violet-300 transition-colors"
              >
                Seleccionar visibles
              </button>
              {selected.size > 0 && (
                <button onClick={() => setSelected(new Set())} className="text-zinc-500 hover:text-zinc-300 transition-colors">
                  Deseleccionar
                </button>
              )}
            </div>
            {batchRunning ? (
              <button
                onClick={handleBatchCancel}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-400 hover:text-red-400 hover:bg-zinc-800 border border-zinc-700 transition-colors"
              >
                Cancelar
              </button>
            ) : (
              <button
                onClick={handleBatchGenerate}
                disabled={selected.size === 0}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  selected.size === 0
                    ? "bg-zinc-800 text-zinc-500 cursor-not-allowed"
                    : "bg-violet-600 hover:bg-violet-500 text-white"
                }`}
              >
                📄 Generar seleccionadas ({selected.size})
              </button>
            )}
          </div>

          {batchRunning && (
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <span className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-pulse" />
                {batchTitulo ? <span>Generando: <span className="text-zinc-200 font-mono truncate">{batchTitulo}</span></span> : "Iniciando..."}
              </div>
              {batchProgress && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-zinc-500">
                    <span>{batchProgress.current} / {batchProgress.total}</span>
                    <span>{Math.round((batchProgress.current / batchProgress.total) * 100)}%</span>
                  </div>
                  <div className="h-1 bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-violet-500 rounded-full transition-all duration-300"
                      style={{ width: `${(batchProgress.current / batchProgress.total) * 100}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {batchSummary && <p className="text-xs text-emerald-400">✓ {batchSummary}</p>}
          {batchError && <p className="text-xs text-red-400">✗ {batchError}</p>}
        </div>
      )}

      {/* Lista */}
      {!loading && filtered.length > 0 ? (
        <div className="space-y-3">
          {filtered.map(job => (
            <ScoredJobCard
              key={job.id}
              job={job}
              onFeedback={handleFeedback}
              generado={generadas.has(job.id)}
              selected={selected.has(job.id)}
              onToggleSelect={() => toggleSelect(job.id)}
              seguimiento={seguimiento[job.id] ?? { estado: null, archivado: false }}
              onUpdateSeguimiento={(patch) => updateSeguimiento(job.id, patch)}
            />
          ))}
        </div>
      ) : !loading && results.length > 0 ? (
        <p className="text-sm text-zinc-500 text-center py-10">
          Sin ofertas para el filtro seleccionado.
        </p>
      ) : null}

    </div>
  );
}

function ScoredJobCard({
  job,
  onFeedback,
  generado,
  selected,
  onToggleSelect,
  seguimiento,
  onUpdateSeguimiento,
}: {
  job: ScoredJob;
  onFeedback: (id: string, rating: "up" | "down") => void;
  generado: boolean;
  selected: boolean;
  onToggleSelect: () => void;
  seguimiento: Seguimiento;
  onUpdateSeguimiento: (patch: Partial<Seguimiento>) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className={`bg-zinc-900 border rounded-xl p-4 space-y-2 ${selected ? "border-violet-500/50" : "border-zinc-800"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <input
              type="checkbox"
              checked={selected}
              onChange={onToggleSelect}
              className="shrink-0 accent-violet-500 w-3.5 h-3.5"
            />
            <a
              href={job.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium text-zinc-100 hover:text-violet-400 transition-colors line-clamp-1"
            >
              {job.titulo}
            </a>
            <span className={`shrink-0 px-2 py-0.5 rounded-md text-xs font-semibold border ${scoreBadge(job.score)}`}>
              {job.score} · {scoreLabel(job.score)}
            </span>
            {generado && (
              <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded font-medium bg-emerald-900/60 text-emerald-300">
                📄 CV generado
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-400 mt-0.5">
            {job.empresa}
            {job.ubicacion && job.ubicacion !== "nan" && (
              <span className="text-zinc-600"> · {job.ubicacion.split(",")[0].trim()}</span>
            )}
            {job.es_remoto && <span className="text-emerald-600 ml-1">· Remoto</span>}
          </p>
          {job.razon && (
            <p className="text-xs text-zinc-500 mt-1 italic">{job.razon}</p>
          )}
          {job.criterio_ia && (
            <p className="text-xs text-violet-400/70 mt-1 border-l-2 border-violet-500/30 pl-2">
              {job.criterio_ia}
            </p>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => onFeedback(job.id, "up")}
            title="Score correcto"
            className={`p-1.5 rounded-lg text-sm transition-colors ${
              job.feedback === "up"
                ? "bg-emerald-500/20 text-emerald-400"
                : "text-zinc-600 hover:text-emerald-400 hover:bg-zinc-800"
            }`}
          >
            👍
          </button>
          <button
            onClick={() => onFeedback(job.id, "down")}
            title="Score incorrecto"
            className={`p-1.5 rounded-lg text-sm transition-colors ${
              job.feedback === "down"
                ? "bg-red-500/20 text-red-400"
                : "text-zinc-600 hover:text-red-400 hover:bg-zinc-800"
            }`}
          >
            👎
          </button>
          <button
            onClick={() => setExpanded(!expanded)}
            className="ml-1 text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            {expanded ? "Menos" : "Ver más"}
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-zinc-800 pt-2">
        <select
          value={seguimiento.estado ?? ""}
          onChange={e => onUpdateSeguimiento({ estado: e.target.value || null })}
          className="bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1 text-xs text-zinc-300 focus:outline-none focus:border-zinc-500"
        >
          {ESTADO_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <Link
          href={`/postulacion/${job.id}`}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-800 hover:bg-violet-600/20 hover:text-violet-300 text-zinc-300 border border-zinc-700 hover:border-violet-500/40 transition-colors"
        >
          📄 Generar CV y carta
        </Link>
      </div>

      {expanded && job.descripcion && (
        <p className="text-xs text-zinc-400 leading-relaxed border-t border-zinc-800 pt-2 whitespace-pre-line line-clamp-10">
          {job.descripcion}
        </p>
      )}
    </div>
  );
}
