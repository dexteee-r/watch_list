"""Client TVmaze côté serveur (httpx) + transformation en payloads pour le catalogue.

C'est ici que le serveur devient la source autoritaire des métadonnées : à l'ajout
d'une série, on récupère détails + épisodes depuis TVmaze et on les stocke.
"""
import asyncio
from datetime import date, datetime

import httpx

_BASE = "https://api.tvmaze.com"
INDEX_PAGE_SIZE = 250  # la page N de l'index contient les ids N×250 à N×250+249


def _parse_date(value: str | None) -> date | None:
    if not value:
        return None
    try:
        return date.fromisoformat(value)
    except ValueError:
        return None


async def fetch_show_and_episodes(tvmaze_id: int) -> tuple[dict, list[dict]]:
    """Récupère (détails, épisodes) d'une série. Lève httpx.HTTPStatusError si 4xx/5xx."""
    async with httpx.AsyncClient(timeout=10) as client:
        show_resp = await client.get(f"{_BASE}/shows/{tvmaze_id}")
        show_resp.raise_for_status()
        eps_resp = await client.get(f"{_BASE}/shows/{tvmaze_id}/episodes")
        eps_resp.raise_for_status()
    return show_resp.json(), eps_resp.json()


def build_episode_payloads(episodes: list[dict]) -> list[dict]:
    """Épisodes → lignes catalogue. Ignore les specials sans numéro (clé = season+number)."""
    payloads = []
    for ep in episodes:
        number = ep.get("number")
        if number is None:
            continue
        payloads.append(
            {
                "tvmaze_episode_id": ep.get("id"),
                "season": ep.get("season"),
                "number": number,
                "name": ep.get("name"),
                "airdate": _parse_date(ep.get("airdate")),
                "runtime": ep.get("runtime"),
            }
        )
    return payloads


def build_show_payload(details: dict, total_seasons: int, total_episodes: int) -> dict:
    image = details.get("image") or {}
    return {
        "tvmaze_id": details["id"],
        "name": details["name"],
        "poster_url": image.get("medium"),
        "premiered": _parse_date(details.get("premiered")),
        "ended": _parse_date(details.get("ended")),
        "tvmaze_status": details.get("status"),
        "genres": details.get("genres") or [],
        "total_seasons": total_seasons,
        "total_episodes": total_episodes,
        "summary": details.get("summary"),
    }


async def fetch_index_page(page: int) -> list[dict] | None:
    """Une page de l'index des séries, ou None après la dernière."""
    async with httpx.AsyncClient(timeout=30) as client:
        for _ in range(6):
            resp = await client.get(f"{_BASE}/shows", params={"page": page})
            if resp.status_code != httpx.codes.TOO_MANY_REQUESTS:
                break
            await asyncio.sleep(10)  # quota : 20 requêtes par 10 s
    if resp.status_code == httpx.codes.NOT_FOUND:
        return None
    resp.raise_for_status()
    return resp.json()


def build_catalog_rows(shows: list[dict], refreshed_at: datetime) -> list[dict]:
    """Séries de l'index → lignes `catalog_shows`. Sans affiche, rien à montrer : ignorée."""
    return [
        {
            "tvmaze_id": s["id"],
            "name": s["name"],
            "poster_url": s["image"]["medium"],
            "premiered": _parse_date(s.get("premiered")),
            "genres": s.get("genres") or [],
            "type": s.get("type"),
            "language": s.get("language"),
            "air_status": s.get("status"),
            "rating": (s.get("rating") or {}).get("average"),
            "weight": s.get("weight") or 0,
            "refreshed_at": refreshed_at,
        }
        for s in shows
        if s.get("name") and (s.get("image") or {}).get("medium")
    ]


async def fetch_updates() -> dict[int, int]:
    """{id de série: horodatage de sa dernière modification sur TVmaze}, pour toutes les séries."""
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.get(f"{_BASE}/updates/shows")
        resp.raise_for_status()
    return {int(show_id): stamp for show_id, stamp in resp.json().items()}
