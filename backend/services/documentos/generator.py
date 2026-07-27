import json
from datetime import datetime
from pathlib import Path
from typing import Literal

import requests as _requests
from jinja2 import Environment, FileSystemLoader, select_autoescape

from models.documento import DocumentoDraft
from models.profile import EducacionItem, ExperienciaItem, Profile, ProyectoItem
from services.llm.client import _load_config, chat_json

ROOT = Path(__file__).parent.parent.parent
DRAFTS_DIR = ROOT / "data" / "state" / "documentos"
OUTPUT_DIR = ROOT / "data" / "output" / "documentos"
TEMPLATES_DIR = Path(__file__).parent / "templates"
USER_CONFIG_PATH = ROOT / "data" / "user_config.json"

DEFAULT_ORDEN_SECCIONES = ["resumen", "skills", "proyectos", "experiencia", "educacion"]

_jinja_env = Environment(
    loader=FileSystemLoader(str(TEMPLATES_DIR)),
    autoescape=select_autoescape(["html", "j2"]),
)


class GenerationError(Exception):
    """Error al generar el borrador o el PDF — mensaje apto para mostrar al usuario."""


_PROMPT = """Eres un asistente que ayuda a un candidato a preparar su postulación a una oferta de trabajo.
Tu trabajo NO es inventar contenido nuevo: es seleccionar y adaptar lo que el candidato ya tiene.

PERFIL DEL CANDIDATO:
Resumen actual: {resumen}
Skills: {skills}
Experiencia:
{experiencia_texto}
Educación:
{educacion_texto}
Proyectos:
{proyectos_texto}

OFERTA:
Título: {titulo}
Empresa: {empresa}
Descripción:
{descripcion}

INSTRUCCIÓN DE IDIOMA: {idioma_instruction}

Devuelve SOLO este JSON:
{{
  "idioma": "<código de idioma de 2 letras del título/descripción de la oferta, ej 'es' o 'en'>",
  "resumen_perfil": "<2-3 oraciones en primera persona, tailored a esta oferta>",
  "experiencia_bullets": [
    ["bullet 1 de la experiencia 1", "bullet 2 de la experiencia 1"],
    ["bullet 1 de la experiencia 2"]
  ],
  "educacion": [
    {{"titulo": "<título/grado traducido al idioma>", "detalle": "<detalle traducido, o vacío>"}}
  ],
  "proyectos": [
    {{"nombre": "<nombre traducido>", "bullets": ["<bullet traducido>"]}}
  ],
  "skills": ["skill relevante 1", "skill relevante 2"],
  "carta": "<carta de presentación completa>"
}}

REGLAS ESTRICTAS (no son opcionales):
1. resumen_perfil y carta deben escribirse en el MISMO idioma que detectaste en "idioma".
2. experiencia_bullets: debe tener EXACTAMENTE un array por cada experiencia listada arriba, en el MISMO ORDEN. Para cada una, selecciona y reescribe de forma concisa hasta 4 bullets, priorizando los más relevantes para la oferta. SOLO puedes usar información que ya está en los bullets originales — no inventes logros, tecnologías ni resultados que no estén ahí. Puedes acortar, reordenar o fusionar bullets existentes, pero nunca agregar hechos nuevos.
3. skills: reordena la lista COMPLETA de skills del candidato poniendo primero las más relevantes para la oferta. No elimines skills salvo que el candidato tenga más de 15 en total (en ese caso deja al menos 12, priorizando relevancia). NO agregues skills que el candidato no tiene.
4. carta: 3 párrafos cortos, tono profesional pero cercano, SIN membrete ni datos de remitente/destinatario formales — solo saludo, cuerpo y cierre ("{nombre}" al final). Menciona 2-3 skills o logros concretos del candidato que calcen con la oferta. No exageres ni inventes experiencia.
5. No copies ni parafrasees texto literal de la descripción de la oferta hacia el CV.
6. educacion y proyectos: TODO el documento debe quedar en el MISMO idioma detectado — no dejes partes en el idioma original del CV. "educacion" debe tener EXACTAMENTE un objeto por cada educación listada arriba, en el MISMO ORDEN; traduce "titulo" y "detalle" al idioma detectado (institución, ubicación y fechas NO se traducen, se mantienen igual). "proyectos" debe tener EXACTAMENTE un objeto por cada proyecto listado arriba, en el MISMO ORDEN; traduce "nombre" y cada bullet al idioma detectado. No inventes contenido nuevo, solo traduce/adapta lo que ya existe.

Devuelve SOLO el JSON, sin texto adicional."""

_IDIOMA_PROMPT = """Detecta el idioma más adecuado para escribir un CV y carta de presentación dirigidos a esta oferta de trabajo.
Título: {titulo}
Descripción:
{descripcion}

Devuelve SOLO este JSON:
{{"idioma": "<código de idioma de 2 letras, ej 'es' o 'en'>"}}"""


