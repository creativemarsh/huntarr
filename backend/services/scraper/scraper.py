import hashlib
import json
import threading
import time
from datetime import datetime
from pathlib import Path

from jobspy import scrape_jobs

from models.scraped_job import ScrapedJob
from services.scraper import getonboard, firstjob, google_jobs
from services.scraper.base import ScraperFn
from services.scraper.debug import log_request

ROOT = Path(__file__).parent.parent.parent
JOBS_PATH = ROOT / "data" / "state" / "jobs.json"

# Registro central de fuentes propias. Agregar una fuente nueva = escribir un
# módulo con una función que matchee `ScraperFn` (ver services/scraper/base.py)
# y sumarla acá.
SCRAPERS: list[tuple[str, ScraperFn]] = [
    ("getonboard", getonboard.scrape),
    ("firstjob", firstjob.scrape),
]

_lock = threading.Lock()

_state: dict = {
    "running": False,
    "done": False,
    "cancelled": False,
    "current_term": "",
    "jobs": [],
    "error": None,
}


def get_state() -> dict:
    with _lock:
        return {
            "running": _state["running"],
            "done": _state["done"],
            "current_term": _state["current_term"],
            "total": len(_state["jobs"]),
            "error": _state["error"],
        }


def get_new_jobs(from_index: int) -> list[dict]:
    with _lock:
        return _state["jobs"][from_index:]


def get_all_jobs() -> list[dict]:
    if not JOBS_PATH.exists():
        return []
    try:
        import math
        jobs = json.loads(JOBS_PATH.read_text(encoding="utf-8"))
        for job in jobs:
            for k, v in job.items():
                if isinstance(v, float) and (math.isnan(v) or math.isinf(v)):
                    job[k] = None
        return jobs
    except Exception:
        return []


def start(cfg: dict, terms: list[str]) -> bool:
    with _lock:
        if _state["running"]:
            return False
        _state["running"] = True
        _state["done"] = False
        _state["cancelled"] = False
        _state["error"] = None
        _state["jobs"] = []
        _state["current_term"] = ""

    thread = threading.Thread(target=_run, args=(cfg, terms), daemon=True)
    thread.start()
    return True


def _run(cfg: dict, terms: list[str]) -> None:
    try:
        existing_ids = _load_existing_ids()

        for i, term in enumerate(terms):
            with _lock:
                _state["current_term"] = term

            for scraped in _scrape_all(term, cfg):
                for job in _to_job_dicts(scraped, existing_ids):
                    with _lock:
                        _state["jobs"].append(job)

            with _lock:
                if _state["cancelled"]:
                    break

            if i < len(terms) - 1:
                time.sleep(2)

        _save_jobs()

    except Exception as e:
        with _lock:
            _state["error"] = str(e)
    finally:
        with _lock:
            _state["running"] = False
            _state["done"] = True
            _state["current_term"] = ""


def cancel() -> bool:
    with _lock:
        if not _state["running"]:
            return False
        _state["cancelled"] = True
    return True


def clear() -> None:
    with _lock:
        _state["running"] = False
        _state["done"] = False
        _state["error"] = None
        _state["jobs"] = []
        _state["current_term"] = ""
    if JOBS_PATH.exists():
        JOBS_PATH.unlink()


def _load_existing_ids() -> set:
    if not JOBS_PATH.exists():
        return set()
    try:
        jobs = json.loads(JOBS_PATH.read_text(encoding="utf-8"))
        return {j["id"] for j in jobs}
    except Exception:
        return set()


def _save_jobs() -> None:
    existing: list[dict] = []
    if JOBS_PATH.exists():
        try:
            existing = json.loads(JOBS_PATH.read_text(encoding="utf-8"))
        except Exception:
            pass

    with _lock:
        new_jobs = list(_state["jobs"])

    existing_ids = {j["id"] for j in existing}
    for job in new_jobs:
        if job["id"] not in existing_ids:
            existing.append(job)

    JOBS_PATH.parent.mkdir(parents=True, exist_ok=True)
    JOBS_PATH.write_text(json.dumps(existing, indent=2, ensure_ascii=False), encoding="utf-8")


