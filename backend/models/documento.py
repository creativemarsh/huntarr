from pydantic import BaseModel, field_validator

from models.profile import EducacionItem, ExperienciaItem, ProyectoItem


class DocumentoDraft(BaseModel):
    oferta_id: str
    idioma: str = "es"
    resumen_perfil: str = ""
    experiencia: list[ExperienciaItem] = []
    educacion: list[EducacionItem] = []
    proyectos: list[ProyectoItem] = []
    skills: list[str] = []
    carta: str = ""
    generated_at: str = ""
    edited: bool = False

    @field_validator("experiencia", "educacion", "proyectos", "skills", mode="before")
    @classmethod
    def coerce_to_list(cls, v):
        return v if isinstance(v, list) else []