def sugerir_idioma(oferta: dict) -> str:
    cfg = _load_config()
    result = chat_json(
        model=cfg["modelos"]["escritura"],
        prompt=_IDIOMA_PROMPT.format(
            titulo=oferta.get("titulo", ""),
            descripcion=(oferta.get("descripcion", "") or "")[:1500],
        ),
    )
    return (str(result.get("idioma", "es")).strip() or "es")[:2].lower()


def find_oferta(oferta_id: str) -> dict | None:
    from services.scraper.scraper import get_all_jobs

    for job in get_all_jobs():
        if job.get("id") == oferta_id:
            return job
    return None


def draft_path(oferta_id: str) -> Path:
    return DRAFTS_DIR / f"{oferta_id}.json"


def list_draft_ids() -> set[str]:
    if not DRAFTS_DIR.exists():
        return set()
    return {p.stem for p in DRAFTS_DIR.glob("*.json")}


def load_draft(oferta_id: str) -> DocumentoDraft | None:
    path = draft_path(oferta_id)
    if not path.exists():
        return None
    return DocumentoDraft(**json.loads(path.read_text(encoding="utf-8")))


def save_draft(draft: DocumentoDraft) -> None:
    path = draft_path(draft.oferta_id)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(draft.model_dump_json(indent=2), encoding="utf-8")


def delete_draft(oferta_id: str) -> None:
    path = draft_path(oferta_id)
    if path.exists():
        path.unlink()


def pdf_path(kind: Literal["cv", "carta"], oferta_id: str) -> Path:
    return OUTPUT_DIR / f"{kind}_{oferta_id}.pdf"


def _orden_secciones() -> list[str]:
    if USER_CONFIG_PATH.exists():
        try:
            data = json.loads(USER_CONFIG_PATH.read_text(encoding="utf-8"))
            orden = data.get("orden_secciones")
            if isinstance(orden, list) and orden:
                return orden
        except Exception:
            pass
    return list(DEFAULT_ORDEN_SECCIONES)


_LABELS = {
    "es": {"education": "Educación", "experience": "Experiencia", "projects": "Proyectos", "skills": "Habilidades", "languages": "Idiomas", "present": "Actualidad"},
    "en": {"education": "Education", "experience": "Experience", "projects": "Projects", "skills": "Skills", "languages": "Languages", "present": "Present"},
}


def _format_experiencia(profile: Profile) -> str:
    if not profile.experiencia:
        return "(sin experiencia registrada)"
    lines = []
    for i, exp in enumerate(profile.experiencia):
        lines.append(f"{i + 1}. {exp.cargo} en {exp.empresa} ({exp.fecha_inicio} - {exp.fecha_fin or 'Actualidad'})")
        lines.extend(f"   - {b}" for b in exp.bullets)
    return "\n".join(lines)


def _format_educacion(profile: Profile) -> str:
    if not profile.educacion_detallada:
        return "(sin educación registrada)"
    lines = []
    for i, edu in enumerate(profile.educacion_detallada):
        lines.append(f"{i + 1}. {edu.titulo} — {edu.institucion} ({edu.fecha_inicio} - {edu.fecha_fin or 'Actualidad'})")
        if edu.detalle:
            lines.append(f"   {edu.detalle}")
    return "\n".join(lines)


def _format_proyectos(profile: Profile) -> str:
    if not profile.proyectos:
        return "(sin proyectos registrados)"
    lines = []
    for i, proy in enumerate(profile.proyectos):
        lines.append(f"{i + 1}. {proy.nombre} ({proy.fecha})")
        lines.extend(f"   - {b}" for b in proy.bullets)
    return "\n".join(lines)


