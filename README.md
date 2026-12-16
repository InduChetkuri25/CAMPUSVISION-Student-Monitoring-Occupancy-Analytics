# CampusVision 2.0

**CHETKURI INDU** · An installable occupancy analytics web app for Android and laptop browsers.

[**🌐 Open CAMPUSVISION — Android & Laptop**](https://induchetkuri25.github.io/CAMPUSVISION-Student-Monitoring-Occupancy-Analytics/app/)

The GitHub Pages edition runs on your device. Open it in Chrome, select **Open camera** or **Choose video**, confirm authorization and select **Start analysis**. The detector loads on first use. Export your counts before leaving the page. Use only authorized footage.

## Full application

For accounts, teams, zones, alerts and saved reports, run the full application with its backend.

Use Node 24, Python 3.12, Bash and curl. Run `bash setup.sh`, then `npm start`. The server listens on port 3000. Use HTTPS or localhost. See [deployment](DEPLOYMENT.md).

1. Register an institution. Save the recovery key in a password manager.
2. Add a campus, building and room under Facilities if needed. Register an authorized camera under Cameras. Select Browser for local files or webcam.
3. Define optional zones using normalized camera coordinates. Saving the same name creates a revision. Draw lines in a consistent direction.
4. Open Video analysis and select a browser-decodable MP4 or WebM, or use Live monitoring. Confirm permission and start. The first run downloads the runtime and model from your app server. Keep this page open until completion.
5. Open Session history → View for a timeline, spatial bins and CSV. Use Administration for simulated plans and team invitations. An invited member uses Recover with the securely delivered one-time key.
6. In Chrome on Android use Add to Home screen → Install. On laptop Chrome or Edge use the install option in the address bar or browser menu. Requires a network connection.

## Verification

Run `npm test`, `.venv/bin/pytest -q` and `npm run build`. With ffmpeg installed, run `bash fixture.sh` to generate the NASA test video. Start a separate test instance with `DATABASE_URL=sqlite:///.test.db node server.js` on an unused port 3000, then run `npm run browser` in a second terminal. Set CHROME to a Chromium executable if needed. The test creates an account in that instance.

Read [architecture](ARCHITECTURE.md), [privacy](PRIVACY.md), [model card](MODEL_CARD.md), [security](SECURITY.md) and [API](API.md) before evaluating a deployment. This is a development build. Do not use occupancy estimates for emergency decisions.


## Rebuild the browser edition

After setup, run the following from the repository root using Python 3.12.

```sh
.venv/bin/pip install onnx==1.23.2
.venv/bin/python portable.py
.venv/bin/python build_pages.py
```

The generated site lives in `.pages/`. GitHub Pages serves the root of the separate `gh-pages` branch. Run `bash pages-test.sh` to check the published app with synthetic camera input and video fixtures. Set `PAGES_URL` to test a different deployment.
