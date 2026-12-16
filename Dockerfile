FROM node:24-bookworm-slim AS web
WORKDIR /app
COPY package*.json ./
RUN --mount=type=secret,id=ca if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi; npm ci --no-audit
COPY . .
RUN npm run build && npm prune --omit=dev --offline --no-audit

FROM python:3.12-slim-bookworm
WORKDIR /app
COPY --from=web /usr/local/bin/node /usr/local/bin/node
COPY requirements.txt .
RUN --mount=type=secret,id=ca if [ -f /run/secrets/ca ]; then export PIP_CERT=/run/secrets/ca; fi; \
    python -m venv .venv && .venv/bin/pip install --no-cache-dir -r requirements.txt && useradd -m campus && mkdir /data && chown campus /data
COPY --from=web /app/dist ./dist
RUN --mount=type=secret,id=ca if [ -f /run/secrets/ca ]; then export SSL_CERT_FILE=/run/secrets/ca; fi; \
    python -c 'import urllib.request; urllib.request.urlretrieve("https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/yolox_tiny.onnx","dist/yolox.onnx")' && \
    echo "427cc366d34e27ff7a03e2899b5e3671425c262ea2291f88bb942bc1cc70b0f7  dist/yolox.onnx" | sha256sum -c -
COPY --from=web /app/node_modules ./node_modules
COPY --chown=campus:campus server.js package.json backend.py ./
RUN chmod -R a+rX dist
USER campus
ENV DATABASE_URL=sqlite:////data/campus.db
EXPOSE 3000
CMD ["node","server.js"]
