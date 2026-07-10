'use client'

import { useState, useEffect } from "react";
import { CONFIG_UPDATED_EVENT } from "../components/ProviderStatus";
import { API_BASE } from "../lib/api";

type Config = {
  proveedor: string;
  api_key_set: boolean;
  api_key_preview: string | null;
  modelo_filtro: string;
  modelo_escritura: string;
  ollama_base_url: string;
  criterio_ia_enabled: boolean;
  orden_secciones: string[];
};

const SECCION_LABELS: Record<string, string> = {
  resumen: "Quién soy (resumen)",
  skills: "Habilidades técnicas",
  proyectos: "Proyectos",
  experiencia: "Experiencia laboral",
  educacion: "Educación y certificaciones",
};

const DEFAULT_ORDEN_SECCIONES = ["resumen", "skills", "proyectos", "experiencia", "educacion"];

const DEFAULT_MODELS = {
  ollama:     { filtro: "deepseek-r1:8b", escritura: "phi3.5" },
  openrouter: { filtro: "openrouter/auto", escritura: "openrouter/auto" },
};

function ModelSelect({
  value,
  onChange,
  models,
  loading,
}: {
  value: string;
  onChange: (v: string) => void;
  models: string[];
  loading: boolean;
}) {
  return (
    <div className="relative">
      <select
        value={models.includes(value) ? value : "__custom__"}
        onChange={(e) => {
          if (e.target.value !== "__custom__") onChange(e.target.value);
        }}
        disabled={loading}
        className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 font-mono appearance-none focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500/30 transition-colors disabled:opacity-50"
      >
        {loading && <option value="__custom__">Cargando modelos...</option>}
        {!loading && models.length === 0 && (
          <option value="__custom__">Sin modelos instalados</option>
        )}
        {models.map((m) => (
          <option key={m} value={m}>{m}</option>
        ))}
        {!loading && models.length > 0 && !models.includes(value) && (
          <option value="__custom__">{value} (custom)</option>
        )}
      </select>
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 text-xs">▼</span>
    </div>
  );
}

