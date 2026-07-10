'use client'

import { useState, useEffect, useMemo } from "react";
import { API_BASE } from "../lib/api";

type Job = {
  id: string;
  titulo: string;
  empresa: string;
  ubicacion: string;
  url: string;
  descripcion: string;
  fecha_scrape: string;
  fecha_publicacion?: string | null;
  es_remoto: boolean;
  salario_min: number | null;
  salario_max: number | null;
  fuente: string;
};

type Seguimiento = { estado: string | null; archivado: boolean };

const ESTADO_OPTIONS = [
  { value: "", label: "Sin estado" },
  { value: "enviado", label: "Enviado" },
  { value: "contactado", label: "Contactado" },
  { value: "entrevista", label: "Entrevista" },
  { value: "rechazado", label: "Rechazado" },
];

type Recency = "all" | "1d" | "3d" | "7d" | "14d" | "30d";

const RECENCY_OPTIONS: { value: Recency; label: string; days: number }[] = [
  { value: "1d",  label: "Hoy",              days: 1  },
  { value: "3d",  label: "Últimos 3 días",   days: 3  },
  { value: "7d",  label: "Última semana",    days: 7  },
  { value: "14d", label: "Últimas 2 semanas",days: 14 },
  { value: "30d", label: "Último mes",       days: 30 },
];

function formatDay(day: string): string {
  if (day === "Sin fecha") return day;
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  if (day === today) return "Hoy";
  if (day === yesterday) return "Ayer";
  return new Date(`${day}T00:00:00`).toLocaleDateString("es-CL", {
    day: "numeric", month: "long", year: "numeric",
  });
}

