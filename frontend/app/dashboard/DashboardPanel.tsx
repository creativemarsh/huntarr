'use client'

import { useState, useEffect } from "react";
import { API_BASE } from "../lib/api";

type Resumen = {
  total_ofertas: number;
  ofertas_hoy: number;
  sin_scorear: number;
  score_alto: number;
  con_cv_generado: number;
  archivadas: number;
  por_estado: Record<string, number>;
};

const ESTADO_LABELS: Record<string, string> = {
  enviado: "Enviado",
  contactado: "Contactado",
  entrevista: "Entrevista",
  rechazado: "Rechazado",
};

function StatTile({ label, value, accent }: { label: string; value: number; accent?: string }) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
      <p className="text-xs text-zinc-500 uppercase tracking-widest">{label}</p>
      <p className={`text-3xl font-semibold mt-1.5 ${accent ?? "text-zinc-100"}`}>{value}</p>
    </div>
  );
}

export default function DashboardPanel({ initialResumen }: { initialResumen: Resumen | null }) {
  const [resumen, setResumen] = useState<Resumen | null>(initialResumen);
  const [loading, setLoading] = useState(!initialResumen);

  useEffect(() => {
    if (initialResumen) return;
    fetch(`${API_BASE}/api/dashboard/resumen`)
      .then(r => r.json())
      .then(setResumen)
      .catch(() => {})
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) {
    return <p className="text-sm text-zinc-500">Cargando...</p>;
  }

  if (!resumen) {
    return <p className="text-sm text-zinc-500">No se pudo cargar el resumen. Verifica que el backend esté corriendo.</p>;
  }

  const estados = Object.entries(resumen.por_estado);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <StatTile label="Ofertas totales" value={resumen.total_ofertas} />
        <StatTile label="Ofertas de hoy" value={resumen.ofertas_hoy} accent="text-violet-400" />
        <StatTile label="Sin calificar" value={resumen.sin_scorear} accent="text-amber-400" />
        <StatTile label="Score ≥ 80" value={resumen.score_alto} accent="text-emerald-400" />
        <StatTile label="Con CV generado" value={resumen.con_cv_generado} />
        <StatTile label="Archivadas" value={resumen.archivadas} />
      </div>

      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
        <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest mb-3">Seguimiento por estado</h2>
        {estados.length === 0 ? (
          <p className="text-sm text-zinc-600">Todavía no marcaste el estado de ninguna oferta.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {estados.map(([estado, count]) => (
              <span
                key={estado}
                className="px-3 py-1.5 rounded-lg text-sm bg-zinc-800 border border-zinc-700 text-zinc-200"
              >
                {ESTADO_LABELS[estado] ?? estado}: <span className="font-semibold">{count}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
