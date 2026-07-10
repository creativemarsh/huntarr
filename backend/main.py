from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from controllers.llm.controller import router as config_router
from controllers.cv.controller import router as cv_router
from controllers.search.controller import router as search_router
from controllers.scraper.controller import router as scraper_router
from controllers.ia.controller import router as ia_router
from controllers.documentos.controller import router as documentos_router
from controllers.seguimiento.controller import router as seguimiento_router
from controllers.dashboard.controller import router as dashboard_router

app = FastAPI(title="Huntarr API")

app.add_middleware(
    CORSMiddleware,
    # ponytail: wildcard is fine here — no cookies/credentials are used, and this
    # is a single-user local tool, not a multi-tenant service.
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(config_router, prefix="/api")
app.include_router(cv_router, prefix="/api")
app.include_router(search_router, prefix="/api")
app.include_router(scraper_router, prefix="/api")
app.include_router(ia_router, prefix="/api")
app.include_router(documentos_router, prefix="/api")
app.include_router(seguimiento_router, prefix="/api")
app.include_router(dashboard_router, prefix="/api")
