"""Schémas Pydantic d'entrée/sortie (validation + sérialisation HTTP)."""
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, EmailStr, field_validator

from .models import STATUSES


def _normalize_email(value: str) -> str:
    return value.strip().lower()


def _validate_status(value: str) -> str:
    if value not in STATUSES:
        raise ValueError(f"Statut invalide (attendu : {', '.join(STATUSES)}).")
    return value


MIN_PASSWORD_LENGTH = 8


def _validate_optional_password(value: str | None) -> str | None:
    """Mot de passe choisi par l'admin. Vide/None → None (= généré côté serveur)."""
    if value is None or value == "":
        return None
    if len(value) < MIN_PASSWORD_LENGTH:
        raise ValueError(f"Le mot de passe doit faire au moins {MIN_PASSWORD_LENGTH} caractères.")
    return value


class LoginRequest(BaseModel):
    email: EmailStr
    password: str

    @field_validator("email")
    @classmethod
    def _lower(cls, v: str) -> str:
        return _normalize_email(v)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    is_admin: bool
    display_name: str | None = None
    created_at: datetime


class UserCreate(BaseModel):
    email: EmailStr
    is_admin: bool = False
    display_name: str | None = None
    password: str | None = None  # None/"" → mot de passe généré côté serveur

    @field_validator("email")
    @classmethod
    def _lower(cls, v: str) -> str:
        return _normalize_email(v)

    @field_validator("password")
    @classmethod
    def _pwd(cls, v: str | None) -> str | None:
        return _validate_optional_password(v)


class PasswordResetRequest(BaseModel):
    password: str | None = None  # None/"" → mot de passe généré côté serveur

    @field_validator("password")
    @classmethod
    def _pwd(cls, v: str | None) -> str | None:
        return _validate_optional_password(v)


class UserCreatedOut(BaseModel):
    """Renvoyé à la création : le mot de passe généré, montré UNE seule fois."""

    user: UserOut
    generated_password: str


class PasswordResetOut(BaseModel):
    user_id: int
    generated_password: str


# --- Données (séries / progression) ---


class ShowOut(BaseModel):
    """Série suivie par l'utilisateur (métadonnées catalogue + état perso + n° vus)."""

    tvmaze_id: int
    name: str
    poster_url: str | None = None
    total_seasons: int | None = None
    total_episodes: int = 0  # épisodes déjà sortis
    status: str
    added_at: datetime
    started_at: datetime | None = None
    finished_at: datetime | None = None
    started_unknown: bool = False
    finished_unknown: bool = False
    rewatch: bool = False
    watched: int = 0
    # Prochain épisode sorti et non vu (null si tout est vu).
    next_season: int | None = None
    next_episode: int | None = None
    next_airdate: date | None = None  # diffusion du prochain épisode à venir, si annoncée


class AddShowRequest(BaseModel):
    tvmaze_id: int
    status: str = "plan_to_watch"

    @field_validator("status")
    @classmethod
    def _status(cls, v: str) -> str:
        return _validate_status(v)


class ShowUpdate(BaseModel):
    """Mise à jour partielle d'une série suivie : statut, dates, « à revoir ».

    Les champs absents ne sont pas touchés ; un champ date envoyé à `null` l'efface.
    `*_unknown` à true efface la date et empêche son remplissage automatique ; envoyer
    une date l'annule.
    """

    status: str | None = None
    started_at: datetime | None = None
    finished_at: datetime | None = None
    started_unknown: bool | None = None
    finished_unknown: bool | None = None
    rewatch: bool | None = None

    @field_validator("status")
    @classmethod
    def _status(cls, v: str | None) -> str | None:
        return _validate_status(v) if v is not None else v


class ProgressItem(BaseModel):
    season: int
    episode: int


class MarkRequest(BaseModel):
    season: int
    episode: int


class QuickWatchOut(BaseModel):
    """Résultat d'un « +1 épisode » : épisode marqué (ou null si déjà tout vu) + progression."""

    watched: int
    total: int
    status: str  # peut être passé à « completed »
    season: int | None = None
    episode: int | None = None
    # Épisode à suivre APRÈS ce marquage (null si tout est vu).
    next_season: int | None = None
    next_episode: int | None = None
    next_airdate: date | None = None


class RatingItem(BaseModel):
    season: int
    rating: int


class RatingUpdate(BaseModel):
    rating: int

    @field_validator("rating")
    @classmethod
    def _rating(cls, v: int) -> int:
        if not 1 <= v <= 10:
            raise ValueError("La note doit être comprise entre 1 et 10.")
        return v


# --- Catalogue (Découvrir) ---
class CatalogItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    tvmaze_id: int
    name: str
    poster_url: str
    premiered: date | None


class CatalogPage(BaseModel):
    total: int
    items: list[CatalogItem]


class CatalogFacets(BaseModel):
    genres: list[str]
    types: list[str]
    languages: list[str]
    statuses: list[str]
    years: list[int]
