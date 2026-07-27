from typing import Protocol

from models.scraped_job import ScrapedJob


class ScraperFn(Protocol):
    """Contrato que debe cumplir cualquier fuente de scraping propia.

    Registrar una fuente nueva: escribir un módulo con una función que matchee
    esta firma y agregarla a `SCRAPERS` en `services/scraper/scraper.py`.
    """

    def __call__(
        self, term: str, results: int, ubicacion: str, hours_old: int = 168
    ) -> list[ScrapedJob]: ...
