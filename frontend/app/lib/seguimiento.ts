import { API_BASE } from "./api";

export type Seguimiento = { estado: string | null; archivado: boolean };

export const ESTADO_OPTIONS = [
  { value: "", label: "Sin estado" },
  { value: "enviado", label: "Enviado" },
  { value: "contactado", label: "Contactado" },
  { value: "entrevista", label: "Entrevista" },
  { value: "rechazado", label: "Rechazado" },
];

export async function fetchSeguimiento(): Promise<Record<string, Seguimiento>> {
  const res = await fetch(`${API_BASE}/api/seguimiento`);
  return res.json();
}

export async function postSeguimiento(jobId: string, patch: Partial<Seguimiento>): Promise<Seguimiento> {
  const res = await fetch(`${API_BASE}/api/seguimiento/${jobId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  const data = await res.json();
  return data.seguimiento;
}
