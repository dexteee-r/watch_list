"""Nouvelle saison : épisodes rafraîchis, et séries « Terminé » qui repassent « En cours »."""
from datetime import datetime, timedelta, timezone

import httpx
import pytest
from sqlalchemy import select, update

from app.db import AsyncSessionLocal
from app.models import Episode, EpisodeWatch, Show, UserShow
from app.services import catalog_sync, tvmaze
from tests.conftest import login_token

TODAY = datetime.now(timezone.utc).date()


def _day(offset):
    return (TODAY + timedelta(days=offset)).isoformat()


def _ep(id_, season, number, airdate="2020-01-01", name=None):
    return {"id": id_, "season": season, "number": number, "name": name or f"E{id_}",
            "airdate": airdate, "runtime": 50}


@pytest.fixture
def remote(monkeypatch):
    """TVmaze simulé : `remote.episodes` et `remote.stamp` se changent en cours de test."""

    class Remote:
        episodes = [_ep(1, 1, 1), _ep(2, 1, 2)]
        stamp = 0
        reads = 0

        def publish(self, *episodes):
            self.episodes = list(episodes)
            self.stamp = int(datetime.now(timezone.utc).timestamp())

    r = Remote()

    async def fake_show(tid):
        r.reads += 1
        return {"id": tid, "name": "Reprise", "image": {}, "status": "Running"}, r.episodes

    async def fake_updates():
        return {500: r.stamp}

    monkeypatch.setattr(tvmaze, "fetch_show_and_episodes", fake_show)
    monkeypatch.setattr(tvmaze, "fetch_updates", fake_updates)
    return r


async def _follow(client, make_user, status="completed", email="n@example.com"):
    h = await login_token(client, await make_user(email=email))
    await client.post("/api/shows", json={"tvmaze_id": 500}, headers=h)
    await client.patch("/api/shows/500", json={"status": status}, headers=h)
    # Terminée il y a un mois.
    past = datetime.now(timezone.utc) - timedelta(days=30)
    async with AsyncSessionLocal() as db:
        await db.execute(update(EpisodeWatch).values(watched_at=past))
        await db.execute(update(Episode).values(created_at=past))
        await db.execute(update(Show).values(updated_at=past))
        await db.commit()
    return h


async def _get(client, h):
    return (await client.get("/api/shows/500", headers=h)).json()


async def test_new_season_reopens_completed_show(client, make_user, remote):
    h = await _follow(client, make_user)
    assert (await _get(client, h))["finished_at"] is not None
    remote.publish(*remote.episodes, _ep(3, 2, 1, _day(-1)), _ep(4, 2, 2, _day(6)))

    assert await catalog_sync.sync_followed(pause=0) == (1, 1)
    s = await _get(client, h)
    assert (s["status"], s["finished_at"]) == ("watching", None)
    assert (s["next_season"], s["next_episode"], s["next_airdate"]) == (2, 1, _day(6))
    assert (s["watched"], s["total_episodes"]) == (2, 3)  # l'épisode à venir ne compte pas
    assert s["started_at"] is not None
    assert (await client.get("/api/shows", headers=h)).json() == [s]


async def test_announced_season_waits_for_its_release(client, make_user, remote):
    h = await _follow(client, make_user)
    remote.publish(*remote.episodes, _ep(3, 2, 1, _day(10)))
    assert await catalog_sync.sync_followed(pause=0) == (1, 0)
    s = await _get(client, h)
    assert (s["status"], s["next_season"], s["next_airdate"]) == ("completed", None, _day(10))

    # Le jour de la sortie, sans aucune modification côté TVmaze.
    remote.stamp = 0
    async with AsyncSessionLocal() as db:
        await db.execute(
            update(Episode).where(Episode.season == 2).values(airdate=TODAY)
        )
        await db.commit()
    assert (await catalog_sync.sync_followed(pause=0))[1] == 1
    assert (await _get(client, h))["status"] == "watching"


async def test_completing_does_not_mark_future_episodes(client, make_user, remote):
    remote.episodes = [_ep(1, 1, 1), _ep(2, 2, 1, _day(5))]
    h = await _follow(client, make_user)
    assert (await _get(client, h))["watched"] == 1
    # Déjà au catalogue au moment de terminer : la sortie rouvre quand même la série.
    async with AsyncSessionLocal() as db:
        await db.execute(update(Episode).where(Episode.season == 2).values(airdate=TODAY))
        await db.commit()
    assert (await catalog_sync.sync_followed(pause=0))[1] == 1


