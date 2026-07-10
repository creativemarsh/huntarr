'use client'

import { useState } from "react";
import { API_BASE } from "../lib/api";

export type ExperienciaItem = {
  empresa: string;
  cargo: string;
  ubicacion: string;
  fecha_inicio: string;
  fecha_fin: string;
  bullets: string[];
};

export type EducacionItem = {
  institucion: string;
  titulo: string;
  ubicacion: string;
  fecha_inicio: string;
  fecha_fin: string;
  detalle: string;
};

export type ProyectoItem = {
  nombre: string;
  fecha: string;
  bullets: string[];
};

export type StructuredProfile = {
  email: string;
  telefono: string;
  linkedin: string;
  github: string;
  experiencia: ExperienciaItem[];
  educacion_detallada: EducacionItem[];
  proyectos: ProyectoItem[];
};

async function patchProfile(body: Record<string, unknown>) {
  const res = await fetch(`${API_BASE}/api/cv/profile`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail ?? "Error al guardar");
  return data.profile;
}

export default function StructuredSections<T extends StructuredProfile>({
  profile,
  onSave,
}: {
  profile: T;
  onSave: (p: T) => void;
}) {
  return (
    <>
      <ContactoSection profile={profile} onSave={onSave} />
      <ExperienciaSection items={profile.experiencia} onSave={onSave} />
      <EducacionDetalladaSection items={profile.educacion_detallada} onSave={onSave} />
      <ProyectosSection items={profile.proyectos} onSave={onSave} />
    </>
  );
}

function TextInput({
  label, value, onChange, placeholder,
}: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div>
      <p className="text-xs text-zinc-500 mb-1">{label}</p>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-zinc-500"
      />
    </div>
  );
}

function BulletsArea({
  label, value, onChange,
}: { label: string; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div>
      <p className="text-xs text-zinc-500 mb-1">{label}</p>
      <textarea
        value={value.join("\n")}
        onChange={(e) => onChange(e.target.value.split("\n"))}
        rows={3}
        className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-zinc-500 resize-none"
      />
    </div>
  );
}

function cleanBullets(bullets: string[]): string[] {
  return bullets.map((b) => b.trim()).filter(Boolean);
}

function SectionHeader({
  title, editing, onEdit, onCancel, onSave, saving,
}: { title: string; editing: boolean; onEdit: () => void; onCancel: () => void; onSave: () => void; saving: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="text-xs font-semibold text-zinc-400 uppercase tracking-widest">{title}</h2>
      {editing ? (
        <div className="flex gap-2">
          <button onClick={onCancel} className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors">Cancelar</button>
          <button
            onClick={onSave}
            disabled={saving}
            className="px-3 py-1 rounded-lg text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white disabled:opacity-50 transition-colors"
          >
            {saving ? "Guardando..." : "Guardar"}
          </button>
        </div>
      ) : (
        <button onClick={onEdit} className="text-xs text-zinc-500 hover:text-violet-400 transition-colors">Editar</button>
      )}
    </div>
  );
}

function ContactoSection<T extends StructuredProfile>({ profile, onSave }: { profile: T; onSave: (p: T) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ email: profile.email, telefono: profile.telefono, linkedin: profile.linkedin, github: profile.github });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function startEdit() {
    setDraft({ email: profile.email, telefono: profile.telefono, linkedin: profile.linkedin, github: profile.github });
    setEditing(true);
    setError(null);
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const updated = await patchProfile(draft);
      onSave(updated);
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3">
      <SectionHeader title="Contacto" editing={editing} onEdit={startEdit} onCancel={() => setEditing(false)} onSave={handleSave} saving={saving} />

      {!editing ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div><p className="text-xs text-zinc-500 mb-1">Email</p><p className="text-sm text-zinc-200">{profile.email || "—"}</p></div>
          <div><p className="text-xs text-zinc-500 mb-1">Teléfono</p><p className="text-sm text-zinc-200">{profile.telefono || "—"}</p></div>
          <div><p className="text-xs text-zinc-500 mb-1">LinkedIn</p><p className="text-sm text-zinc-200">{profile.linkedin || "—"}</p></div>
          <div><p className="text-xs text-zinc-500 mb-1">GitHub</p><p className="text-sm text-zinc-200">{profile.github || "—"}</p></div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <TextInput label="Email" value={draft.email} onChange={(v) => setDraft((d) => ({ ...d, email: v }))} />
          <TextInput label="Teléfono" value={draft.telefono} onChange={(v) => setDraft((d) => ({ ...d, telefono: v }))} />
          <TextInput label="LinkedIn / portafolio" value={draft.linkedin} onChange={(v) => setDraft((d) => ({ ...d, linkedin: v }))} />
          <TextInput label="GitHub" value={draft.github} onChange={(v) => setDraft((d) => ({ ...d, github: v }))} />
        </div>
      )}
      {error && <p className="text-xs text-red-400">{error}</p>}
    </section>
  );
}

