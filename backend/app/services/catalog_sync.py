"""Tâches de fond qui suivent TVmaze.

- `sync_index` : copie de tout l'index (~83 000 séries avec affiche) pour Découvrir. TVmaze ne
  sait ni le filtrer ni le trier. La copie avance page par page : interrompue, elle reprend
  là où elle en était.
- `sync_followed` : épisodes des séries suivies, pour que les nouvelles saisons arrivent, et
  réouverture des séries terminées qui reprennent.
"""
import asyncio
import logging
from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from ..db import AsyncSessionLocal
from ..models import Show
from ..repository import catalog, discover, tracking
from . import tvmaze

log = logging.getLogger("watchlist.catalog")

MAX_AGE = timedelta(hours=24)  # TVmaze ne renouvelle lui-même son index qu'une fois par jour
CHECK_EVERY = 3600  # s
# TVmaze garde ses réponses en cache une heure : une série modifiée juste avant notre dernier
# passage a pu nous être servie dans son ancien état. On la relit donc.
CACHE_MARGIN = timedelta(hours=2)
PAUSE = 0.5  # s entre deux pages : TVmaze accepte 20 requêtes par 10 s


async def sync_index(pause: float = PAUSE) -> int:
    """Copie les pages absentes ou trop vieilles. Renvoie le nombre de pages copiées."""
    now = datetime.now(timezone.utc)
    async with AsyncSessionLocal() as db:
        fresh = await discover.fresh_pages(db, now - MAX_AGE)
    copied = page = 0
    while True:
        if page not in fresh:
            shows = await tvmaze.fetch_index_page(page)
            if shows is None:  # après la dernière page
                return copied
            async with AsyncSessionLocal() as db:
                await discover.replace_page(db, page, tvmaze.build_catalog_rows(shows, now))
                await db.commit()
            copied += 1
            await asyncio.sleep(pause)
        page += 1


async def refresh_show(db: AsyncSession, show: Show) -> None:
    """Relit une série et ses épisodes sur TVmaze (sans commit)."""
    details, raw = await tvmaze.fetch_show_and_episodes(show.tvmaze_id)
    episodes = tvmaze.build_episode_payloads(raw)
    seasons = max((e["season"] for e in episodes), default=0)
    payload = tvmaze.build_show_payload(details, seasons, len(episodes))
    await catalog.update_show(db, show, payload, episodes, datetime.now(timezone.utc))


async def sync_followed(pause: float = PAUSE) -> tuple[int, int]:
    """Relit les séries suivies que TVmaze a modifiées, puis rouvre les séries terminées qui
    ont un nouvel épisode. Renvoie (séries relues, suivis rouverts)."""
    refreshed = 0
    try:
        updates = await tvmaze.fetch_updates()
        async with AsyncSessionLocal() as db:
            for show in await catalog.followed_shows(db):
                changed = updates.get(show.tvmaze_id, 0)
                if changed <= (show.updated_at - CACHE_MARGIN).timestamp():
                    continue
                try:
                    await refresh_show(db, show)
                except httpx.HTTPError as err:  # une série en échec ne bloque pas les autres
                    log.warning("Série %s non relue : %s", show.tvmaze_id, err)
                    continue
                await db.commit()
                refreshed += 1
                await asyncio.sleep(pause)
    finally:
        # Même si TVmaze est en panne : un épisode déjà connu a pu sortir aujourd'hui.
        async with AsyncSessionLocal() as db:
            reopened = await tracking.reopen_completed(db)
            await db.commit()
    return refreshed, reopened


async def run_forever() -> None:
    while True:
        # Les séries suivies d'abord : la première copie de l'index prend plusieurs minutes.
        for name, task in (("Séries suivies", sync_followed), ("Index", sync_index)):
            try:
                log.info("%s : %s", name, await task())
            except Exception:  # TVmaze ou base indisponible : on garde l'existant et on réessaie
                log.exception("%s : interrompu, nouvel essai plus tard.", name)
        await asyncio.sleep(CHECK_EVERY)
