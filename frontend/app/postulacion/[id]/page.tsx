import Link from "next/link";
import PostulacionPanel from "./PostulacionPanel";
import { API_BASE } from "../../lib/api";

type OfertaSummary = {
  id: string;
  titulo: string;
  empresa: string;
  url: string;
};

async function getOferta(id: string): Promise<OfertaSummary | null> {
  try {
    const res = await fetch(`${API_BASE}/api/scraper/jobs`, { cache: "no-store" });
    if (!res.ok) return null;
    const jobs: Array<{ id: string; titulo: string; empresa: string; url: string }> = await res.json();
    const job = jobs.find((j) => j.id === id);
    if (!job) return null;
    return { id: job.id, titulo: job.titulo, empresa: job.empresa, url: job.url };
  } catch {
    return null;
  }
}

async function getDocumento(id: string) {
  try {
    const res = await fetch(`${API_BASE}/api/documentos/${id}`, { cache: "no-store" });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export default async function PostulacionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [oferta, initialDoc] = await Promise.all([getOferta(id), getDocumento(id)]);

  return (
    <div className="max-w-3xl mx-auto px-6 py-10">
      <div className="mb-8">
        <Link href="/ia" className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors">
          ← Volver a IA
        </Link>
        <h1 className="text-2xl font-bold text-zinc-100 mt-2">
          {oferta ? `${oferta.titulo}` : "Postulación"}
        </h1>
        {oferta && (
          <p className="text-zinc-400 mt-1 text-sm">
            {oferta.empresa}
            {oferta.url && (
              <>
                {" · "}
                <a href={oferta.url} target="_blank" rel="noopener noreferrer" className="hover:text-violet-400 transition-colors">
                  Ver oferta original
                </a>
              </>
            )}
          </p>
        )}
      </div>

      {oferta ? (
        <PostulacionPanel ofertaId={id} initialDoc={initialDoc} />
      ) : (
        <p className="text-sm text-red-400">
          No se encontró esta oferta. Puede que se haya limpiado el historial de ofertas.
        </p>
      )}
    </div>
  );
}
