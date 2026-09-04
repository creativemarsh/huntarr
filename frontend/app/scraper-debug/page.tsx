import ScraperDebugPanel from "./ScraperDebugPanel";

export default function ScraperDebugPage() {
  return (
    <div className="max-w-4xl mx-auto px-6 py-10 space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-zinc-100">Debug scrapers</h1>
        <p className="text-zinc-400 mt-1 text-sm">
          Probá una fuente por separado: URL exacta consultada, resultados crudos vs. filtrados, y links de las ofertas.
        </p>
      </div>
      <ScraperDebugPanel />
    </div>
  );
}
