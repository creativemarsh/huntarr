import asyncio
import json
from typing import Optional

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel

from models.documento import DocumentoDraft
from models.profile import EducacionItem, ExperienciaItem, ProyectoItem
from services.cv.extractor import get_profile
from services.documentos import batch as batch_svc
from services.documentos import generator

router = APIRouter()


class BatchGenerarBody(BaseModel):
    oferta_ids: list[str]


@router.post("/documentos/batch/generar")
def batch_generar(body: BatchGenerarBody):
    if not body.oferta_ids:
        raise HTTPException(400, "No se especificaron ofertas")
    started = batch_svc.start(body.oferta_ids)
    if not started:
        raise HTTPException(409, "Ya hay una generación en lote en curso")
    return {"ok": True, "total": len(body.oferta_ids)}


@router.get("/documentos/batch/status")
def batch_status():
    return batch_svc.get_state()


@router.post("/documentos/batch/cancel")
def batch_cancel():
    cancelled = batch_svc.cancel()
    if not cancelled:
        raise HTTPException(409, "No hay generación en lote en curso")
    return {"ok": True}


@router.get("/documentos/batch/events")
async def batch_events():
    async def generate():
        idx = 0
        while True:
            new = batch_svc.get_new_results(idx)
            for r in new:
                yield f"data: {json.dumps({'type': 'item', 'result': r})}\n\n"
            idx += len(new)

            state = batch_svc.get_state()

            if state["current"]:
                yield f"data: {json.dumps({'type': 'progress', 'current': state['processed'], 'total': state['total'], 'titulo': state['current']})}\n\n"

            if state["error"]:
                yield f"data: {json.dumps({'type': 'error', 'message': state['error']})}\n\n"
                break

            if state["done"] and not new:
                yield f"data: {json.dumps({'type': 'done', 'total': state['processed']})}\n\n"
                break

            await asyncio.sleep(0.8)

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


def _oferta_summary(oferta: dict) -> dict:
    return {
        "id": oferta.get("id"),
        "titulo": oferta.get("titulo", ""),
        "empresa": oferta.get("empresa", ""),
        "url": oferta.get("url", ""),
    }


def _find_oferta_or_404(oferta_id: str) -> dict:
    oferta = generator.find_oferta(oferta_id)
    if not oferta:
        raise HTTPException(404, "Oferta no encontrada")
    return oferta


def _pdfs_disponibles(oferta_id: str) -> bool:
    return generator.pdf_path("cv", oferta_id).exists() and generator.pdf_path("carta", oferta_id).exists()


class GenerarBody(BaseModel):
    idioma: Optional[str] = None


@router.post("/documentos/{oferta_id}/generar")
def generar_documento(oferta_id: str, body: Optional[GenerarBody] = None):
    oferta = _find_oferta_or_404(oferta_id)
    profile = get_profile()
    if not profile:
        raise HTTPException(400, "No hay perfil extraído. Sube y extrae tu CV primero.")
    if not profile.experiencia:
        raise HTTPException(
            400,
            "Tu perfil no tiene experiencia estructurada. Complétala en la sección "
            "'Mi CV' antes de generar un documento.",
        )

    try:
        draft = generator.generate_draft(oferta, profile, idioma=body.idioma if body else None)
    except generator.GenerationError as e:
        raise HTTPException(502, str(e))

    return {"draft": draft.model_dump(), "oferta": _oferta_summary(oferta), "pdfs_disponibles": False}


@router.get("/documentos/{oferta_id}/idioma-sugerido")
def idioma_sugerido(oferta_id: str):
    oferta = _find_oferta_or_404(oferta_id)
    try:
        idioma = generator.sugerir_idioma(oferta)
    except Exception:
        idioma = "es"
    return {"idioma": idioma}


@router.get("/documentos/generados")
def documentos_generados():
    return {"ids": sorted(generator.list_draft_ids())}


@router.get("/documentos/{oferta_id}")
def obtener_documento(oferta_id: str):
    draft = generator.load_draft(oferta_id)
    if not draft:
        raise HTTPException(404, "No hay borrador generado para esta oferta")
    oferta = generator.find_oferta(oferta_id) or {"id": oferta_id, "titulo": "", "empresa": "", "url": ""}
    return {
        "draft": draft.model_dump(),
        "oferta": _oferta_summary(oferta),
        "pdfs_disponibles": _pdfs_disponibles(oferta_id),
    }


class DocumentoUpdate(BaseModel):
    resumen_perfil: str | None = None
    experiencia: list[ExperienciaItem] | None = None
    educacion: list[EducacionItem] | None = None
    proyectos: list[ProyectoItem] | None = None
    skills: list[str] | None = None
    carta: str | None = None


@router.patch("/documentos/{oferta_id}")
def actualizar_documento(oferta_id: str, body: DocumentoUpdate):
    draft = generator.load_draft(oferta_id)
    if not draft:
        raise HTTPException(404, "No hay borrador generado para esta oferta")
    data = draft.model_dump()
    patch = body.model_dump(exclude_none=True)
    data.update(patch)
    data["edited"] = True
    updated = DocumentoDraft(**data)
    generator.save_draft(updated)
    return {"ok": True, "draft": updated.model_dump()}


@router.post("/documentos/{oferta_id}/exportar")
def exportar_documento(oferta_id: str):
    draft = generator.load_draft(oferta_id)
    if not draft:
        raise HTTPException(404, "No hay borrador generado para esta oferta")
    profile = get_profile()
    if not profile:
        raise HTTPException(400, "No hay perfil extraído.")
    oferta = _find_oferta_or_404(oferta_id)

    try:
        generator.render_pdf(oferta_id, draft, profile, oferta)
    except generator.GenerationError as e:
        raise HTTPException(502, str(e))

    return {
        "ok": True,
        "cv_url": f"/api/documentos/{oferta_id}/cv.pdf",
        "carta_url": f"/api/documentos/{oferta_id}/carta.pdf",
    }


@router.get("/documentos/{oferta_id}/cv.pdf")
def descargar_cv(oferta_id: str):
    path = generator.pdf_path("cv", oferta_id)
    if not path.exists():
        raise HTTPException(404, "El PDF del CV aún no ha sido exportado")
    return FileResponse(path, media_type="application/pdf", filename=f"CV_{oferta_id}.pdf")


@router.get("/documentos/{oferta_id}/carta.pdf")
def descargar_carta(oferta_id: str):
    path = generator.pdf_path("carta", oferta_id)
    if not path.exists():
        raise HTTPException(404, "El PDF de la carta aún no ha sido exportado")
    return FileResponse(path, media_type="application/pdf", filename=f"Carta_{oferta_id}.pdf")
