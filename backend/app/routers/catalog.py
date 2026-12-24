"""Catalogue de la page Découvrir : toutes les séries TVmaze, filtrables et triables."""
from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from ..db import get_db
from ..deps import get_current_user
from ..repository import discover
from ..schemas import CatalogFacets, CatalogPage

router = APIRouter(prefix="/catalog", tags=["catalog"], dependencies=[Depends(get_current_user)])

Sort = Literal["popularity", "rating", "year_desc", "year_asc", "name_asc", "name_desc"]


@router.get("", response_model=CatalogPage)
async def search_catalog(
    genre: str | None = None,
    type: str | None = None,
    year: int | None = Query(None, ge=1900, le=2100),
    language: str | None = None,
    status: str | None = None,
    sort: Sort = "popularity",
    offset: int = Query(0, ge=0, le=1_000_000),
    limit: int = Query(48, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
) -> dict:
    total, items = await discover.search(
        db,
        genre=genre,
        type_=type,
        year=year,
        language=language,
        air_status=status,
        sort=sort,
        offset=offset,
        limit=limit,
    )
    return {"total": total, "items": items}


@router.get("/facets", response_model=CatalogFacets)
async def catalog_facets(db: AsyncSession = Depends(get_db)) -> dict:
    return await discover.facets(db)
