"""Tâche de fond : garde une copie de l'index TVmaze (~83 000 séries avec affiche).

TVmaze ne sait ni filtrer ni trier son index ; Découvrir a donc besoin de l'avoir en
entier. La copie avance page par page : interrompue, elle reprend là où elle en était.
"""
import asyncio
import logging
from datetime import datetime, timedelta, timezone

from ..db import AsyncSessionLocal
from ..repository import discover
from . import tvmaze

log = logging.getLogger("watchlist.catalog")

MAX_AGE = timedelta(hours=24)  # TVmaze ne renouvelle lui-même son index qu'une fois par jour
CHECK_EVERY = 3600  # s
PAUSE = 0.5  # s entre deux pages : TVmaze accepte 20 requêtes par 10 s


async def sync_once(pause: float = PAUSE) -> int:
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


async def run_forever() -> None:
    while True:
        try:
            copied = await sync_once()
            if copied:
                log.info("Catalogue TVmaze : %d pages copiées.", copied)
        except Exception:  # TVmaze ou base indisponible : on garde l'existant et on réessaie
            log.exception("Catalogue TVmaze : copie interrompue, nouvel essai plus tard.")
        await asyncio.sleep(CHECK_EVERY)
