# Deployment

Use a modern WebAssembly SIMD browser, a CPU with enough memory for each active inference session and an HTTPS origin. Camera permissions require a secure context. On a single development computer, localhost is a secure context in Chromium. For HTTP loopback testing only, LOCAL_HTTP=1 disables the Secure cookie attribute. Never set this on a shared network.

Run `docker compose up --build` for the persistent SQLite volume. Proxy port 3000 behind HTTPS, forward WebSocket upgrades on /updates and preserve Host. Keep port 8765 private. If a managed network uses a custom trust root, use `docker build --secret id=ca,src=/etc/ssl/certs/ca-certificates.crt -t campusvision .` with the approved system CA bundle. Mount a writable volume at /data for the standalone image.

For PostgreSQL, supply DATABASE_URL with SQLAlchemy's postgresql+psycopg scheme from a secret manager. Use a dedicated database and TLS. Initial tables are created on startup. Changing the database does not migrate existing data.

For server cameras, register USB or RTSP, then copy the displayed camera ID into a private JSON object mapping IDs to integer USB indexes or authorized RTSP URLs. Mount the JSON as a read-only secret outside the checkout and set CAMERA_FILE to its path. Pass through only the intended USB device in containers. Restrict server egress to authorized destinations and secure device logs. The cloud instance cannot reach a laptop USB camera directly. Use Browser mode there.

For a private cloud preview add HTTP port 3000 to the environment. Publish the cloud configuration separately. Keep the project files with the configuration or use a checkout containing the implementation.
