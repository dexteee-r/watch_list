"""Accès au catalogue PARTAGÉ (shows + episodes). Upserts idempotents."""
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from ..models import Episode, EpisodeWatch, Show, UserShow


async def get_show_by_tvmaze(db: AsyncSession, tvmaze_id: int) -> Show | None:
    result = await db.execute(select(Show).where(Show.tvmaze_id == tvmaze_id))
    return result.scalar_one_or_none()


async def get_show_by_id(db: AsyncSession, show_id: int) -> Show | None:
    return await db.get(Show, show_id)


async def insert_show(db: AsyncSession, payload: dict) -> int:
    """Insère la série si absente, renvoie son id (idempotent sur tvmaze_id)."""
    stmt = (
        insert(Show)
        .values(**payload)
        .on_conflict_do_nothing(index_elements=["tvmaze_id"])
        .returning(Show.id)
    )
    show_id = (await db.execute(stmt)).scalar_one_or_none()
    if show_id is None:  # déjà présente (course concurrente) → relecture
        show_id = (
            await db.execute(select(Show.id).where(Show.tvmaze_id == payload["tvmaze_id"]))
        ).scalar_one()
    return show_id


async def insert_episodes(db: AsyncSession, show_id: int, payloads: list[dict]) -> None:
    if not payloads:
        return
    rows = [{**p, "show_id": show_id} for p in payloads]
    stmt = insert(Episode).values(rows).on_conflict_do_nothing(
        index_elements=["show_id", "season", "number"]
    )
    await db.execute(stmt)


async def followed_shows(db: AsyncSession) -> list[Show]:
    """Séries suivies par au moins un utilisateur."""
    stmt = select(Show).where(Show.id.in_(select(UserShow.show_id))).order_by(Show.id)
    return list(await db.scalars(stmt))


async def update_show(
    db: AsyncSession, show: Show, payload: dict, episodes: list[dict], now: datetime
) -> None:
    """Aligne une série du catalogue et ses épisodes sur TVmaze, sans perdre d'épisode vu."""
    for field, value in payload.items():
        setattr(show, field, value)
    show.updated_at = now

    known = {
        (e.season, e.number): e
        for e in await db.scalars(select(Episode).where(Episode.show_id == show.id))
    }
    used_ids = {e.tvmaze_episode_id for e in known.values()}
    for ep in episodes:
        current = known.pop((ep["season"], ep["number"]), None)
        if current is not None:
            current.name, current.airdate, current.runtime = ep["name"], ep["airdate"], ep["runtime"]
            continue
        # Épisode renuméroté par TVmaze : son identifiant (unique) est encore pris.
        tvmaze_id = None if ep["tvmaze_episode_id"] in used_ids else ep["tvmaze_episode_id"]
        db.add(Episode(**{**ep, "tvmaze_episode_id": tvmaze_id}, show_id=show.id))

    # Restent les épisodes disparus de TVmaze : on ne retire que ceux que personne n'a vus.
    if episodes and known:
        gone = [e.id for e in known.values()]
        seen = set(
            await db.scalars(
                select(EpisodeWatch.episode_id).where(EpisodeWatch.episode_id.in_(gone))
            )
        )
        for episode in known.values():
            if episode.id not in seen:
                await db.delete(episode)
    await db.flush()
