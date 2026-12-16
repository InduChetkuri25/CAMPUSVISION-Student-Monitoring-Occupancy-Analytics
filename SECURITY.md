# Security

Use private HTTPS behind an access-controlled gateway. Public self-registration creates independent institutions. There is no email ownership verification. Do not expose the API process on port 8765. The gateway requires a custom header on mutations and limits authentication attempts globally. Configure per-user limits and monitoring at the deployment boundary.

Passwords use Argon2id. Session tokens are hashed at rest, expire after 12 hours and travel in HttpOnly SameSite Strict cookies with Secure enabled by default. Recovery keys are displayed once. Reset rotates the key, invalidates prior sessions and removes MFA. Protect these keys like passwords. Protect the database with encryption at rest because TOTP secrets are recoverable. Provision server sources through restricted secret mounts, never through a browser-supplied URL. Keep credentials out of camera labels and logs.

Owners manage plans, invites and deletion. Administrators configure privacy and thresholds. Facility managers also manage sites and cameras. Operators can monitor and resolve alerts. Analysts can export allowed reports. Viewers have read access. More privileged roles inherit lower-level capabilities.

Treat browser-submitted aggregates as untrusted. The server checks permissions, counts and tenant boundaries but cannot attest device inference. The simulated plans are not a billing integration. Conduct a security review before institutional use.
