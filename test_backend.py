import pytest
import backend as b
from fastapi.testclient import TestClient
from sqlalchemy import create_engine


@pytest.fixture
def client(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path}/test.db")
    monkeypatch.setattr(b, "engine", engine)
    b.meta.create_all(engine)
    return TestClient(b.app, base_url="https://testserver")


account = dict(email="admin@example.org", password="test-password", institution="Test")


def post(c, route, status=200, **body):
    r = c.post("/api/" + route, json=body)
    assert r.status_code == status, r.text
    return r.json()


def state(c):
    return c.get("/api/state").json()


def test_auth(client):
    c = client
    assert c.get("/api/state").status_code == 401
    recovery = post(c, "auth/register", **account)["recovery"]
    secret = post(c, "mfa")["secret"]
    post(c, "mfa", name=b.pyotp.TOTP(secret).now())
    post(c, "logout")
    post(c, "auth/login", 403, **account)
    post(c, "auth/login", code=b.pyotp.TOTP(secret).now(), **account)
    post(c, "auth/reset", code=recovery, **account)
    post(c, "auth/reset", 403, code=recovery, **account)
    assert not state(c)["mfa"]


def test_roles(client):
    c = client
    post(c, "auth/register", **account)
    post(c, "report", 403)
    post(c, "team", 403, name="member@example.org", kind="Viewer")
    post(c, "plan", name="Institution")
    key = post(c, "team", name="member@example.org", kind="Viewer")["recovery"]
    post(c, "auth/reset", email="member@example.org", password="new-password", code=key)
    for route in [
        "cameras",
        "plan",
        "team",
        "privacy",
        "delete",
        "model",
        "report",
        "start",
    ]:
        post(c, route, 403, name="Starter", kind="Browser", consent=True)


def test_data(client):
    c = client
    post(c, "auth/register", **account)
    camera = dict(name="Lab", kind="Browser", capacity=1, consent=True)
    cam = post(c, "cameras", **camera)["id"]
    post(c, "cameras", 403, **camera)
    post(
        c, "zones", parent=cam, name="Desk", points=[[0, 0], [0, 1], [1, 1]], capacity=1
    )
    sid = post(c, "start", parent=cam, consent=True)["id"]
    post(
        c,
        "sample",
        parent=sid,
        count=2,
        cells={1: 2},
        zones={"Desk": 2},
        seconds=1,
        latency=35,
    )
    post(c, "stop", parent=sid)
    post(c, "logout")
    post(c, "auth/login", **account)
    d = state(c)
    assert d["reports"][0]["peak"] == 2
    assert "Desk" in d["alerts"][0]["name"]
    post(c, "resolve", parent=d["alerts"][0]["id"], kind="Acknowledged")
    post(c, "privacy", exports=False)
    url = "/api/history/" + sid
    assert c.get(url + "?export=true").status_code == 403
    assert c.get(url).json()[0]["cells"] == {"1": 2}
    post(c, "auth/register", **{**account, "email": "other@example.org"})
    assert c.get(url).status_code == 404
    post(c, "auth/login", **account)
    post(c, "delete")
    assert not state(c)["reports"]
    assert c.get(url).status_code == 404


def test_expired_data_and_unprovisioned_camera(client, monkeypatch):
    c = client
    monkeypatch.delenv("CAMERA_FILE", raising=False)
    post(c, "auth/register", **account)
    cam = post(c, "cameras", name="Device", kind="USB", consent=True)["id"]
    sid = post(c, "start", parent=cam, consent=True)["id"]
    assert c.get("/api/frame/" + sid).status_code == 503
    post(c, "stop", parent=sid)
    post(c, "privacy", days=1)
    with b.engine.begin() as db:
        for name in ["monitoring_sessions", "reports"]:
            db.execute(b.update(b.tables[name]).values(ts=b.time.time() - 90000))
    d = state(c)
    assert not d["monitoring_sessions"] and not d["reports"]
    assert d["cameras"]
