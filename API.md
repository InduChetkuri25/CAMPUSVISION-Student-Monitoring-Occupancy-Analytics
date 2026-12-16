# API

Same-origin JSON under `/api/`. Include `X-Campus: 1` on POST and retain the session cookie. Errors carry HTTP status and a detail field.

| Method | Path | Purpose |
|---|---|---|
| POST | auth/register, auth/login, auth/reset | Email and password, institution on registration, code for recovery or TOTP |
| POST | logout, mfa | End session or begin MFA and verify with name set to code |
| GET | state | Authorized institution data and recent configuration |
| POST | campuses, buildings, rooms, cameras, zones | Create with name and parent ID. Cameras require kind and consent. Zones use normalized points. |
| POST | start | Camera ID as parent and consent true. Returns session id. |
| GET | frame/{id} | Operator-only JPEG for a provisioned server session |
| POST | sample | Session parent, seconds, count, latency in ms, cells, zones and crossings |
| POST | stop | Close session by parent and save summary |
| GET | history/{id} | Ordered samples. Add export=true for export checks. |
| POST | alert, resolve | Record a warning or set status and assign to current user |
| POST | report | Professional or Institution report data |
| POST | plan, team, rename, model, privacy, delete | Plan, team invite, institution name, threshold revision, retention policy or analytics deletion |

WebSocket /updates sends refresh signals only. See backend.py for request constraints and test_backend.py for examples.
