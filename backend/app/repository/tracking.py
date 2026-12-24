"""Accès aux données PRIVÉES de suivi (user_shows + episode_watches).

Toutes les fonctions sont scopées par `user_id` : c'est ici que se fait l'isolation
des données entre utilisateurs (l'équivalent de la RLS Supabase, au niveau applicatif).
"""
from datetime import date, datetime, timezone

from sqlalchemy import Date, cast, delete, exists, func, literal, or_, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from ..models import Episode, EpisodeWatch, Show, UserShow


def _today() -> date:
    """Jour UTC, comme la fiche côté navigateur."""
    return datetime.now(timezone.utc).date()


def _is_out():
    """Épisode déjà diffusé. Sans date connue, on le suppose sorti (vieilles séries)."""
    return or_(Episode.airdate.is_(None), Episode.airdate <= _today())


async def list_with_watched(db: AsyncSession, user_id: int) -> list[tuple]:
    """(Show, UserShow, nombre d'épisodes vus) par série suivie.
    2 requêtes, pas de N+1."""
    shows_stmt = (
        select(Show, UserShow)
        .join(UserShow, UserShow.show_id == Show.id)
        .where(UserShow.user_id == user_id)
        .order_by(UserShow.added_at.desc())
    )
    rows = (await db.execute(shows_stmt)).all()

    counts_stmt = (
        select(Episode.show_id, func.count())
        .join(EpisodeWatch, EpisodeWatch.episode_id == Episode.id)
        .where(EpisodeWatch.user_id == user_id)
        .group_by(Episode.show_id)
    )
    counts = dict((await db.execute(counts_stmt)).all())

    return [(show, user_show, counts.get(show.id, 0)) for show, user_show in rows]


async def get_by_tvmaze(db: AsyncSession, user_id: int, tvmaze_id: int):
    """Row (Show, UserShow) de la série suivie, ou None."""
    stmt = (
        select(Show, UserShow)
        .join(UserShow, UserShow.show_id == Show.id)
        .where(UserShow.user_id == user_id, Show.tvmaze_id == tvmaze_id)
    )
    return (await db.execute(stmt)).first()


async def get_user_show(db: AsyncSession, user_id: int, show_id: int) -> UserShow | None:
    stmt = select(UserShow).where(UserShow.user_id == user_id, UserShow.show_id == show_id)
    return (await db.execute(stmt)).scalar_one_or_none()


async def create_user_show(
    db: AsyncSession, user_id: int, show_id: int, status: str
) -> UserShow:
    user_show = UserShow(user_id=user_id, show_id=show_id, status=status)
    db.add(user_show)
    await db.flush()
    await db.refresh(user_show)  # charge added_at (server_default)
    return user_show


async def delete_user_show(db: AsyncSession, user_id: int, show_id: int) -> None:
    # supprime d'abord les épisodes vus PAR CET utilisateur pour cette série
    episode_ids = select(Episode.id).where(Episode.show_id == show_id)
    await db.execute(
        delete(EpisodeWatch).where(
            EpisodeWatch.user_id == user_id, EpisodeWatch.episode_id.in_(episode_ids)
        )
    )
    await db.execute(
        delete(UserShow).where(UserShow.user_id == user_id, UserShow.show_id == show_id)
    )


async def count_watched(db: AsyncSession, user_id: int, show_id: int) -> int:
    stmt = (
        select(func.count())
        .select_from(EpisodeWatch)
        .join(Episode, Episode.id == EpisodeWatch.episode_id)
        .where(EpisodeWatch.user_id == user_id, Episode.show_id == show_id)
    )
    return (await db.execute(stmt)).scalar_one()


async def get_progress(db: AsyncSession, user_id: int, show_id: int) -> list[dict]:
    stmt = (
        select(Episode.season, Episode.number)
        .join(EpisodeWatch, EpisodeWatch.episode_id == Episode.id)
        .where(EpisodeWatch.user_id == user_id, Episode.show_id == show_id)
    )
    return [{"season": s, "episode": n} for s, n in (await db.execute(stmt)).all()]


async def find_episode(
    db: AsyncSession, show_id: int, season: int, number: int
) -> Episode | None:
    stmt = select(Episode).where(
        Episode.show_id == show_id, Episode.season == season, Episode.number == number
    )
    return (await db.execute(stmt)).scalar_one_or_none()