def _scrape_all(term: str, cfg: dict):
    """Yield la lista `ScrapedJob` de cada fuente, una por vez. Una fuente que
    lanza excepción (falla de red o violación del contrato) se loguea y se
    salta — no tumba el resto ni desaparece en silencio."""
    location = cfg.get("ubicacion", "Chile")
    hours = cfg.get("horas_atras", 168)
    results = cfg.get("resultados_por_termino", 25)

    try:
        yield _run_jobspy(term, results, location, hours)
    except Exception as e:
        print(f"[scraper:jobspy] failed: {e}")
        yield []

    for name, fn in SCRAPERS:
        time.sleep(2)
        try:
            yield fn(term, results, location, hours)
        except Exception as e:
            print(f"[scraper:{name}] failed: {e}")
            yield []


def _run_jobspy(term: str, results: int, ubicacion: str, hours_old: int = 168) -> list[ScrapedJob]:
    """Indeed + LinkedIn vía jobspy (librería externa). Se extrae a su propia
    función para poder reutilizarla también desde DEBUG_SOURCES."""
    kwargs = dict(
        site_name=["indeed", "linkedin"],
        search_term=f'"{term}"',
        location=ubicacion,
        hours_old=hours_old,
        results_wanted=results,
        country_indeed="Chile",
        linkedin_fetch_description=True,
    )
    started = time.time()
    df = scrape_jobs(**kwargs)
    jobs = _from_jobspy_df(df)
    # jobspy no expone las URLs reales que consulta (no loguea requests) —
    # se deja constancia de los parámetros efectivos en su lugar.
    pseudo_url = f"jobspy(search_term={term!r}, location={ubicacion!r}, hours_old={hours_old}, results_wanted={results})"
    log_request("jobspy", pseudo_url, None, (time.time() - started) * 1000, len(df) if df is not None else 0, len(jobs))
    return jobs


# Fuentes disponibles para el panel de debug (services/scraper/debug.py +
# controllers/scraper/controller.py) — incluye jobspy y google_jobs aunque
# esta última no esté activa en el pipeline real (ver SCRAPERS arriba).
DEBUG_SOURCES: dict[str, ScraperFn] = {
    "jobspy": _run_jobspy,
    "getonboard": getonboard.scrape,
    "firstjob": firstjob.scrape,
    "google_jobs": google_jobs.scrape,
}


def _from_jobspy_df(df) -> list[ScrapedJob]:
    """Adapta el DataFrame de jobspy (librería externa) al contrato ScrapedJob."""
    if df is None or df.empty:
        return []
    out: list[ScrapedJob] = []
    for _, row in df.iterrows():
        url = str(row.get("job_url", "")).strip()
        if not url:
            continue
        out.append(ScrapedJob(
            job_url=url,
            title=str(row.get("title", "")),
            company=str(row.get("company", "")),
            location=str(row.get("location", "")),
            description=str(row.get("description", ""))[:8000],
            date_posted=row.get("date_posted"),
            is_remote=bool(row.get("is_remote", False)),
            min_amount=row.get("min_amount"),
            max_amount=row.get("max_amount"),
            site=str(row.get("site", "")),
        ))
    return out


def _to_job_dicts(scraped: list[ScrapedJob], existing_ids: set) -> list[dict]:
    out: list[dict] = []
    for sj in scraped:
        job_id = hashlib.md5(sj.job_url.encode()).hexdigest()[:12]
        if job_id in existing_ids:
            continue
        existing_ids.add(job_id)
        out.append({
            "id": job_id,
            "titulo": sj.title,
            "empresa": sj.company,
            "ubicacion": sj.location,
            "url": sj.job_url,
            "descripcion": sj.description,
            "fecha_scrape": datetime.now().isoformat(),
            "fecha_publicacion": sj.date_posted,
            "salario_min": sj.min_amount,
            "salario_max": sj.max_amount,
            "es_remoto": sj.is_remote,
            "fuente": sj.site,
        })
    return out
