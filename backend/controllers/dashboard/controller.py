from datetime import datetime

from fastapi import APIRouter

from controllers.seguimiento.controller import load_seguimiento
from services.documentos import generator
from services.scorer import scorer as scorer_svc
from services.scraper.scraper import get_all_jobs

router = APIRouter()


@router.get("/dashboard/resumen")
def resumen():
    jobs = get_all_jobs()
    scores = scorer_svc.load_scores()
    generadas = generator.list_draft_ids()
    seguimiento = load_seguimiento()

    today = datetime.now().date().isoformat()
    ofertas_hoy = sum(1 for j in jobs if (j.get("fecha_scrape") or "")[:10] == today)
    sin_scorear = sum(1 for j in jobs if j["id"] not in scores)
    score_alto = sum(1 for s in scores.values() if s.get("score", 0) >= 80)
    con_cv_generado = sum(1 for j in jobs if j["id"] in generadas)
    archivadas = sum(1 for s in seguimiento.values() if s.get("archivado"))

    por_estado: dict[str, int] = {}
    for s in seguimiento.values():
        estado = s.get("estado")
        if estado:
            por_estado[estado] = por_estado.get(estado, 0) + 1

    return {
        "total_ofertas": len(jobs),
        "ofertas_hoy": ofertas_hoy,
        "sin_scorear": sin_scorear,
        "score_alto": score_alto,
        "con_cv_generado": con_cv_generado,
        "archivadas": archivadas,
        "por_estado": por_estado,
    }
