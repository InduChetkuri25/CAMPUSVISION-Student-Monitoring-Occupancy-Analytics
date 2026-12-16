import hashlib
import json
import os
import secrets
import time
from threading import Lock, Timer

import cv2
import pyotp
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import FastAPI, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import (
    JSON,
    Column,
    Float,
    MetaData,
    String,
    Table,
    create_engine,
    delete,
    insert,
    select,
    update,
)

app = FastAPI(docs_url=None, redoc_url=None)
engine = create_engine(os.getenv("DATABASE_URL", "sqlite:///campus.db"))
meta = MetaData()
tables = {}
for name in "users tokens institutions campuses buildings rooms cameras camera_credentials zones monitoring_sessions occupancy_samples zone_statistics heatmap_aggregates alerts model_versions model_metrics reports subscriptions privacy_settings audit_logs".split():
    tables[name] = Table(
        name,
        meta,
        Column("id", String, primary_key=True),
        Column("org", String, index=True),
        Column("ts", Float),
        Column("data", JSON),
    )
meta.create_all(engine)
ph = PasswordHasher()
roles = [
    "Institution Owner",
    "Administrator",
    "Facility Manager",
    "Monitoring Operator",
    "Analyst",
    "Viewer",
]
digest = lambda x: hashlib.sha256(x.encode()).hexdigest()


def check(ok, msg="Access denied", code=403):
    if not ok:
        raise HTTPException(code, msg)


def add(db, kind, org, data, key=None):
    key = key or secrets.token_hex(16)
    db.execute(insert(tables[kind]).values(id=key, org=org, ts=time.time(), data=data))
    return key


def rows(db, kind, org=None, key=None):
    t = tables[kind]
    q = select(t)
    if org:
        q = q.where(t.c.org == org)
    if key is not None:
        q = q.where(t.c.id == key)
    return [dict(r) for r in db.execute(q.order_by(t.c.ts.desc())).mappings()]


def one(db, kind, org=None, key=None):
    a = rows(db, kind, org, key)
    check(a, "Record unavailable", 404)
    return a[0]


def edit(db, kind, row, **kw):
    t = tables[kind]
    db.execute(update(t).where(t.c.id == row["id"]).values(data={**row["data"], **kw}))


def current(db, req):
    a = rows(db, "tokens", key=digest(req.cookies.get("sid", "")))
    check(a and a[0]["ts"] > time.time() - 43200, "Sign in", 401)
    return one(db, "users", a[0]["org"], a[0]["data"]["uid"])


class Credentials(BaseModel):
    email: str = Field(
        min_length=5, max_length=150, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$"
    )
    password: str = Field(min_length=10, max_length=200)
    institution: str = ""
    code: str = ""


@app.post("/api/auth/{action}")
def auth(action: str, x: Credentials, res: Response):
    uid = x.email.lower().strip()
    with engine.begin() as db:
        tokens = tables["tokens"]
        db.execute(delete(tokens).where(tokens.c.ts < time.time() - 43200))
        recovery = None
        if action == "register":
            check(x.institution.strip(), "Enter institution", 422)
            org = secrets.token_hex(16)
            check(not rows(db, "users", key=uid), "Account already exists", 409)
            recovery = secrets.token_urlsafe(24)
            add(
                db,
                "users",
                org,
                dict(
                    password=ph.hash(x.password), role=roles[0], reset=digest(recovery)
                ),
                uid,
            )
            add(db, "institutions", org, dict(name=x.institution))
            add(db, "subscriptions", org, dict(plan="Starter", limit=1))
            add(
                db,
                "privacy_settings",
                org,
                dict(days=30, exports=True, snapshots=False),
            )
            add(
                db,
                "model_versions",
                org,
                dict(name="YOLOX Tiny 0.1.1rc0", threshold=0.4),
            )
        else:
            matches = rows(db, "users", key=uid)
            check(matches, "Invalid credentials", 401)
            u = matches[0]
            org = u["org"]
            d = u["data"]
            if action == "reset":
                check(
                    secrets.compare_digest(d["reset"], digest(x.code)),
                    "Invalid recovery key",
                )
                recovery = secrets.token_urlsafe(24)
                edit(
                    db,
                    "users",
                    u,
                    password=ph.hash(x.password),
                    reset=digest(recovery),
                    mfa=None,
                )
                for t in rows(db, "tokens", org):
                    if t["data"]["uid"] == uid:
                        db.execute(
                            delete(tables["tokens"]).where(
                                tables["tokens"].c.id == t["id"]
                            )
                        )
            else:
                check(action == "login")
                try:
                    ph.verify(d["password"], x.password)
                except VerificationError:
                    raise HTTPException(401, "Invalid credentials")
                if d.get("mfa"):
                    check(
                        pyotp.TOTP(d["mfa"]).verify(x.code),
                        "Authenticator code required",
                    )
        token = secrets.token_urlsafe(32)
        add(db, "tokens", org, dict(uid=uid), digest(token))
        add(db, "audit_logs", org, dict(user=uid, action=action))
        res.set_cookie(
            "sid",
            token,
            httponly=True,
            samesite="strict",
            secure=os.getenv("LOCAL_HTTP") != "1",
            max_age=43200,
        )
        return dict(recovery=recovery)