async def test_unchecked_old_episode_does_not_reopen(client, make_user, remote):
    h = await _follow(client, make_user)
    await client.delete("/api/shows/500/progress/1/1", headers=h)
    assert (await catalog_sync.sync_followed(pause=0))[1] == 0
    assert (await _get(client, h))["status"] == "completed"


async def test_only_completed_shows_are_reopened(client, make_user, remote):
    dropped = await _follow(client, make_user, "completed", "a@example.com")
    await client.patch("/api/shows/500", json={"status": "dropped"}, headers=dropped)
    done = await login_token(client, await make_user(email="b@example.com"))
    await client.post("/api/shows", json={"tvmaze_id": 500}, headers=done)
    await client.patch("/api/shows/500", json={"status": "completed"}, headers=done)
    remote.publish(*remote.episodes, _ep(3, 2, 1, _day(0)))
    assert await catalog_sync.sync_followed(pause=0) == (1, 1)
    assert (await _get(client, dropped))["status"] == "dropped"
    assert (await _get(client, done))["status"] == "watching"
    # Terminée de nouveau : elle le reste.
    await client.patch("/api/shows/500", json={"status": "completed"}, headers=done)
    assert (await catalog_sync.sync_followed(pause=0))[1] == 0
    assert (await _get(client, done))["status"] == "completed"


async def test_waiting_for_next_episode_is_not_finished(client, make_user, remote):
    remote.episodes = [_ep(1, 1, 1), _ep(2, 1, 2, _day(7))]
    h = await _follow(client, make_user, "watching")
    r = (await client.post("/api/shows/500/progress/next", headers=h)).json()
    assert (r["watched"], r["total"], r["status"], r["next_season"]) == (1, 1, "watching", None)
    assert r["next_airdate"] == _day(7)
    # Rien de sorti à cocher : l'épisode à venir n'est pas marqué.
    assert (await client.post("/api/shows/500/progress/next", headers=h)).json()["watched"] == 1


async def test_refresh_updates_renumbers_and_removes(client, make_user, remote):
    h = await _follow(client, make_user)
    await client.delete("/api/shows/500/progress/1/2", headers=h)
    # E1 renommé ; l'id 2 passe de S1E2 à S2E1 ; S1E2 (non vu) disparaît.
    remote.publish(_ep(1, 1, 1, name="Pilote"), _ep(2, 2, 1))
    assert (await catalog_sync.sync_followed(pause=0))[0] == 1
    async with AsyncSessionLocal() as db:
        rows = (await db.execute(select(Episode.season, Episode.number, Episode.name))).all()
    assert sorted(rows) == [(1, 1, "Pilote"), (2, 1, "E2")]


async def test_seen_episode_survives_removal(client, make_user, remote):
    h = await _follow(client, make_user)
    remote.publish(_ep(1, 1, 1))
    await catalog_sync.sync_followed(pause=0)
    assert (await _get(client, h))["watched"] == 2


async def test_unchanged_show_is_not_read_again(client, make_user, remote):
    await _follow(client, make_user)
    before = remote.reads
    assert await catalog_sync.sync_followed(pause=0) == (0, 0)
    assert remote.reads == before


async def test_reopens_even_if_tvmaze_is_down(client, make_user, remote, monkeypatch):
    h = await _follow(client, make_user)
    async with AsyncSessionLocal() as db:
        show_id = (await db.execute(update(UserShow).values(rewatch=False).returning(UserShow.show_id))).scalar_one()
        db.add(Episode(show_id=show_id, season=2, number=1, airdate=TODAY))
        await db.commit()

    async def down():
        raise httpx.ConnectError("hors ligne")

    monkeypatch.setattr(tvmaze, "fetch_updates", down)
    with pytest.raises(httpx.ConnectError):
        await catalog_sync.sync_followed(pause=0)
    assert (await _get(client, h))["status"] == "watching"


async def test_marking_brand_new_episode_refreshes_catalog(client, make_user, remote):
    h = await _follow(client, make_user, "watching")
    remote.publish(*remote.episodes, _ep(3, 2, 1, _day(0)))
    r = await client.post("/api/shows/500/progress", json={"season": 2, "episode": 1}, headers=h)
    assert r.status_code == 204
    reads = remote.reads
    r = await client.post("/api/shows/500/progress", json={"season": 9, "episode": 9}, headers=h)
    assert r.status_code == 404 and remote.reads == reads  # pas de relecture en rafale
