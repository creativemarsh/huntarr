'use client'

import Link from "next/link";
import { useEffect, useState, useCallback } from "react";
import { API_BASE } from "../lib/api";

export const CONFIG_UPDATED_EVENT = "huntarr:config-updated";

type Config = {
  proveedor: string;
  api_key_set: boolean;
  modelo_filtro: string;
  modelo_escritura: string;
};

const PROVIDER_LABEL: Record<string, string> = {
  ollama: "Ollama",
  openrouter: "OpenRouter",
};

const PROVIDER_ICON: Record<string, string> = {
  ollama: "🖥️",
  openrouter: "☁️",
};

export default function ProviderStatus() {
  const [config, setConfig]   = useState<Config | null>(null);
  const [offline, setOffline] = useState(false);
  const [switching, setSwitching] = useState(false);

  const load = useCallback(() => {
    fetch(`${API_BASE}/api/config`, { cache: "no-store" })
      .then(res => { if (!res.ok) throw new Error(); return res.json(); })
      .then(data => { setConfig(data); setOffline(false); })
      .catch(() => setOffline(true));
  }, []);

  useEffect(() => {
    load();
    window.addEventListener(CONFIG_UPDATED_EVENT, load);
    window.addEventListener("focus", load);
    return () => {
      window.removeEventListener(CONFIG_UPDATED_EVENT, load);
      window.removeEventListener("focus", load);
    };
  }, [load]);

  async function switchProvider(proveedor: string) {
    if (!config || config.proveedor === proveedor || switching) return;
    setSwitching(true);
    const previous = config;
    setConfig({ ...config, proveedor });
    try {
      const res = await fetch(`${API_BASE}/api/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proveedor }),
      });
      if (!res.ok) throw new Error();
      window.dispatchEvent(new Event(CONFIG_UPDATED_EVENT));
    } catch {
      setConfig(previous);
    } finally {
      setSwitching(false);
    }
  }

  if (offline) {
    return (
      <div className="px-3 py-2 rounded-lg bg-zinc-800/50 text-xs text-zinc-600">
        Backend offline
      </div>
    );
  }

  if (!config) {
    return <div className="px-3 py-2 text-xs text-zinc-600">Cargando…</div>;
  }

  const needsKey = config.proveedor === "openrouter" && !config.api_key_set;
  const sameModel = config.modelo_filtro === config.modelo_escritura;

  return (
    <div className="space-y-2">
      <div className="flex gap-1">
        {(["ollama", "openrouter"] as const).map((p) => (
          <button
            key={p}
            onClick={() => switchProvider(p)}
            disabled={switching}
            title={`Usar ${PROVIDER_LABEL[p]}`}
            className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors disabled:opacity-50 ${
              config.proveedor === p
                ? "bg-violet-600 text-white"
                : "bg-zinc-800 text-zinc-500 hover:bg-zinc-700 hover:text-zinc-300"
            }`}
          >
            {PROVIDER_ICON[p]} {PROVIDER_LABEL[p]}
          </button>
        ))}
      </div>

      <div className="px-1">
        <p className="text-xs text-zinc-500">
          Usando <span className="text-zinc-300 font-medium">{PROVIDER_LABEL[config.proveedor] ?? config.proveedor}</span>
        </p>
        {sameModel ? (
          <p className="text-xs font-mono text-zinc-600 truncate" title={config.modelo_filtro}>
            {config.modelo_filtro}
          </p>
        ) : (
          <>
            <p className="text-xs font-mono text-zinc-600 truncate" title={config.modelo_filtro}>
              filtro: {config.modelo_filtro}
            </p>
            <p className="text-xs font-mono text-zinc-600 truncate" title={config.modelo_escritura}>
              escritura: {config.modelo_escritura}
            </p>
          </>
        )}
        {needsKey && (
          <Link
            href="/configuracion"
            className="inline-flex items-center gap-1 text-xs text-amber-400 hover:text-amber-300 transition-colors mt-1"
          >
            ⚠️ Falta API key — configurar
          </Link>
        )}
      </div>
    </div>
  );
}