def purge(db, org, cutoff):
    for k in [
        "monitoring_sessions",
        "reports",
        "occupancy_samples",
        "alerts",
        "model_metrics",
        "zone_statistics",
        "heatmap_aggregates",
    ]:
        t = tables[k]
        db.execute(delete(t).where(t.c.org == org, t.c.ts < cutoff))


@app.get("/api/state")
def state(req: Request):
    with engine.begin() as db:
        u = current(db, req)
        org = u["org"]
        role = u["data"]["role"]
        privacy = one(db, "privacy_settings", org)["data"]
        purge(db, org, time.time() - 86400 * privacy["days"])
        keys = "institutions campuses buildings rooms cameras zones alerts monitoring_sessions model_versions subscriptions privacy_settings reports".split()
        if role in roles[:2]:
            keys.append("audit_logs")
        result = {
            k: [dict(**r["data"], id=r["id"], ts=r["ts"]) for r in rows(db, k, org)]
            for k in keys
        }
        if role not in roles[:2]:
            for item in result["cameras"] + result["zones"]:
                item.pop("authorizedBy", None)
        result.update(
            email=u["id"],
            role=role,
            mfa=bool(u["data"].get("mfa")),
            roles=roles,
            team=[
                dict(email=r["id"], role=r["data"]["role"])
                for r in rows(db, "users", org)
            ]
            if role in roles[:2]
            else [],
        )
        return result


@app.get("/api/history/{sid}")
def history(req: Request, sid: str, export: bool = False):
    with engine.begin() as db:
        u = current(db, req)
        o = u["org"]
        p = one(db, "privacy_settings", o)["data"]
        purge(db, o, time.time() - p["days"] * 86400)
        if export:
            check(p["exports"] and u["data"]["role"] != "Viewer")
        one(db, "monitoring_sessions", o, sid)
        return [
            r["data"]
            for r in reversed(rows(db, "occupancy_samples", o))
            if r["data"]["session"] == sid
        ]


class Command(BaseModel):
    name: str = Field("", max_length=120)
    parent: str = ""
    kind: str = ""
    capacity: int = Field(30, ge=1, le=100000)
    points: list[tuple[float, float]] = Field(default_factory=list, max_length=100)
    limit: int = Field(10, ge=1, le=500)
    days: int = Field(30, ge=1, le=365)
    snapshots: bool = False
    exports: bool = True
    threshold: float = Field(0.4, ge=0.05, le=0.99)
    consent: bool = False
    count: int = Field(0, ge=0, le=3549)
    seconds: float = Field(0, ge=0, le=1e8)
    latency: float = Field(0, ge=0, le=1e6)
    crossings: dict[str, dict[str, int]] = {}
    zones: dict[str, int] = {}
    cells: dict[int, int] = {}