export default function HistorialOfertas() {
  const [allJobs, setAllJobs]               = useState<Job[]>([]);
  const [loading, setLoading]               = useState(true);
  const [search, setSearch]                 = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [recency, setRecency]               = useState<Recency>("all");
  const [fuenteFilter, setFuenteFilter]     = useState("");
  const [generadas, setGeneradas]           = useState<Set<string>>(new Set());
  const [seguimiento, setSeguimiento]       = useState<Record<string, Seguimiento>>({});
  const [mostrarArchivadas, setMostrarArchivadas] = useState(false);

  useEffect(() => { loadJobs(); loadGeneradas(); loadSeguimiento(); }, []);

  async function loadSeguimiento() {
    try {
      const res = await fetch(`${API_BASE}/api/seguimiento`);
      const data = await res.json();
      setSeguimiento(data ?? {});
    } catch {}
  }

  async function updateSeguimiento(jobId: string, patch: Partial<Seguimiento>) {
    try {
      const res = await fetch(`${API_BASE}/api/seguimiento/${jobId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (res.ok) setSeguimiento(s => ({ ...s, [jobId]: data.seguimiento }));
    } catch {}
  }

  async function loadJobs() {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/scraper/jobs`);
      const data = await res.json();
      setAllJobs(data);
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

  async function handleClear() {
    try {
      await fetch(`${API_BASE}/api/scraper/jobs`, { method: "DELETE" });
      setAllJobs([]);
    } catch {}
  }

  const cities = useMemo(() => {
    const set = new Set<string>();
    allJobs.forEach(j => {
      const city = j.ubicacion?.split(",")[0]?.trim();
      if (city && city !== "nan" && city !== "undefined") set.add(city);
    });
    return Array.from(set).sort();
  }, [allJobs]);

  const fuentes = useMemo(() => {
    const set = new Set<string>();
    allJobs.forEach(j => {
      if (j.fuente && j.fuente !== "nan") set.add(j.fuente);
    });
    return Array.from(set).sort();
  }, [allJobs]);

  const filteredJobs = useMemo(() => {
    let jobs = allJobs;

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      jobs = jobs.filter(j => j.titulo.toLowerCase().includes(q));
    }

    if (locationFilter) {
      jobs = jobs.filter(j =>
        j.ubicacion?.toLowerCase().includes(locationFilter.toLowerCase())
      );
    }

    if (recency !== "all") {
      const days = RECENCY_OPTIONS.find(o => o.value === recency)!.days;
      const cutoff = Date.now() - days * 86_400_000;
      jobs = jobs.filter(j => {
        const dateStr = j.fecha_publicacion ?? j.fecha_scrape;
        if (!dateStr) return true;
        return new Date(dateStr).getTime() >= cutoff;
      });
    }

    if (fuenteFilter) {
      jobs = jobs.filter(j => j.fuente === fuenteFilter);
    }

    if (!mostrarArchivadas) {
      jobs = jobs.filter(j => !seguimiento[j.id]?.archivado);
    }

    return jobs;
  }, [allJobs, search, locationFilter, recency, fuenteFilter, mostrarArchivadas, seguimiento]);

  const groupedJobs = useMemo(() => {
    const groups = new Map<string, Job[]>();
    for (const job of filteredJobs) {
      const day = job.fecha_scrape ? job.fecha_scrape.slice(0, 10) : "Sin fecha";
      if (!groups.has(day)) groups.set(day, []);
      groups.get(day)!.push(job);
    }
    return Array.from(groups.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredJobs]);

  const hasFilters = search.trim() !== "" || locationFilter !== "" || recency !== "all" || fuenteFilter !== "";

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-zinc-200">Historial de ofertas</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            {loading
              ? "Cargando..."
              : allJobs.length === 0
                ? "Sin ofertas guardadas"
                : hasFilters
                  ? `${filteredJobs.length} de ${allJobs.length} oferta(s)`
                  : `${allJobs.length} oferta(s) en total`}
          </p>
        </div>
        {!loading && allJobs.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setMostrarArchivadas(v => !v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                mostrarArchivadas
                  ? "bg-violet-600/20 text-violet-300 border border-violet-500/30"
                  : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800"
              }`}
            >
              {mostrarArchivadas ? "Ocultar archivadas" : "Mostrar archivadas"}
            </button>
            <button
              onClick={handleClear}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-500 hover:text-red-400 hover:bg-zinc-800 transition-colors"
            >
              Limpiar historial
            </button>
          </div>
        )}
      </div>

      {/* Filtros */}
      {allJobs.length > 0 && (
        <div className="flex gap-3 flex-wrap">
          <input
            type="text"
            placeholder="Buscar por título..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="flex-1 min-w-[180px] bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-zinc-600"
          />
          <select
            value={locationFilter}
            onChange={e => setLocationFilter(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-400 focus:outline-none focus:border-zinc-600"
          >
            <option value="">Todas las ciudades</option>
            {cities.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select
            value={recency}
            onChange={e => setRecency(e.target.value as Recency)}
            className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-400 focus:outline-none focus:border-zinc-600"
          >
            <option value="all">Cualquier fecha</option>
            {RECENCY_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          {fuentes.length > 1 && (
            <select
              value={fuenteFilter}
              onChange={e => setFuenteFilter(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-400 focus:outline-none focus:border-zinc-600"
            >
              <option value="">Todas las fuentes</option>
              {fuentes.map(f => <option key={f} value={f}>{f}</option>)}
            </select>
          )}
          {hasFilters && (
            <button
              onClick={() => { setSearch(""); setLocationFilter(""); setRecency("all"); setFuenteFilter(""); }}
              className="px-3 py-2 rounded-lg text-sm text-zinc-500 hover:text-zinc-300 transition-colors"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      )}

      {/* Lista, agrupada por fecha de scrape */}
      {loading ? null : filteredJobs.length > 0 ? (
        <div className="space-y-6">
          {groupedJobs.map(([day, jobs]) => (
            <div key={day} className="space-y-3">
              <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">
                {formatDay(day)} · {jobs.length}
              </h3>
              <div className="space-y-3">
                {jobs.map(job => (
                  <JobCard
                    key={job.id}
                    job={job}
                    generado={generadas.has(job.id)}
                    seguimiento={seguimiento[job.id] ?? { estado: null, archivado: false }}
                    onUpdate={(patch) => updateSeguimiento(job.id, patch)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : allJobs.length > 0 ? (
        <p className="text-sm text-zinc-500 text-center py-10">
          Sin resultados para los filtros aplicados.
        </p>
      ) : (
        <p className="text-sm text-zinc-500 text-center py-10">
          Todavía no hay ofertas guardadas.
        </p>
      )}
    </div>
  );
}

function JobCard({
  job, generado, seguimiento, onUpdate,
}: {
  job: Job;
  generado: boolean;
  seguimiento: Seguimiento;
  onUpdate: (patch: Partial<Seguimiento>) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className={`bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-2 ${seguimiento.archivado ? "opacity-50" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <a
              href={job.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium text-zinc-100 hover:text-violet-400 transition-colors line-clamp-1"
            >
              {job.titulo}
            </a>
            {job.fuente && job.fuente !== "nan" && (
              <span className={`shrink-0 text-[10px] px-1.5 py-0.5 rounded font-medium ${
                job.fuente === "linkedin"
                  ? "bg-blue-900/60 text-blue-300"
                  : "bg-zinc-700 text-zinc-300"
              }`}>
                {job.fuente}
              </span>
            )}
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
        </div>
        <button
          onClick={() => setExpanded(!expanded)}
          className="shrink-0 text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
        >
          {expanded ? "Menos" : "Ver más"}
        </button>
      </div>

      <div className="flex items-center gap-2 border-t border-zinc-800 pt-2">
        <select
          value={seguimiento.estado ?? ""}
          onChange={e => onUpdate({ estado: e.target.value || null })}
          className="bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1 text-xs text-zinc-300 focus:outline-none focus:border-zinc-500"
        >
          {ESTADO_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <button
          onClick={() => onUpdate({ archivado: !seguimiento.archivado })}
          className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
        >
          {seguimiento.archivado ? "Desarchivar" : "Archivar"}
        </button>
      </div>

      {expanded && job.descripcion && (
        <p className="text-xs text-zinc-400 leading-relaxed border-t border-zinc-800 pt-2 whitespace-pre-line line-clamp-6">
          {job.descripcion}
        </p>
      )}
    </div>
  );
}
