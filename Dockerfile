ARG DEBIAN_MIRROR=http://mirrors.aliyun.com/debian
ARG DEBIAN_SECURITY_MIRROR=http://mirrors.aliyun.com/debian-security
ARG GITHUB_DOWNLOAD_PREFIX=https://ghfast.top/
ARG ENABLE_PIKAFISH_AI=1
ARG ENABLE_KATAGO_AI=1
ARG ENABLE_DOUZERO_AI=1
ARG LOW_MEMORY_BUILD=0
ARG FRONTEND_BUILD_VALIDATION=1


FROM debian:bookworm-slim AS ai-builder-base

ARG DEBIAN_MIRROR
ARG DEBIAN_SECURITY_MIRROR
ARG GITHUB_DOWNLOAD_PREFIX

RUN sed -i \
      -e "s|http://deb.debian.org/debian-security|${DEBIAN_SECURITY_MIRROR}|g" \
      -e "s|http://deb.debian.org/debian|${DEBIAN_MIRROR}|g" \
      /etc/apt/sources.list.d/debian.sources \
    && apt-get update \
    && apt-get install -y --no-install-recommends \
      ca-certificates cmake curl g++ libeigen3-dev make p7zip-full zlib1g-dev \
    && rm -rf /var/lib/apt/lists/*


FROM ai-builder-base AS pikafish-builder

ARG TARGETARCH
ARG PIKAFISH_VERSION=Pikafish-2026-01-02
ARG PIKAFISH_SOURCE_SHA256=d1482fb903c0b757f8c8cc09c5d057e27f0a8b17934715faf2c58797dd999493
ARG PIKAFISH_RELEASE_SHA256=84257063905615919fb4ee6a70273a94843bb6ec04c45e3ac706098838bc1a49
ARG PIKAFISH_NET_SHA256=c4026370d7516d9b0f668447f9ca1931241538bdc689cde6fec6a991ac4d5f77

WORKDIR /src
RUN download_verified() { \
      expected="$1"; target="$2"; url="$3"; \
      for candidate in "${GITHUB_DOWNLOAD_PREFIX}${url}" "$url"; do \
        if curl -fL --retry 5 --retry-all-errors --connect-timeout 15 \
             "$candidate" -o "$target" \
          && echo "${expected}  ${target}" | sha256sum -c -; then \
          return 0; \
        fi; \
      done; \
      return 1; \
    } \
    && download_verified \
      "$PIKAFISH_SOURCE_SHA256" "/tmp/pikafish-source.tar.gz" \
      "https://github.com/official-pikafish/Pikafish/archive/refs/tags/${PIKAFISH_VERSION}.tar.gz" \
    && tar -xzf /tmp/pikafish-source.tar.gz \
    && mv "Pikafish-${PIKAFISH_VERSION}" Pikafish \
    && download_verified \
      "$PIKAFISH_RELEASE_SHA256" "/tmp/pikafish-release.7z" \
      "https://github.com/official-pikafish/Pikafish/releases/download/${PIKAFISH_VERSION}/Pikafish.2026-01-02.7z" \
    && mkdir -p /tmp/pikafish-release \
    && 7z e -y -o/tmp/pikafish-release \
      /tmp/pikafish-release.7z pikafish.nnue >/dev/null \
    && cp /tmp/pikafish-release/pikafish.nnue Pikafish/src/pikafish.nnue \
    && echo "${PIKAFISH_NET_SHA256}  Pikafish/src/pikafish.nnue" | sha256sum -c - \
    && case "$TARGETARCH" in \
         amd64) pikafish_arch=x86-64 ;; \
         arm64) pikafish_arch=armv8 ;; \
         *) pikafish_arch=general-64 ;; \
       esac \
    && make -C Pikafish/src -j"$(nproc)" build ARCH="$pikafish_arch" \
    && mkdir -p /out \
    && cp Pikafish/src/pikafish Pikafish/src/pikafish.nnue /out/ \
    && curl -fsSL "https://raw.githubusercontent.com/official-pikafish/Networks/a238f8da2df269c28fec0e2bd2ca0ffd241f83fe/README.md" \
      -o /out/PIKAFISH-NNUE-LICENSE.md \
    && make -C Pikafish/src clean \
    && rm Pikafish/src/pikafish.nnue


FROM ai-builder-base AS katago-builder

ARG KATAGO_VERSION=1.17.2
ARG KATAGO_MODEL_VERSION=1.17.0
ARG KATAGO_SOURCE_SHA256=d4531e969df138e1d0bc91f02dfd737c88c08296c922e78e63289af443ec501e
ARG KATAGO_MODEL_SHA256=0ba27eced5180b3e3d0b898b280c541112989765e789d1eb6cd0d31b2b2c1229

WORKDIR /src
RUN download_verified() { \
      expected="$1"; target="$2"; url="$3"; \
      for candidate in "${GITHUB_DOWNLOAD_PREFIX}${url}" "$url"; do \
        if curl -fL --retry 5 --retry-all-errors --connect-timeout 15 \
             "$candidate" -o "$target" \
          && echo "${expected}  ${target}" | sha256sum -c -; then \
          return 0; \
        fi; \
      done; \
      return 1; \
    } \
    && download_verified \
      "$KATAGO_SOURCE_SHA256" "/tmp/katago-source.tar.gz" \
      "https://github.com/lightvector/KataGo/archive/refs/tags/v${KATAGO_VERSION}.tar.gz" \
    && tar -xzf /tmp/katago-source.tar.gz \
    && mv "KataGo-${KATAGO_VERSION}" KataGo \
    && cmake -S KataGo/cpp -B KataGo/build \
      -DUSE_BACKEND=EIGEN -DNO_GIT_REVISION=1 -DCMAKE_BUILD_TYPE=Release \
    && cmake --build KataGo/build --parallel "$(nproc)" \
    && download_verified \
      "$KATAGO_MODEL_SHA256" "/src/katago-model.bin.gz" \
      "https://github.com/lightvector/KataGo/releases/download/v${KATAGO_MODEL_VERSION}/b10c384h6nbttflrs.bin.gz"


FROM python:3.13-slim AS runtime-base

ARG DEBIAN_MIRROR
ARG DEBIAN_SECURITY_MIRROR
ARG PIP_INDEX_URL=https://mirrors.aliyun.com/pypi/simple
ARG PYTORCH_CPU_INDEX_URL=https://download.pytorch.org/whl/cpu

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIKAFISH_PATH=/opt/game-hall/ai/pikafish \
    PIKAFISH_EVAL_FILE=/opt/game-hall/ai/pikafish.nnue \
    KATAGO_PATH=/opt/game-hall/ai/katago \
    KATAGO_MODEL_PATH=/opt/game-hall/ai/katago-model.bin.gz \
    KATAGO_CONFIG_PATH=/opt/game-hall/ai/katago-analysis.cfg \
    DOUZERO_MODEL_DIR=/opt/game-hall/ai/douzero \
    DOUZERO_THREADS=1 \
    DOUZERO_BID_SAMPLES=32

RUN sed -i \
      -e "s|http://deb.debian.org/debian-security|${DEBIAN_SECURITY_MIRROR}|g" \
      -e "s|http://deb.debian.org/debian|${DEBIAN_MIRROR}|g" \
      /etc/apt/sources.list.d/debian.sources \
    && apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 libstdc++6 zlib1g \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app


FROM runtime-base AS empty-ai-bundle

RUN mkdir /bundle


FROM empty-ai-bundle AS pikafish-bundle-0


FROM pikafish-builder AS pikafish-bundle-1

RUN install -D -m 0755 /out/pikafish \
      /bundle/opt/game-hall/ai/pikafish \
    && install -D -m 0644 /out/pikafish.nnue \
      /bundle/opt/game-hall/ai/pikafish.nnue \
    && mkdir -p /bundle/usr/share/game-hall/source \
    && cp -a /src/Pikafish \
      /bundle/usr/share/game-hall/source/pikafish \
    && install -D -m 0644 /src/Pikafish/Copying.txt \
      /bundle/usr/share/game-hall/licenses/PIKAFISH-GPL-3.0.txt \
    && install -D -m 0644 /out/PIKAFISH-NNUE-LICENSE.md \
      /bundle/usr/share/game-hall/licenses/PIKAFISH-NNUE-LICENSE.md


FROM pikafish-bundle-${ENABLE_PIKAFISH_AI} AS pikafish-bundle


FROM empty-ai-bundle AS katago-bundle-0


FROM katago-builder AS katago-bundle-1

COPY backend/app/ai/katago-analysis.cfg \
  /bundle/opt/game-hall/ai/katago-analysis.cfg
RUN install -D -m 0755 /src/KataGo/build/katago \
      /bundle/opt/game-hall/ai/katago \
    && install -D -m 0644 /src/katago-model.bin.gz \
      /bundle/opt/game-hall/ai/katago-model.bin.gz \
    && install -D -m 0644 /src/KataGo/LICENSE \
      /bundle/usr/share/game-hall/licenses/KATAGO.txt


FROM katago-bundle-${ENABLE_KATAGO_AI} AS katago-bundle


FROM runtime-base AS community-bot-builder

ARG LOW_MEMORY_BUILD
ARG COMMUNITY_APT_MIRROR
RUN if [ -n "$COMMUNITY_APT_MIRROR" ]; then \
      sed -i -E "s|^URIs: https?://[^/]+/|URIs: ${COMMUNITY_APT_MIRROR%/}/|" /etc/apt/sources.list.d/debian.sources; \
    fi \
    && apt-get update \
    && apt-get install -y --no-install-recommends g++ \
    && rm -rf /var/lib/apt/lists/*
# Only the submodule knows which opponents and referees belong to its roster.
RUN --network=none --mount=type=bind,source=game-hall-community-games,target=/community \
    mkdir /bundle \
    && if [ -f /community/build_bots.py ]; then \
      jobs=2; if [ "$LOW_MEMORY_BUILD" = "1" ]; then jobs=1; fi; \
      python3 /community/build_bots.py --jobs "$jobs" --output /bundle; \
    fi


FROM runtime-base AS python-dependency-context

COPY backend/pyproject.toml backend/__init__.py \
  /tmp/game-hall-dependency-context/backend/


FROM python-dependency-context AS douzero-runtime-0

RUN pip install --no-cache-dir --index-url "$PIP_INDEX_URL" \
      /tmp/game-hall-dependency-context/backend \
    && rm -rf /tmp/game-hall-dependency-context


FROM runtime-base AS douzero-model-bundle

COPY backend/app/ai/douzero_models.py /tmp/douzero_models.py
COPY ai/douzero/ /tmp/douzero-models/
RUN python /tmp/douzero_models.py \
      /tmp/douzero-models --output /bundle


FROM python-dependency-context AS douzero-runtime-1

RUN pip install --no-cache-dir --index-url "$PYTORCH_CPU_INDEX_URL" \
      --extra-index-url "$PIP_INDEX_URL" 'torch>=2.6,<3' \
    && pip install --no-cache-dir --index-url "$PIP_INDEX_URL" \
      '/tmp/game-hall-dependency-context/backend[doudizhu-ai]' \
    && rm -rf /tmp/game-hall-dependency-context
COPY --from=douzero-model-bundle \
  /bundle/ /opt/game-hall/ai/douzero/


FROM douzero-runtime-${ENABLE_DOUZERO_AI} AS application-runtime


FROM scratch AS web-build-gate-0

COPY backend/__init__.py /build-gate


FROM application-runtime AS web-build-gate-1

COPY backend/__init__.py /build-gate


FROM web-build-gate-${LOW_MEMORY_BUILD} AS web-build-gate


FROM node:24-alpine AS web-builder

ARG LOW_MEMORY_BUILD
ARG FRONTEND_BUILD_VALIDATION
WORKDIR /build
COPY --from=web-build-gate /build-gate /tmp/build-gate
COPY frontend/package.json frontend/package-lock.json ./frontend/
RUN npm --prefix frontend ci --no-audit --no-fund
COPY frontend/ ./frontend/
COPY deepwild/ ./deepwild/
COPY game-hall-community-games/ ./game-hall-community-games/
RUN case "$FRONTEND_BUILD_VALIDATION" in \
      0) frontend_build=build:assets ;; \
      1) frontend_build=build ;; \
      *) echo "FRONTEND_BUILD_VALIDATION must be 0 or 1" >&2; exit 1 ;; \
    esac \
    && if [ "$LOW_MEMORY_BUILD" = "1" ]; then \
      if [ "$FRONTEND_BUILD_VALIDATION" = "1" ]; then \
        export NODE_OPTIONS=--max-old-space-size=768; \
      else \
        export NODE_OPTIONS=--max-old-space-size=256; \
      fi; \
    fi \
    && npm --prefix frontend run "$frontend_build"


# The hall owns the seats. The child process only runs the shared JS world.
FROM node:24-bookworm-slim AS deepwild-node

FROM application-runtime AS runtime

ARG MAIN_REVISION
ARG COMMUNITY_REVISION
LABEL org.opencontainers.image.revision="${MAIN_REVISION}" \
      net.game-hall.community="${COMMUNITY_REVISION}"

ARG ENABLE_PIKAFISH_AI
ARG ENABLE_KATAGO_AI
ARG ENABLE_DOUZERO_AI
ENV ENABLE_PIKAFISH_AI=${ENABLE_PIKAFISH_AI} \
    ENABLE_KATAGO_AI=${ENABLE_KATAGO_AI} \
    ENABLE_DOUZERO_AI=${ENABLE_DOUZERO_AI}

COPY --from=deepwild-node /usr/local/bin/node /usr/local/bin/node
COPY deepwild/*.js deepwild/simulation.cjs deepwild/coop-engine.cjs deepwild/worker.cjs ./deepwild/
RUN node -e "require('./deepwild/coop-engine.cjs').create(3, false)"
COPY backend/ ./backend/
RUN if [ "$ENABLE_DOUZERO_AI" = "1" ]; then \
      python -m backend.app.ai.douzero_worker \
        --model-dir /opt/game-hall/ai/douzero --threads 1 --check; \
    fi
COPY game-hall-community-games/ ./game-hall-community-games/
COPY --from=community-bot-builder /bundle/ ./game-hall-community-games/
COPY --from=web-builder /build/frontend/dist ./frontend/dist
COPY --from=pikafish-bundle /bundle/ /
COPY --from=katago-bundle /bundle/ /

EXPOSE 8000

# Only the Compose app service drops privileges. Migrations share this image.
RUN groupadd --gid 10001 gamehall \
    && useradd --uid 10001 --gid 10001 --create-home --shell /usr/sbin/nologin gamehall \
    && install -d -m 0750 -o gamehall -g gamehall /var/log/game-hall

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=2)"

CMD ["uvicorn", "backend.app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
