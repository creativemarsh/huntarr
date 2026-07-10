import DashboardPanel from "./DashboardPanel";
import { API_BASE } from "../lib/api";

async function getResumen() {
  try {
    const res = await fetch(`${API_BASE}/api/dashboard/resumen`, { cache: "no-store" });
    if (!res.ok) return null;
    return res.json();
  } catch { return null; }
}

export default async function DashboardPage() {
  const resumen = await getResumen();

  return (
    <div className="max-w-4xl mx-auto px-6 py-10 space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-zinc-100">Dashboard</h1>
        <p className="text-zinc-400 mt-1 text-sm">Resumen rápido de tu búsqueda de empleo.</p>
      </div>
      <DashboardPanel initialResumen={resumen} />
    </div>
  );
}
