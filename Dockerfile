# syntax=docker/dockerfile:1
# =============================================================================
# Stage 1: Build the frontend
# =============================================================================
FROM --platform=$BUILDPLATFORM oven/bun:1.4.4-alpine AS frontend-builder

WORKDIR /app/frontend
COPY frontend/package.json frontend/bun.lock ./
COPY frontend/scripts/config-merge ./scripts/config-merge
COPY frontend/patches ./patches
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile --ignore-scripts

COPY frontend/ ./
RUN bun run build

# =============================================================================
# Stage 2: Build the backend (with embedded frontend)
# =============================================================================
FROM --platform=$BUILDPLATFORM golang:1.27-alpine AS backend-builder

# Provided automatically by BuildKit; used to cross-compile from the native
# build platform to each requested target platform (no QEMU emulation).
ARG TARGETOS
ARG TARGETARCH
# Release version baked into `querylane --version`; CI passes the tag or sha.
ARG VERSION=dev

WORKDIR /app/backend
COPY backend/go.mod backend/go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod \
    go mod download

COPY backend/ ./
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist/

RUN --mount=type=cache,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 GOOS=${TARGETOS} GOARCH=${TARGETARCH} go build -trimpath -ldflags="-s -w -X main.version=${VERSION}" -tags embed_frontend -o /querylane .

# =============================================================================
# Stage 3: Runtime
# =============================================================================
FROM gcr.io/distroless/static-debian13:nonroot

COPY --from=backend-builder /querylane /usr/local/bin/querylane

# The binary defaults to loopback; inside a container it must listen on all
# interfaces so the published port reaches it.
ENV QUERYLANE_HTTP_HOST=0.0.0.0

EXPOSE 8080

ENTRYPOINT ["querylane"]
CMD ["server", "start"]
