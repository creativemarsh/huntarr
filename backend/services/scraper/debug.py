import contextvars

_collector: contextvars.ContextVar[list[dict] | None] = contextvars.ContextVar("_collector", default=None)


class capture:
    """Context manager: mientras está activo, log_request() además de imprimir
    acumula cada request en la lista devuelta. Fuera de un `with capture()`,
    log_request() solo imprime (no-op para el resto del pipeline)."""

    def __enter__(self) -> list[dict]:
        self.entries: list[dict] = []
        self._token = _collector.set(self.entries)
        return self.entries

    def __exit__(self, *exc) -> None:
        _collector.reset(self._token)


def log_request(
    source: str, url: str, status: int | None, elapsed_ms: float, raw_count: int, kept_count: int
) -> None:
    print(f"[{source}] GET {url} -> status={status} elapsed={elapsed_ms:.0f}ms raw={raw_count} kept={kept_count}")
    entries = _collector.get()
    if entries is not None:
        entries.append({
            "source": source,
            "url": url,
            "status": status,
            "elapsed_ms": round(elapsed_ms, 1),
            "raw_count": raw_count,
            "kept_count": kept_count,
        })


def _demo() -> None:
    log_request("test", "https://x.test", 200, 12.3, 5, 3)  # no-op fuera de capture

    with capture() as entries:
        log_request("test", "https://x.test/1", 200, 5.0, 2, 2)
        log_request("test", "https://x.test/2", 404, 1.0, 0, 0)
    assert len(entries) == 2
    assert entries[0]["url"] == "https://x.test/1"
    assert entries[1]["status"] == 404

    with capture() as entries2:
        pass
    assert entries2 == []

    print("scraper debug self-check OK")


if __name__ == "__main__":
    _demo()