function emptyExperiencia(): ExperienciaItem {
  return { empresa: "", cargo: "", ubicacion: "", fecha_inicio: "", fecha_fin: "", bullets: [] };
}

function ExperienciaSection<T extends StructuredProfile>({ items, onSave }: { items: ExperienciaItem[]; onSave: (p: T) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ExperienciaItem[]>(items);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function startEdit() {
    setDraft(items.length ? items : [emptyExperiencia()]);
    setEditing(true);
    setError(null);
  }

  function updateEntry(i: number, patch: Partial<ExperienciaItem>) {
    setDraft((d) => d.map((e, idx) => (idx === i ? { ...e, ...patch } : e)));
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const cleaned = draft
        .filter((e) => e.empresa.trim() || e.cargo.trim())
        .map((e) => ({ ...e, bullets: cleanBullets(e.bullets) }));
      const updated = await patchProfile({ experiencia: cleaned });
      onSave(updated);
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3">
      <SectionHeader title="Experiencia" editing={editing} onEdit={startEdit} onCancel={() => setEditing(false)} onSave={handleSave} saving={saving} />

      {!editing ? (
        items.length === 0 ? (
          <p className="text-sm text-zinc-600">Sin experiencia registrada. Necesaria para generar CV y carta por oferta.</p>
        ) : (
          <div className="space-y-3">
            {items.map((exp, i) => (
              <div key={i} className="border-t border-zinc-800 pt-3 first:border-t-0 first:pt-0">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-medium text-zinc-200">{exp.cargo || "(sin cargo)"} · {exp.empresa || "(sin empresa)"}</p>
                  <p className="text-xs text-zinc-500 shrink-0">{exp.fecha_inicio} – {exp.fecha_fin || "Actualidad"}</p>
                </div>
                {exp.ubicacion && <p className="text-xs text-zinc-600">{exp.ubicacion}</p>}
                {exp.bullets.length > 0 && (
                  <ul className="mt-1 text-xs text-zinc-400 list-disc list-inside space-y-0.5">
                    {exp.bullets.map((b, bi) => <li key={bi}>{b}</li>)}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-4">
          {draft.map((exp, i) => (
            <div key={i} className="border border-zinc-800 rounded-lg p-3 space-y-2">
              <div className="flex justify-end">
                <button onClick={() => setDraft((d) => d.filter((_, idx) => idx !== i))} className="text-xs text-zinc-600 hover:text-red-400 transition-colors">
                  Eliminar
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <TextInput label="Empresa" value={exp.empresa} onChange={(v) => updateEntry(i, { empresa: v })} />
                <TextInput label="Cargo" value={exp.cargo} onChange={(v) => updateEntry(i, { cargo: v })} />
                <TextInput label="Ubicación" value={exp.ubicacion} onChange={(v) => updateEntry(i, { ubicacion: v })} />
                <div className="grid grid-cols-2 gap-2">
                  <TextInput label="Desde" value={exp.fecha_inicio} onChange={(v) => updateEntry(i, { fecha_inicio: v })} />
                  <TextInput label="Hasta" value={exp.fecha_fin} onChange={(v) => updateEntry(i, { fecha_fin: v })} placeholder="Actualidad" />
                </div>
              </div>
              <BulletsArea label="Logros (uno por línea)" value={exp.bullets} onChange={(b) => updateEntry(i, { bullets: b })} />
            </div>
          ))}
          <button
            onClick={() => setDraft((d) => [...d, emptyExperiencia()])}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-300 transition-colors"
          >
            + Agregar experiencia
          </button>
        </div>
      )}
      {error && <p className="text-xs text-red-400">{error}</p>}
    </section>
  );
}

function emptyEducacion(): EducacionItem {
  return { institucion: "", titulo: "", ubicacion: "", fecha_inicio: "", fecha_fin: "", detalle: "" };
}

function EducacionDetalladaSection<T extends StructuredProfile>({ items, onSave }: { items: EducacionItem[]; onSave: (p: T) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<EducacionItem[]>(items);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function startEdit() {
    setDraft(items.length ? items : [emptyEducacion()]);
    setEditing(true);
    setError(null);
  }

  function updateEntry(i: number, patch: Partial<EducacionItem>) {
    setDraft((d) => d.map((e, idx) => (idx === i ? { ...e, ...patch } : e)));
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const cleaned = draft.filter((e) => e.institucion.trim() || e.titulo.trim());
      const updated = await patchProfile({ educacion_detallada: cleaned });
      onSave(updated);
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3">
      <SectionHeader title="Educación detallada" editing={editing} onEdit={startEdit} onCancel={() => setEditing(false)} onSave={handleSave} saving={saving} />

      {!editing ? (
        items.length === 0 ? (
          <p className="text-sm text-zinc-600">Sin educación detallada registrada.</p>
        ) : (
          <div className="space-y-3">
            {items.map((edu, i) => (
              <div key={i} className="border-t border-zinc-800 pt-3 first:border-t-0 first:pt-0">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-medium text-zinc-200">{edu.titulo || "(sin título)"} · {edu.institucion || "(sin institución)"}</p>
                  <p className="text-xs text-zinc-500 shrink-0">{edu.fecha_inicio} – {edu.fecha_fin || "Actualidad"}</p>
                </div>
                {edu.detalle && <p className="text-xs text-zinc-500 mt-0.5">{edu.detalle}</p>}
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-4">
          {draft.map((edu, i) => (
            <div key={i} className="border border-zinc-800 rounded-lg p-3 space-y-2">
              <div className="flex justify-end">
                <button onClick={() => setDraft((d) => d.filter((_, idx) => idx !== i))} className="text-xs text-zinc-600 hover:text-red-400 transition-colors">
                  Eliminar
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <TextInput label="Institución" value={edu.institucion} onChange={(v) => updateEntry(i, { institucion: v })} />
                <TextInput label="Título" value={edu.titulo} onChange={(v) => updateEntry(i, { titulo: v })} />
                <TextInput label="Ubicación" value={edu.ubicacion} onChange={(v) => updateEntry(i, { ubicacion: v })} />
                <div className="grid grid-cols-2 gap-2">
                  <TextInput label="Desde" value={edu.fecha_inicio} onChange={(v) => updateEntry(i, { fecha_inicio: v })} />
                  <TextInput label="Hasta" value={edu.fecha_fin} onChange={(v) => updateEntry(i, { fecha_fin: v })} placeholder="Actualidad" />
                </div>
              </div>
              <TextInput label="Detalle (honores, GPA, etc.)" value={edu.detalle} onChange={(v) => updateEntry(i, { detalle: v })} />
            </div>
          ))}
          <button
            onClick={() => setDraft((d) => [...d, emptyEducacion()])}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-300 transition-colors"
          >
            + Agregar educación
          </button>
        </div>
      )}
      {error && <p className="text-xs text-red-400">{error}</p>}
    </section>
  );
}

function emptyProyecto(): ProyectoItem {
  return { nombre: "", fecha: "", bullets: [] };
}

function ProyectosSection<T extends StructuredProfile>({ items, onSave }: { items: ProyectoItem[]; onSave: (p: T) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ProyectoItem[]>(items);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function startEdit() {
    setDraft(items.length ? items : [emptyProyecto()]);
    setEditing(true);
    setError(null);
  }

  function updateEntry(i: number, patch: Partial<ProyectoItem>) {
    setDraft((d) => d.map((e, idx) => (idx === i ? { ...e, ...patch } : e)));
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const cleaned = draft
        .filter((e) => e.nombre.trim())
        .map((e) => ({ ...e, bullets: cleanBullets(e.bullets) }));
      const updated = await patchProfile({ proyectos: cleaned });
      onSave(updated);
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3">
      <SectionHeader title="Proyectos" editing={editing} onEdit={startEdit} onCancel={() => setEditing(false)} onSave={handleSave} saving={saving} />

      {!editing ? (
        items.length === 0 ? (
          <p className="text-sm text-zinc-600">Sin proyectos registrados (opcional).</p>
        ) : (
          <div className="space-y-3">
            {items.map((proy, i) => (
              <div key={i} className="border-t border-zinc-800 pt-3 first:border-t-0 first:pt-0">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-medium text-zinc-200">{proy.nombre || "(sin nombre)"}</p>
                  <p className="text-xs text-zinc-500 shrink-0">{proy.fecha}</p>
                </div>
                {proy.bullets.length > 0 && (
                  <ul className="mt-1 text-xs text-zinc-400 list-disc list-inside space-y-0.5">
                    {proy.bullets.map((b, bi) => <li key={bi}>{b}</li>)}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-4">
          {draft.map((proy, i) => (
            <div key={i} className="border border-zinc-800 rounded-lg p-3 space-y-2">
              <div className="flex justify-end">
                <button onClick={() => setDraft((d) => d.filter((_, idx) => idx !== i))} className="text-xs text-zinc-600 hover:text-red-400 transition-colors">
                  Eliminar
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <TextInput label="Nombre" value={proy.nombre} onChange={(v) => updateEntry(i, { nombre: v })} />
                <TextInput label="Fecha" value={proy.fecha} onChange={(v) => updateEntry(i, { fecha: v })} />
              </div>
              <BulletsArea label="Descripción (una línea por bullet)" value={proy.bullets} onChange={(b) => updateEntry(i, { bullets: b })} />
            </div>
          ))}
          <button
            onClick={() => setDraft((d) => [...d, emptyProyecto()])}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-300 transition-colors"
          >
            + Agregar proyecto
          </button>
        </div>
      )}
      {error && <p className="text-xs text-red-400">{error}</p>}
    </section>
  );
}