async def find_next_unwatched(db: AsyncSession, user_id: int, show_id: int) -> Episode | None:
    """Prochain épisode sorti et non vu (le plus petit season/number), ou None."""
    watched_ids = select(EpisodeWatch.episode_id).where(EpisodeWatch.user_id == user_id)
    stmt = (
        select(Episode)
        .where(Episode.show_id == show_id, Episode.id.notin_(watched_ids), _is_out())
        .order_by(Episode.season, Episode.number)
        .limit(1)
    )
    return (await db.execute(stmt)).scalar_one_or_none()


async def next_unwatched_by_show(db: AsyncSession, user_id: int) -> dict[int, Episode]:
    """{show_id: prochain épisode sorti et non vu} pour toutes les séries suivies.
    1 requête (DISTINCT ON) ; une série entièrement vue est absente du résultat."""
    watched_ids = select(EpisodeWatch.episode_id).where(EpisodeWatch.user_id == user_id)
    stmt = (
        select(Episode)
        .join(UserShow, UserShow.show_id == Episode.show_id)
        .where(UserShow.user_id == user_id, Episode.id.notin_(watched_ids), _is_out())
        .distinct(Episode.show_id)
        .order_by(Episode.show_id, Episode.season, Episode.number)
    )
    return {e.show_id: e for e in (await db.execute(stmt)).scalars()}


async def mark_watched(db: AsyncSession, user_id: int, episode_id: int) -> None:
    stmt = (
        insert(EpisodeWatch)
        .values(user_id=user_id, episode_id=episode_id)
        .on_conflict_do_nothing(index_elements=["user_id", "episode_id"])
    )
    await db.execute(stmt)


async def unmark_watched(db: AsyncSession, user_id: int, episode_id: int) -> None:
    await db.execute(
        delete(EpisodeWatch).where(
            EpisodeWatch.user_id == user_id, EpisodeWatch.episode_id == episode_id
        )
    )


async def count_episodes(db: AsyncSession, show_id: int) -> int:
    """Nombre total d'épisodes au catalogue pour une série, y compris ceux à venir."""
    stmt = select(func.count()).select_from(Episode).where(Episode.show_id == show_id)
    return (await db.execute(stmt)).scalar_one()


async def mark_all_watched(db: AsyncSession, user_id: int, show_id: int) -> None:
    """Marque vus tous les épisodes déjà sortis de la série (idempotent)."""
    stmt = (
        insert(EpisodeWatch)
        .from_select(
            ["user_id", "episode_id"],
            select(literal(user_id), Episode.id).where(Episode.show_id == show_id, _is_out()),
        )
        .on_conflict_do_nothing(index_elements=["user_id", "episode_id"])
    )
    await db.execute(stmt)


async def schedule(
    db: AsyncSession, user_id: int, show_id: int | None = None
) -> dict[int, tuple[int, date | None]]:
    """{show_id: (nombre d'épisodes sortis, date du prochain à venir)} des séries suivies."""
    stmt = (
        select(
            Episode.show_id,
            func.count().filter(_is_out()),
            func.min(Episode.airdate).filter(Episode.airdate > _today()),
        )
        .join(UserShow, UserShow.show_id == Episode.show_id)
        .where(UserShow.user_id == user_id)
        .group_by(Episode.show_id)
    )
    if show_id is not None:
        stmt = stmt.where(Episode.show_id == show_id)
    return {sid: (out, upcoming) for sid, out, upcoming in (await db.execute(stmt)).all()}


async def reopen_completed(db: AsyncSession) -> int:
    """« Terminé » → « En cours » quand un NOUVEL épisode est sorti. Renvoie le nombre de suivis
    rouverts (tous utilisateurs confondus).

    Nouveau = arrivé au catalogue, ou diffusé, après le dernier épisode coché. Un ancien
    épisode décoché à la main ne rouvre donc pas la série.
    """
    last_watch = (
        select(func.max(EpisodeWatch.watched_at))
        .join(Episode, Episode.id == EpisodeWatch.episode_id)
        .where(EpisodeWatch.user_id == UserShow.user_id, Episode.show_id == UserShow.show_id)
        .correlate(UserShow)
        .scalar_subquery()
    )
    watched = exists().where(
        EpisodeWatch.user_id == UserShow.user_id, EpisodeWatch.episode_id == Episode.id
    )
    new_episode = (
        exists()
        .where(
            Episode.show_id == UserShow.show_id,
            Episode.airdate <= _today(),
            ~watched.correlate(UserShow, Episode),
            or_(Episode.created_at > last_watch, Episode.airdate > cast(last_watch, Date)),
        )
        .correlate(UserShow)
    )
    result = await db.execute(
        update(UserShow)
        .where(UserShow.status == "completed", new_episode)
        .values(status="watching", finished_at=None)
        .execution_options(synchronize_session=False)
    )
    return result.rowcount
