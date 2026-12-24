"""Catalogue Découvrir : copie de l'index TVmaze (simulé), filtres, tri, pagination."""
from datetime import timedelta

import pytest

from app.services import catalog_sync, tvmaze
from tests.conftest import login_token


def _show(id_, name, premiered="2020-01-01", weight=50, rating=None, **extra):
    return {
        "id": id_, "name": name, "premiered": premiered, "weight": weight,
        "rating": {"average": rating}, "genres": ["Drama"], "type": "Scripted",
        "language": "English", "status": "Ended",
        "image": {"medium": f"https://static.tvmaze.com/{id_}.jpg"}, **extra,
    }


INDEX = {
    0: [
        _show(1, "Alpha", "2014-06-01", weight=100, rating=8.0),
        _show(2, "beta", "2026-03-01", weight=96, rating=9.0, genres=["Comedy", "Crime"]),
        _show(3, "Sans affiche", image=None),
        _show(4, "24", "2001-01-01", weight=10, rating=10.0, language="French"),
    ],
    # Page 1 (ids 250-499) : loin de la première, comme les séries récentes en vrai.
    1: [_show(300, "Gamma", "2099-01-01", weight=20, type="Animation", status="Running")],
}


@pytest.fixture
def index(monkeypatch):
    pages = {k: list(v) for k, v in INDEX.items()}
    asked = []

    async def fake(page):
        asked.append(page)
        return pages.get(page)

    monkeypatch.setattr(tvmaze, "fetch_index_page", fake)
    return pages, asked


async def _names(client, h, **params):
    r = await client.get("/api/catalog", params=params, headers=h)
    assert r.status_code == 200, r.text
    return [s["name"] for s in r.json()["items"]]


async def test_catalog_requires_login(client):
    assert (await client.get("/api/catalog")).status_code == 401
    assert (await client.get("/api/catalog/facets")).status_code == 401


async def test_filters_and_facets(client, make_user, index):
    h = await login_token(client, await make_user())
    assert await catalog_sync.sync_index(pause=0) == 2

    assert await _names(client, h) == ["Alpha", "beta", "Gamma", "24"]  # sans affiche : exclue
    assert await _names(client, h, year=2026) == ["beta"]
    assert await _names(client, h, genre="Crime") == ["beta"]
    assert await _names(client, h, language="French") == ["24"]
    assert await _names(client, h, type="Animation", status="Running") == ["Gamma"]
    assert await _names(client, h, year=1950) == []

    facets = (await client.get("/api/catalog/facets", headers=h)).json()
    assert facets["years"] == [2099, 2026, 2014, 2001]
    assert facets["genres"] == ["Comedy", "Crime", "Drama"]
    assert facets["statuses"] == ["Ended", "Running"]


async def test_sorts(client, make_user, index):
    h = await login_token(client, await make_user())
    await catalog_sync.sync_index(pause=0)
    # Le 10/10 d'une série confidentielle ne passe pas devant les séries connues.
    assert await _names(client, h, sort="rating") == ["beta", "Alpha", "24", "Gamma"]
    # Pas encore sortie → après les autres.
    assert await _names(client, h, sort="year_desc") == ["beta", "Alpha", "24", "Gamma"]
    assert await _names(client, h, sort="year_asc") == ["24", "Alpha", "beta", "Gamma"]
    assert await _names(client, h, sort="name_asc") == ["Alpha", "beta", "Gamma", "24"]
    assert await _names(client, h, sort="name_desc") == ["Gamma", "beta", "Alpha", "24"]


async def test_alphabetical_sorts_put_latin_titles_first(client, make_user, index):
    pages, _ = index
    pages[0] = [_show(1, "보컬 플레이"), _show(2, "Éric"), _show(3, "Zorro"), _show(4, "#1")]
    h = await login_token(client, await make_user())
    await catalog_sync.sync_index(pause=0)
    assert (await _names(client, h, sort="name_desc"))[-2:] in (["#1", "보컬 플레이"], ["보컬 플레이", "#1"])
    assert "Zorro" in (await _names(client, h, sort="name_desc"))[:2]


async def test_pagination_and_validation(client, make_user, index):
    h = await login_token(client, await make_user())
    await catalog_sync.sync_index(pause=0)
    r = await client.get("/api/catalog", params={"limit": 2, "offset": 2}, headers=h)
    assert r.json()["total"] == 4
    assert [s["name"] for s in r.json()["items"]] == ["Gamma", "24"]
    for bad in ({"limit": 1000}, {"offset": -1}, {"sort": "nimporte"}, {"year": 1}):
        r = await client.get("/api/catalog", params=bad, headers=h)
        assert r.status_code == 422, bad


async def test_sync_skips_fresh_pages_and_drops_removed_shows(client, make_user, index, monkeypatch):
    pages, asked = index
    h = await login_token(client, await make_user())
    await catalog_sync.sync_index(pause=0)
    asked.clear()
    assert await catalog_sync.sync_index(pause=0) == 0
    assert asked == [2]  # seule la page après la fin est redemandée

    pages[0] = pages[0][:1]
    monkeypatch.setattr(catalog_sync, "MAX_AGE", timedelta(seconds=-1))  # tout est périmé
    assert await catalog_sync.sync_index(pause=0) == 2
    assert await _names(client, h) == ["Alpha", "Gamma"]


async def test_sync_resumes_after_failure(client, make_user, index, monkeypatch):
    h = await login_token(client, await make_user())
    working = tvmaze.fetch_index_page

    async def breaks_on_second(page):
        if page == 1:
            raise RuntimeError("TVmaze injoignable")
        return await working(page)

    monkeypatch.setattr(tvmaze, "fetch_index_page", breaks_on_second)
    with pytest.raises(RuntimeError):
        await catalog_sync.sync_index(pause=0)
    assert "Alpha" in await _names(client, h)  # la première page est gardée

    monkeypatch.setattr(tvmaze, "fetch_index_page", working)
    assert await catalog_sync.sync_index(pause=0) == 1
    assert "Gamma" in await _names(client, h)
