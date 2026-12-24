"""« À revoir » : une marque à côté du statut, qui ne touche ni aux épisodes ni aux dates."""
from tests.conftest import login_token
from tests.test_dates import _patch, _setup, _show


async def test_rewatch_keeps_status_and_progress(client, make_user, monkeypatch):
    h = await _setup(client, make_user, monkeypatch, "r1@example.com")
    await _patch(client, h, status="completed")
    before = await _show(client, h)
    assert before["rewatch"] is False

    await _patch(client, h, rewatch=True)
    assert await _show(client, h) == {**before, "rewatch": True}
    assert (await client.get("/api/shows", headers=h)).json()[0]["rewatch"] is True

    await _patch(client, h, rewatch=False)
    assert await _show(client, h) == before


async def test_rewatch_ends_when_watching_again(client, make_user, monkeypatch):
    h = await _setup(client, make_user, monkeypatch, "r2@example.com")
    await _patch(client, h, status="completed")
    await _patch(client, h, rewatch=True)
    await _patch(client, h, status="dropped")
    assert (await _show(client, h))["rewatch"] is True
    await _patch(client, h, status="watching")  # je la regarde : plus « à revoir »
    assert (await _show(client, h))["rewatch"] is False


async def test_rewatch_is_private(client, make_user, monkeypatch):
    a = await _setup(client, make_user, monkeypatch, "r3@example.com")
    await _patch(client, a, rewatch=True)
    b = await login_token(client, await make_user(email="r4@example.com"))
    assert (await client.patch("/api/shows/999", json={"rewatch": True}, headers=b)).status_code == 404
    await client.post("/api/shows", json={"tvmaze_id": 999}, headers=b)
    assert (await _show(client, b))["rewatch"] is False
