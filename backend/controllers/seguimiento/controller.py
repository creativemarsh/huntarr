import json
from pathlib import Path
from typing import Optional

from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter()

ROOT = Path(__file__).parent.parent.parent
SEGUIMIENTO_PATH = ROOT / "data" / "state" / "seguimiento.json"


def load_seguimiento() -> dict:
    if not SEGUIMIENTO_PATH.exists():
        return {}
    try:
        return json.loads(SEGUIMIENTO_PATH.read_text(encoding="utf-8"))
    except Exception:
        return {}


def _save(data: dict) -> None:
    SEGUIMIENTO_PATH.parent.mkdir(parents=True, exist_ok=True)
    SEGUIMIENTO_PATH.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")


class SeguimientoUpdate(BaseModel):
    estado: Optional[str] = None
    archivado: Optional[bool] = None


@router.get("/seguimiento")
def get_seguimiento():
    return load_seguimiento()


@router.post("/seguimiento/{job_id}")
def set_seguimiento(job_id: str, body: SeguimientoUpdate):
    data = load_seguimiento()
    entry = data.get(job_id, {"estado": None, "archivado": False})
    if body.estado is not None:
        entry["estado"] = body.estado or None
    if body.archivado is not None:
        entry["archivado"] = body.archivado
    data[job_id] = entry
    _save(data)
    return {"ok": True, "seguimiento": entry}