@app.post("/api/{action}")
def command(action: str, x: Command, req: Request, res: Response):
    with engine.begin() as db:
        u = current(db, req)
        o = u["org"]
        uid = u["id"]
        role = roles.index(u["data"]["role"])
        sub = one(db, "subscriptions", o)
        plan = sub["data"]["plan"]
        if action != "sample":
            add(db, "audit_logs", o, dict(user=uid, action=action))
        if action == "logout":
            t = tables["tokens"]
            db.execute(delete(t).where(t.c.id == digest(req.cookies["sid"])))
            res.delete_cookie("sid")
        elif action == "mfa":
            if not x.name:
                secret = pyotp.random_base32()
                edit(db, "users", u, pending=secret)
                return dict(secret=secret)
            secret = u["data"].get("pending")
            check(secret and pyotp.TOTP(secret).verify(x.name), "Invalid code")
            edit(db, "users", u, mfa=secret, pending=None)
        elif action == "team":
            check(role == 0 and plan == "Institution" and x.kind in roles[1:])
            key = x.name.strip().lower()
            check(
                "@" in key and not rows(db, "users", key=key),
                "Use a new team email",
                409,
            )
            recovery = secrets.token_urlsafe(24)
            add(
                db,
                "users",
                o,
                dict(
                    role=x.kind,
                    password=ph.hash(secrets.token_hex(32)),
                    reset=digest(recovery),
                ),
                key,
            )
            return dict(recovery=recovery)
        elif action == "rename":
            check(role == 0 and x.name.strip())
            edit(db, "institutions", one(db, "institutions", o), name=x.name)
        elif action == "plan":
            check(role == 0 and x.name in ["Starter", "Professional", "Institution"])
            limit = {"Starter": 1, "Professional": 5, "Institution": x.limit}[x.name]
            check(
                len(rows(db, "cameras", o)) <= limit
                and (
                    x.name == "Institution"
                    or (
                        len(rows(db, "buildings", o)) <= 1
                        and len(rows(db, "users", o)) == 1
                    )
                ),
                "Plan too small for current resources",
                409,
            )
            edit(db, "subscriptions", sub, plan=x.name, limit=limit)
        elif action == "privacy":
            check(role < 2)
            edit(
                db,
                "privacy_settings",
                one(db, "privacy_settings", o),
                days=x.days,
                exports=x.exports,
                snapshots=x.snapshots,
            )
        elif action == "delete":
            check(role == 0)
            purge(db, o, time.time() + 1)
        elif action == "model":
            check(role < 2)
            add(
                db,
                "model_versions",
                o,
                dict(name="YOLOX Tiny 0.1.1rc0", threshold=x.threshold),
            )
        elif action in ("campuses", "buildings", "rooms", "cameras", "zones"):
            check(role <= 2 and x.name.strip())
            # Serialize entitlement checks across concurrent registrations.
            db.execute(
                update(tables["subscriptions"])
                .where(tables["subscriptions"].c.org == o)
                .values(ts=time.time())
            )
            sub = one(db, "subscriptions", o)
            plan = sub["data"]["plan"]
            if action == "buildings":
                check(
                    plan == "Institution" or not rows(db, action, o),
                    "Institution plan required",
                )
            if action == "cameras":
                check(
                    len(rows(db, action, o)) < sub["data"]["limit"],
                    "Camera limit reached",
                )
                check(
                    x.consent and x.kind in ["Browser", "USB", "RTSP"],
                    "Authorization required",
                )
            parent = {
                "buildings": "campuses",
                "rooms": "buildings",
                "cameras": "rooms",
                "zones": "cameras",
            }.get(action)
            if parent and (x.parent or action != "cameras"):
                one(db, parent, o, x.parent)
            if action == "zones":
                check(
                    len(x.points) >= (2 if x.kind == "Line" else 3)
                    and all(0 <= a <= 1 and 0 <= b <= 1 for a, b in x.points),
                    "Invalid zone",
                    422,
                )
            return dict(
                id=add(
                    db,
                    action,
                    o,
                    dict(
                        name=x.name,
                        parent=x.parent,
                        capacity=x.capacity,
                        kind=x.kind,
                        points=x.points,
                        authorizedBy=uid,
                    ),
                )
            )
        elif action == "start":
            check(role <= 3 and x.consent, "Authorization required")
            cam = one(db, "cameras", o, x.parent)["data"]
            return dict(
                id=add(
                    db,
                    "monitoring_sessions",
                    o,
                    dict(
                        camera=x.parent,
                        name=cam["name"],
                        operator=uid,
                        capacity=cam["capacity"],
                        samples=0,
                        peak=0,
                        total=0,
                        seconds=0,
                        closed=False,
                        violations=0,
                    ),
                )
            )
        elif action in ["sample", "stop"]:
            r = one(db, "monitoring_sessions", o, x.parent)
            s = r["data"]
            check(role <= 3 and s["operator"] == uid and not s["closed"])
            if action == "stop":
                close_capture(x.parent)
                edit(db, "monitoring_sessions", r, closed=True)
                add(db, "reports", o, dict(session=x.parent, **s))
                return {}
            check(
                sum(x.cells.values()) == x.count
                and all(0 <= k < 240 and v > 0 for k, v in x.cells.items()),
                "Invalid aggregate",
                422,
            )
            zones = {
                z["data"]["name"]: z["data"]["capacity"]
                for z in rows(db, "zones", o)[::-1]
                if z["data"]["parent"] == s["camera"]
            }
            check(all(k in zones and 0 <= v <= x.count for k, v in x.zones.items()))
            over = [k for k, v in x.zones.items() if v > zones[k]]
            if x.count > s["capacity"]:
                over.append(s["name"])
            if over and over != s.get("over"):
                add(
                    db,
                    "alerts",
                    o,
                    dict(
                        name="Over capacity · " + ", ".join(over),
                        severity="High",
                        status="Open",
                        session=x.parent,
                    ),
                )
            add(
                db,
                "occupancy_samples",
                o,
                dict(
                    session=x.parent,
                    **x.model_dump(
                        include={
                            "seconds",
                            "count",
                            "latency",
                            "cells",
                            "zones",
                            "crossings",
                        }
                    ),
                ),
            )
            edit(
                db,
                "monitoring_sessions",
                r,
                samples=s["samples"] + 1,
                total=s["total"] + x.count,
                peak=max(s["peak"], x.count),
                seconds=x.seconds,
                current=x.count,
                latency=x.latency,
                over=over,
                violations=s["violations"] + bool(over),
                updated=time.time(),
            )
        elif action == "alert":
            check(role <= 3)
            add(db, "alerts", o, dict(name=x.name, severity="Warning", status="Open"))
        elif action == "resolve":
            check(role <= 3 and x.kind in ["Acknowledged", "Resolved"])
            edit(
                db,
                "alerts",
                one(db, "alerts", o, x.parent),
                status=x.kind,
                assignee=uid,
            )
        elif action == "report":
            check(role < 5 and plan != "Starter", "Upgrade for advanced reports")
            return [r["data"] for r in rows(db, "reports", o)]
        else:
            raise HTTPException(404)
        return {}


