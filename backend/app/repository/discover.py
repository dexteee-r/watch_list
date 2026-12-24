"""Recherche dans la copie de l'index TVmaze (page Découvrir) : filtres, tri, pagination."""
from datetime import date, datetime

from sqlalchemy import case, delete, extract, func, insert, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..models import CatalogShow
from ..services.tvmaze import INDEX_PAGE_SIZE

# TVmaze ne dit pas combien de personnes ont noté une série : un 10 peut venir d'un seul
# avis. Le tri par note place donc d'abord les séries les plus suivies.
WELL_KNOWN = 95


def _order(sort: str) -> list:
    c = CatalogShow
    # « En A » et « en Z » : alphabet latin d'abord, puis chiffres, symboles, autres écritures.
    starts_with_letter = case((c.name.op("~")("^[A-Za-zÀ-ÖØ-öø-ÿ]"), 0), else_=1)
    not_out_yet = case((c.premiered <= date.today(), 0), else_=1)
    orders = {
        "popularity": [c.weight.desc(), c.rating.desc().nulls_last()],
        "rating": [
            case((c.weight >= WELL_KNOWN, 0), else_=1),
            c.rating.desc().nulls_last(),
            c.weight.desc(),
        ],
        # Les séries annoncées mais pas encore sorties passent après.
        "year_desc": [not_out_yet, c.premiered.desc().nulls_last(), c.weight.desc()],
        "year_asc": [c.premiered.asc().nulls_last(), c.weight.desc()],
        "name_asc": [starts_with_letter, func.lower(c.name).asc()],
        "name_desc": [starts_with_letter, func.lower(c.name).desc()],
    }
    # L'id départage les ex æquo : sans lui, une série pourrait revenir d'une page à l'autre.
    return [*orders[sort], c.tvmaze_id]


async def search(
    db: AsyncSession,
    *,
    genre: str | None,
    type_: str | None,
    year: int | None,
    language: str | None,
    air_status: str | None,
    sort: str,
    offset: int,
    limit: int,
) -> tuple[int, list[CatalogShow]]:
    c = CatalogShow
    where = []
    if genre:
        where.append(c.genres.any(genre))
    if type_:
        where.append(c.type == type_)
    if year:
        where.append(c.premiered.between(date(year, 1, 1), date(year, 12, 31)))
    if language:
        where.append(c.language == language)
    if air_status:
        where.append(c.air_status == air_status)

    total = await db.scalar(select(func.count()).select_from(c).where(*where))
    rows = await db.scalars(
        select(c).where(*where).order_by(*_order(sort)).offset(offset).limit(limit)
    )
    return total, list(rows)


async def facets(db: AsyncSession) -> dict[str, list]:
    """Valeurs présentes dans le catalogue, pour remplir les menus de filtres."""

    async def distinct(column) -> list:
        values = await db.scalars(select(column).distinct())
        return sorted(v for v in values if v is not None)

    c = CatalogShow
    years = await distinct(extract("year", c.premiered))
    return {
        "genres": await distinct(func.unnest(c.genres)),
        "types": await distinct(c.type),
        "languages": await distinct(c.language),
        "statuses": await distinct(c.air_status),
        "years": [int(y) for y in reversed(years)],
    }


async def fresh_pages(db: AsyncSession, since: datetime) -> set[int]:
    """Pages de l'index déjà copiées depuis `since`."""
    page = func.div(CatalogShow.tvmaze_id, INDEX_PAGE_SIZE)
    rows = await db.scalars(
        select(page).group_by(page).having(func.min(CatalogShow.refreshed_at) >= since)
    )
    return {int(p) for p in rows}


async def replace_page(db: AsyncSession, page: int, rows: list[dict]) -> None:
    """Remplace une page entière : une série retirée de TVmaze disparaît aussi d'ici."""
    first = page * INDEX_PAGE_SIZE
    await db.execute(
        delete(CatalogShow).where(
            CatalogShow.tvmaze_id >= first, CatalogShow.tvmaze_id < first + INDEX_PAGE_SIZE
        )
    )
    if rows:
        await db.execute(insert(CatalogShow), rows)
