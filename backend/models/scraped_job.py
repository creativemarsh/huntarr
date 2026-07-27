import math

from pydantic import BaseModel, field_validator


def _safe_date(v):
    if v is None:
        return None
    try:
        if isinstance(v, float) and math.isnan(v):
            return None
    except (TypeError, ValueError):
        pass
    if hasattr(v, "isoformat"):
        return v.isoformat()
    return str(v)


def _safe_float(v):
    if v is None:
        return None
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return None if (math.isnan(f) or math.isinf(f)) else f


class ScrapedJob(BaseModel):
    """Contrato que debe cumplir el retorno de cualquier `scrape()`. Un scraper
    nuevo que no respete esto falla la validación en vez de colar filas vacías."""

    job_url: str
    site: str
    title: str = ""
    company: str = ""
    location: str = ""
    description: str = ""
    date_posted: str | None = None
    is_remote: bool = False
    min_amount: float | None = None
    max_amount: float | None = None

    @field_validator("job_url", "site", mode="before")
    @classmethod
    def _required_nonempty(cls, v, info):
        s = str(v or "").strip()
        if not s:
            raise ValueError(f"{info.field_name} no puede estar vacío")
        return s

    @field_validator("date_posted", mode="before")
    @classmethod
    def _coerce_date(cls, v):
        return _safe_date(v)

    @field_validator("min_amount", "max_amount", mode="before")
    @classmethod
    def _coerce_amount(cls, v):
        return _safe_float(v)


def _demo() -> None:
    j = ScrapedJob(job_url=" https://x.test/1 ", site="test", date_posted=float("nan"), min_amount=float("inf"))
    assert j.job_url == "https://x.test/1"
    assert j.date_posted is None
    assert j.min_amount is None

    j2 = ScrapedJob(job_url="https://x.test/2", site="test", date_posted=None, min_amount="1200.5")
    assert j2.date_posted is None
    assert j2.min_amount == 1200.5

    try:
        ScrapedJob(job_url="   ", site="test")
    except Exception:
        pass
    else:
        raise AssertionError("job_url vacío debería fallar la validación")

    print("scraped_job self-check OK")


if __name__ == "__main__":
    _demo()
