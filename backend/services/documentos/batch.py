import threading

from services.cv.extractor import get_profile
from services.documentos import generator

_lock = threading.Lock()
_state: dict = {
    "running": False,
    "done": False,
    "cancelled": False,
    "total": 0,
    "processed": 0,
    "current": "",
    "error": None,
    "results": [],
}


def get_state() -> dict:
    with _lock:
        return {
            "running": _state["running"],
            "done": _state["done"],
            "total": _state["total"],
            "processed": _state["processed"],
            "current": _state["current"],
            "error": _state["error"],
        }


def get_new_results(from_index: int) -> list[dict]:
    with _lock:
        return _state["results"][from_index:]


def start(oferta_ids: list[str]) -> bool:
    with _lock:
        if _state["running"]:
            return False
        _state["running"] = True
        _state["done"] = False
        _state["cancelled"] = False
        _state["error"] = None
        _state["results"] = []
        _state["total"] = len(oferta_ids)
        _state["processed"] = 0
        _state["current"] = ""

    thread = threading.Thread(target=_run, args=(oferta_ids,), daemon=True)
    thread.start()
    return True


def cancel() -> bool:
    with _lock:
        if not _state["running"]:
            return False
        _state["cancelled"] = True
    return True


def _run(oferta_ids: list[str]) -> None:
    try:
        profile = get_profile()
        if not profile:
            with _lock:
                _state["error"] = "No hay perfil extraído."
            return

        for oferta_id in oferta_ids:
            with _lock:
                if _state["cancelled"]:
                    break

            oferta = generator.find_oferta(oferta_id)
            if not oferta:
                result = {"oferta_id": oferta_id, "titulo": "", "status": "error", "message": "Oferta no encontrada"}
            else:
                with _lock:
                    _state["current"] = oferta.get("titulo", "")

                existing = generator.load_draft(oferta_id)
                if existing and existing.edited:
                    result = {
                        "oferta_id": oferta_id, "titulo": oferta.get("titulo", ""),
                        "status": "skipped", "message": "Ya tiene un borrador editado manualmente",
                    }
                else:
                    try:
                        generator.generate_draft(oferta, profile)
                        result = {"oferta_id": oferta_id, "titulo": oferta.get("titulo", ""), "status": "generated", "message": ""}
                    except generator.GenerationError as e:
                        result = {"oferta_id": oferta_id, "titulo": oferta.get("titulo", ""), "status": "error", "message": str(e)}

            with _lock:
                _state["results"].append(result)
                _state["processed"] += 1

    except Exception as e:
        with _lock:
            _state["error"] = str(e)
    finally:
        with _lock:
            _state["running"] = False
            _state["done"] = True
            _state["current"] = ""