export default function ConfigForm({ initialConfig }: { initialConfig: Config | null }) {
  const [proveedor,       setProveedor]       = useState(initialConfig?.proveedor        ?? "ollama");
  const [apiKey,          setApiKey]          = useState("");
  const [showKey,         setShowKey]         = useState(false);
  const [apiKeySaved,     setApiKeySaved]     = useState(initialConfig?.api_key_set      ?? false);
  const [apiKeyPreview,   setApiKeyPreview]   = useState(initialConfig?.api_key_preview  ?? null as string | null);
  const [modeloFiltro,    setModeloFiltro]    = useState(initialConfig?.modelo_filtro    ?? DEFAULT_MODELS.ollama.filtro);
  const [modeloEscritura, setModeloEscritura] = useState(initialConfig?.modelo_escritura ?? DEFAULT_MODELS.ollama.escritura);
  const [ollamaUrl,       setOllamaUrl]       = useState(initialConfig?.ollama_base_url  ?? "http://localhost:11434");
  const [ollamaModels,    setOllamaModels]    = useState<string[]>([]);
  const [loadingModels,   setLoadingModels]   = useState(false);
  const [criterioIa,      setCriterioIa]      = useState(initialConfig?.criterio_ia_enabled ?? false);
  const [ordenSecciones,  setOrdenSecciones]  = useState<string[]>(initialConfig?.orden_secciones ?? DEFAULT_ORDEN_SECCIONES);
  const [saving,          setSaving]          = useState(false);
  const [saveResult,      setSaveResult]      = useState<"ok" | "error" | null>(null);
  const [testing,         setTesting]         = useState(false);
  const [testResult,      setTestResult]      = useState<{ ok: boolean; message: string } | null>(null);

  const backendOffline = initialConfig === null;

  useEffect(() => {
    if (proveedor === "ollama") fetchOllamaModels();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proveedor, ollamaUrl]);

  async function fetchOllamaModels() {
    setLoadingModels(true);
    try {
      const res = await fetch(`${API_BASE}/api/providers/ollama/models`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      setOllamaModels(data.models);
    } catch {
      setOllamaModels([]);
    } finally {
      setLoadingModels(false);
    }
  }

  function moveSeccion(index: number, direction: -1 | 1) {
    setOrdenSecciones((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function handleProveedorChange(p: string) {
    setProveedor(p);
    const d = DEFAULT_MODELS[p as keyof typeof DEFAULT_MODELS];
    setModeloFiltro(d.filtro);
    setModeloEscritura(d.escritura);
    setTestResult(null);
  }

  async function handleSave() {
    setSaving(true);
    setSaveResult(null);
    try {
      const body: Record<string, string | boolean | string[]> = {
        proveedor,
        modelo_filtro: modeloFiltro,
        modelo_escritura: modeloEscritura,
        ollama_base_url: ollamaUrl,
        criterio_ia_enabled: criterioIa,
        orden_secciones: ordenSecciones,
      };
      if (apiKey) body.api_key = apiKey;

      const res = await fetch(`${API_BASE}/api/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error();

      setSaveResult("ok");
      if (apiKey) {
        setApiKeySaved(true);
        setApiKeyPreview(`${apiKey.slice(0, 8)}...`);
        setApiKey("");
      }
      window.dispatchEvent(new Event(CONFIG_UPDATED_EVENT));
    } catch {
      setSaveResult("error");
    } finally {
      setSaving(false);
      setTimeout(() => setSaveResult(null), 3000);
    }
  }

  async function handleTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const testBody: Record<string, string> = { proveedor };
      if (proveedor === "openrouter" && apiKey) testBody.api_key = apiKey;
      if (proveedor === "ollama") testBody.ollama_base_url = ollamaUrl;
      const res = await fetch(`${API_BASE}/api/config/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(testBody),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail ?? "Error desconocido");
      setTestResult({ ok: true, message: `Conexión exitosa — "${data.response}"` });
    } catch (e) {
      setTestResult({ ok: false, message: e instanceof Error ? e.message : "No se pudo conectar" });
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="space-y-5">

      {backendOffline && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3 text-amber-400 text-sm">
          ⚠️ Backend offline — inícialo con{" "}
          <code className="font-mono bg-amber-500/10 px-1.5 py-0.5 rounded text-amber-300">
            uvicorn api.main:app --reload
          </code>
        </div>
      )}

      {/* Proveedor */}
      <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
        <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest">Proveedor</h2>
        <div className="flex gap-2">
          {(["ollama", "openrouter"] as const).map((p) => (
            <button
              key={p}
              onClick={() => handleProveedorChange(p)}
              className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium transition-all ${
                proveedor === p
                  ? "bg-violet-600 text-white shadow-lg shadow-violet-500/20"
                  : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700 hover:text-zinc-200"
              }`}
            >
              {p === "ollama" ? "🖥️  Ollama (local)" : "☁️  OpenRouter (nube)"}
            </button>
          ))}
        </div>
        <p className="text-xs text-zinc-500">
          {proveedor === "ollama"
            ? "Corre los modelos en tu máquina. Requiere Ollama instalado y corriendo."
            : "Usa modelos en la nube a través de OpenRouter. Requiere API key."}
        </p>
      </section>

      {/* API Key / URL */}
      {proveedor === "openrouter" ? (
        <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
          <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest">API Key</h2>
          {apiKeySaved && (
            <div className="flex items-center gap-2 text-emerald-400 text-sm bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">
              <span>✓</span>
              <span>Key guardada</span>
            </div>
          )}
          <div className="relative">
            <input
              type={showKey ? "text" : "password"}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={apiKeySaved ? "Nueva key para reemplazar la actual..." : "sk-or-..."}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 pr-16 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500/30 transition-colors"
            />
            <button
              type="button"
              onClick={() => setShowKey(!showKey)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
            >
              {showKey ? "Ocultar" : "Ver"}
            </button>
          </div>
        </section>
      ) : (
        <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
          <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest">Ollama</h2>
          <div>
            <label className="text-xs text-zinc-500 block mb-1.5">URL base</label>
            <input
              type="text"
              value={ollamaUrl}
              onChange={(e) => setOllamaUrl(e.target.value)}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 font-mono focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500/30 transition-colors"
            />
          </div>
        </section>
      )}

      {/* Modelos */}
      <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest">Modelos</h2>
          {proveedor === "ollama" && (
            <button
              onClick={fetchOllamaModels}
              disabled={loadingModels}
              className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-zinc-400 hover:text-zinc-200 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span className={loadingModels ? "animate-spin" : ""}>↻</span>
              {loadingModels ? "Cargando..." : "Refrescar"}
            </button>
          )}
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-xs text-zinc-500 block mb-1.5">
              Filtro / Scoring
              <span className="text-zinc-600 ml-2">evalúa y puntúa cada oferta</span>
            </label>
            {proveedor === "ollama" ? (
              <ModelSelect
                value={modeloFiltro}
                onChange={setModeloFiltro}
                models={ollamaModels}
                loading={loadingModels}
              />
            ) : (
              <input
                type="text"
                value={modeloFiltro}
                onChange={(e) => setModeloFiltro(e.target.value)}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 font-mono focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500/30 transition-colors"
              />
            )}
          </div>
          <div>
            <label className="text-xs text-zinc-500 block mb-1.5">
              Escritura
              <span className="text-zinc-600 ml-2">genera CV adaptado y carta de presentación</span>
            </label>
            {proveedor === "ollama" ? (
              <ModelSelect
                value={modeloEscritura}
                onChange={setModeloEscritura}
                models={ollamaModels}
                loading={loadingModels}
              />
            ) : (
              <input
                type="text"
                value={modeloEscritura}
                onChange={(e) => setModeloEscritura(e.target.value)}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 font-mono focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500/30 transition-colors"
              />
            )}
          </div>
        </div>
      </section>

      {/* Comportamiento IA */}
      <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3">
        <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest">Comportamiento IA</h2>
        <button
          type="button"
          onClick={() => setCriterioIa(!criterioIa)}
          className={`w-full flex items-center justify-between px-4 py-3 rounded-lg border transition-all ${
            criterioIa
              ? "bg-violet-600/10 border-violet-500/30 text-violet-300"
              : "bg-zinc-800 border-zinc-700 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
          }`}
        >
          <div className="text-left">
            <p className="text-sm font-medium">Criterio propio de la IA</p>
            <p className="text-xs mt-0.5 opacity-70">
              La IA agrega su propia opinión: alineación de carrera, red flags y valor de transición
            </p>
          </div>
          <div className={`shrink-0 w-9 h-5 rounded-full transition-colors relative ml-4 ${criterioIa ? "bg-violet-500" : "bg-zinc-600"}`}>
            <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${criterioIa ? "translate-x-4" : "translate-x-0.5"}`} />
          </div>
        </button>
        {criterioIa && (
          <p className="text-xs text-zinc-500 px-1">
            Usa más tokens por oferta. Con modelos pequeños (&lt;7B) el criterio puede ser genérico.
          </p>
        )}
      </section>

      {/* Orden del CV */}
      <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3">
        <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest">Orden del CV</h2>
        <p className="text-xs text-zinc-500">
          Orden en que aparecen las secciones del CV generado (después del nombre y datos de contacto).
        </p>
        <div className="space-y-1.5">
          {ordenSecciones.map((seccion, i) => (
            <div
              key={seccion}
              className="flex items-center justify-between px-3 py-2 rounded-lg bg-zinc-800 border border-zinc-700"
            >
              <span className="text-sm text-zinc-200">{i + 1}. {SECCION_LABELS[seccion] ?? seccion}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => moveSeccion(i, -1)}
                  disabled={i === 0}
                  className="w-7 h-7 flex items-center justify-center rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => moveSeccion(i, 1)}
                  disabled={i === ordenSecciones.length - 1}
                  className="w-7 h-7 flex items-center justify-center rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  ↓
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Acciones */}
      <div className="flex items-center gap-3 pt-1">
        <button
          onClick={handleSave}
          disabled={saving}
          className="px-5 py-2.5 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors"
        >
          {saving ? "Guardando..." : "Guardar configuración"}
        </button>
        <button
          onClick={handleTest}
          disabled={testing}
          className="px-5 py-2.5 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed text-zinc-100 text-sm font-medium rounded-lg border border-zinc-700 transition-colors"
        >
          {testing ? "Probando..." : "Probar conexión"}
        </button>

        {saveResult === "ok" && (
          <span className="text-emerald-400 text-sm">✓ Guardado</span>
        )}
        {saveResult === "error" && (
          <span className="text-red-400 text-sm">✗ Error al guardar</span>
        )}
      </div>

      {testResult && (
        <div className={`rounded-xl px-4 py-3 text-sm border ${
          testResult.ok
            ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
            : "bg-red-500/10 border-red-500/20 text-red-400"
        }`}>
          {testResult.ok ? "✓ " : "✗ "}{testResult.message}
        </div>
      )}

    </div>
  );
}