def generate_draft(oferta: dict, profile: Profile, idioma: str | None = None) -> DocumentoDraft:
    idioma_instruction = (
        f'El idioma para TODO el documento debe ser "{idioma}" — no lo detectes, usa exactamente este código en el campo "idioma" y escribe todo el contenido en ese idioma.'
        if idioma else
        "Detecta el idioma más adecuado a partir del título/descripción de la oferta."
    )
    prompt = _PROMPT.format(
        resumen=profile.resumen or "(sin resumen)",
        skills=", ".join(profile.skills) or "(sin skills registradas)",
        experiencia_texto=_format_experiencia(profile),
        educacion_texto=_format_educacion(profile),
        proyectos_texto=_format_proyectos(profile),
        titulo=oferta.get("titulo", ""),
        empresa=oferta.get("empresa", ""),
        descripcion=(oferta.get("descripcion", "") or "")[:5000],
        idioma_instruction=idioma_instruction,
        nombre=profile.nombre,
    )

    try:
        cfg = _load_config()
        result = chat_json(model=cfg["modelos"]["escritura"], prompt=prompt)
    except _requests.exceptions.HTTPError as e:
        code = e.response.status_code if e.response is not None else 0
        raise GenerationError(f"Error HTTP {code} del servicio de IA. Verifica el modelo en Configuración.") from e
    except (_requests.exceptions.ConnectionError, _requests.exceptions.Timeout) as e:
        raise GenerationError("No se pudo conectar con el servicio de IA. Verifica el modelo en Configuración.") from e

    idioma = idioma or (str(result.get("idioma", "es")).strip() or "es")[:2].lower()

    tailored_bullets = result.get("experiencia_bullets", [])
    experiencia: list[ExperienciaItem] = []
    for i, exp in enumerate(profile.experiencia):
        candidate = tailored_bullets[i] if i < len(tailored_bullets) else None
        bullets = [str(b).strip() for b in candidate if str(b).strip()] if candidate else []
        experiencia.append(ExperienciaItem(**{**exp.model_dump(), "bullets": bullets or exp.bullets}))

    tailored_educacion = result.get("educacion", [])
    educacion: list[EducacionItem] = []
    for i, edu in enumerate(profile.educacion_detallada):
        candidate = tailored_educacion[i] if i < len(tailored_educacion) else None
        patch = {}
        if isinstance(candidate, dict):
            if str(candidate.get("titulo", "")).strip():
                patch["titulo"] = str(candidate["titulo"]).strip()
            if str(candidate.get("detalle", "")).strip():
                patch["detalle"] = str(candidate["detalle"]).strip()
        educacion.append(EducacionItem(**{**edu.model_dump(), **patch}))

    tailored_proyectos = result.get("proyectos", [])
    proyectos: list[ProyectoItem] = []
    for i, proy in enumerate(profile.proyectos):
        candidate = tailored_proyectos[i] if i < len(tailored_proyectos) else None
        patch = {}
        if isinstance(candidate, dict):
            if str(candidate.get("nombre", "")).strip():
                patch["nombre"] = str(candidate["nombre"]).strip()
            candidate_bullets = candidate.get("bullets")
            if isinstance(candidate_bullets, list):
                bullets = [str(b).strip() for b in candidate_bullets if str(b).strip()]
                if bullets:
                    patch["bullets"] = bullets
        proyectos.append(ProyectoItem(**{**proy.model_dump(), **patch}))

    skills_by_lower = {s.lower(): s for s in profile.skills}
    raw_skills = result.get("skills", [])
    skills = [skills_by_lower[s.lower()] for s in raw_skills if isinstance(s, str) and s.lower() in skills_by_lower]
    seen = set()
    skills = [s for s in skills if not (s.lower() in seen or seen.add(s.lower()))]
    if not skills:
        skills = list(profile.skills)

    draft = DocumentoDraft(
        oferta_id=oferta["id"],
        idioma=idioma,
        resumen_perfil=str(result.get("resumen_perfil", "")).strip(),
        experiencia=experiencia,
        educacion=educacion,
        proyectos=proyectos,
        skills=skills,
        carta=str(result.get("carta", "")).strip(),
        generated_at=datetime.now().isoformat(),
        edited=False,
    )
    save_draft(draft)
    return draft


def render_pdf(oferta_id: str, draft: DocumentoDraft, profile: Profile, oferta: dict) -> tuple[Path, Path]:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    labels = _LABELS.get(draft.idioma, _LABELS["es"])
    cv_html = _jinja_env.get_template("cv_harvard.html.j2").render(
        profile=profile, draft=draft, labels=labels, orden_secciones=_orden_secciones()
    )
    carta_html = _jinja_env.get_template("carta.html.j2").render(
        profile=profile,
        draft=draft,
        oferta=oferta,
        fecha=datetime.now().strftime("%d/%m/%Y"),
    )

    try:
        from playwright.sync_api import sync_playwright
    except ImportError as e:
        raise GenerationError("Playwright no está instalado en el backend. Ejecuta: pip install playwright") from e

    cv_out = pdf_path("cv", oferta_id)
    carta_out = pdf_path("carta", oferta_id)

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page()
            page.set_content(cv_html, wait_until="load")
            page.pdf(
                path=str(cv_out),
                print_background=True,
                format="Letter",
                margin={"top": "0.5in", "bottom": "0.5in", "left": "0.6in", "right": "0.6in"},
            )
            page.set_content(carta_html, wait_until="load")
            page.pdf(
                path=str(carta_out),
                print_background=True,
                format="Letter",
                margin={"top": "0.8in", "bottom": "0.8in", "left": "0.9in", "right": "0.9in"},
            )
            browser.close()
    except GenerationError:
        raise
    except Exception as e:
        raise GenerationError(
            "No se pudo generar el PDF. Verifica que los navegadores de Playwright estén instalados "
            "(ejecuta 'playwright install chromium' en el entorno del backend)."
        ) from e

    return cv_out, carta_out