# Map unguessable registered camera IDs to operator-provisioned sources.
# Never accept a URL or hardware index from an HTTP request.


captures = {}
capture_lock = Lock()


def close_capture(sid):
    with capture_lock:
        pair = captures.pop(sid, None)
        if pair:
            pair[1].cancel()
            pair[0].release()


@app.get("/api/frame/{sid}")
def frame(req: Request, sid: str):
    with engine.begin() as db:
        u = current(db, req)
        s = one(db, "monitoring_sessions", u["org"], sid)["data"]
        check(
            s["operator"] == u["id"]
            and not s["closed"]
            and roles.index(u["data"]["role"]) <= 3
        )
        camera = one(db, "cameras", u["org"], s["camera"])["data"]
    path = os.getenv("CAMERA_FILE")
    check(path, "Server camera not provisioned", 503)
    with open(path) as f:
        source = json.load(f).get(s["camera"])
    usb = camera["kind"] == "USB" and type(source) == int
    check(
        usb
        or (
            camera["kind"] == "RTSP"
            and isinstance(source, str)
            and source.startswith(("rtsp://", "rtsps://"))
        ),
        "Check camera configuration",
        503,
    )
    with capture_lock:
        pair = captures.pop(sid, None)
        if pair:
            cap, timer = pair
            timer.cancel()
        elif usb:
            cap = cv2.VideoCapture(source)
        else:
            cap = cv2.VideoCapture(
                source,
                cv2.CAP_FFMPEG,
                [
                    cv2.CAP_PROP_OPEN_TIMEOUT_MSEC,
                    4000,
                    cv2.CAP_PROP_READ_TIMEOUT_MSEC,
                    4000,
                ],
            )
        ok, image = cap.read()
        if not ok:
            cap.release()
            raise HTTPException(503, "Camera offline")
        timer = Timer(15, close_capture, args=[sid])
        timer.daemon = True
        captures[sid] = (cap, timer)
        timer.start()
        ok, jpeg = cv2.imencode(".jpg", image)
        check(ok, "Frame unavailable", 503)
        return Response(content=jpeg.tobytes(), media_type="image/jpeg")
