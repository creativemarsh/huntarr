'use client'

import { useState } from "react";
import { API_BASE } from "../lib/api";

type ScrapedJob = {
  job_url: string;
  title: string;
  company: string;
  location: string;
  description: string;
  date_posted: string | null;
  is_remote: boolean;
  min_amount: number | null;
  max_amount: number | null;
  site: string;
};

type RequestLog = {
  source: string;
  url: string;
  status: number | null;
  elapsed_ms: number;
  raw_count: number;
  kept_count: number;
};

type DebugResponse = {
  jobs: ScrapedJob[];
  requests: RequestLog[];
  error: string | null;
};

const SOURCES = [
  { value: "jobspy", label: "jobspy (Indeed + LinkedIn)" },
  { value: "getonboard", label: "GetOnBoard" },
  { value: "firstjob", label: "FirstJob" },
  { value: "google_jobs", label: "Google Jobs (no activo en el pipeline)" },
];

export default function ScraperDebugPanel() {
  const [source, setSource] = useState("getonboard");
  const [term, setTerm] = useState("data engineer");
  const [ubicacion, setUbicacion] = useState("Chile");
  const [results, setResults] = useState(10);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<DebugResponse | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  async function handleRun() {
    setLoading(true);
    setFetchError(null);
    setData(null);
    try {
      const res = await fetch(`${API_BASE}/api/scraper/debug`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, term, ubicacion, results }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail ?? "Error al correr el scraper");
      setData(json);
    } catch (e) {
      setFetchError(e instanceof Error ? e.message : "Error al correr el scraper");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <label className="text-xs text-zinc-400 space-y-1">
            Fuente
            <select
              value={source}
              onChange={e => setSource(e.target.value)}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1.5 text-sm text-zinc-200"
            >
              {SOURCES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
          <label className="text-xs text-zinc-400 space-y-1">
            Término
            <input
              value={term}
              onChange={e => setTerm(e.target.value)}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1.5 text-sm text-zinc-200"
            />
          </label>
          <label className="text-xs text-zinc-400 space-y-1">
            Ubicación
            <input
              value={ubicacion}
              onChange={e => setUbicacion(e.target.value)}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1.5 text-sm text-zinc-200"
            />
          </label>
          <label className="text-xs text-zinc-400 space-y-1">
            Resultados
            <input
              type="number"
              min={1}
              value={results}
              onChange={e => setResults(Number(e.target.value))}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1.5 text-sm text-zinc-200"
            />
          </label>
        </div>
        <button
          onClick={handleRun}
          disabled={loading || !term.trim()}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            loading || !term.trim()
              ? "bg-zinc-700 text-zinc-400 cursor-not-allowed"
              : "bg-violet-600 hover:bg-violet-500 text-white"
          }`}
        >
          {loading ? "Probando..." : "Probar"}
        </button>
        {fetchError && <p className="text-xs text-red-400">✗ {fetchError}</p>}
      </div>

      {data?.error && (
        <div className="bg-zinc-900 border border-red-900/50 rounded-xl p-5">
          <p className="text-xs text-red-400">✗ {data.error}</p>
        </div>
      )}

      {data && data.requests.length > 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-zinc-200">Requests realizados</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-zinc-500 border-b border-zinc-800">
                  <th className="py-1.5 pr-3 font-medium">Fuente</th>
                  <th className="py-1.5 pr-3 font-medium">URL consultada</th>
                  <th className="py-1.5 pr-3 font-medium">Status</th>
                  <th className="py-1.5 pr-3 font-medium">Tiempo</th>
                  <th className="py-1.5 pr-3 font-medium">Crudo → filtrado</th>
                </tr>
              </thead>
              <tbody>
                {data.requests.map((r, i) => (
                  <tr key={i} className="border-b border-zinc-800/60 last:border-0">
                    <td className="py-1.5 pr-3 text-zinc-300">{r.source}</td>
                    <td className="py-1.5 pr-3 text-zinc-400 font-mono max-w-md truncate" title={r.url}>
                      {r.url}
                    </td>
                    <td className="py-1.5 pr-3">
                      <span className={r.status && r.status < 400 ? "text-emerald-400" : "text-red-400"}>
                        {r.status ?? "—"}
                      </span>
                    </td>
                    <td className="py-1.5 pr-3 text-zinc-400">{r.elapsed_ms.toFixed(0)}ms</td>
                    <td className="py-1.5 pr-3 text-zinc-400">{r.raw_count} → {r.kept_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {data && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-zinc-200">
            Ofertas encontradas ({data.jobs.length})
          </h2>
          {data.jobs.length === 0 ? (
            <p className="text-xs text-zinc-500">Sin resultados.</p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {data.jobs.map((job, i) => (
                <div key={i} className="flex items-start gap-3 py-2 border-t border-zinc-800 first:border-0">
                  <div className="min-w-0 flex-1">
                    <a
                      href={job.job_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-medium text-zinc-200 hover:text-violet-400 transition-colors line-clamp-1"
                    >
                      {job.title || "(sin título)"}
                    </a>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      {job.company}
                      {job.location && <span> · {job.location}</span>}
                      {job.is_remote && <span className="text-emerald-600 ml-1">· Remoto</span>}
                    </p>
                    <p className="text-[11px] text-zinc-600 font-mono mt-0.5 truncate">{job.job_url}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
