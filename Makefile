.PHONY: setup start stop restart build logs fe be ingest eval eval-stress help

# ── Colours ──────────────────────────────────────────────────────────────────
CYAN  := \033[0;36m
RESET := \033[0m

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) \
		| awk 'BEGIN {FS = ":.*?## "}; {printf "  $(CYAN)%-14s$(RESET) %s\n", $$1, $$2}'

# ── Setup ─────────────────────────────────────────────────────────────────────
setup: ## Install all deps, pull Docker images, create .env if missing
	@if [ ! -f .env ]; then \
		cp .env.example .env || exit 1; \
		echo "$(CYAN)▶ Created .env from .env.example — fill in your secrets$(RESET)"; \
	else \
		echo "$(CYAN)▶ .env already exists, skipping$(RESET)"; \
	fi
	@echo "$(CYAN)▶ Setting up backend…$(RESET)"
	cd backend && uv sync
	@echo "$(CYAN)▶ Setting up frontend…$(RESET)"
	cd frontend && pnpm install
	@echo "$(CYAN)▶ Pulling Docker images…$(RESET)"
	docker compose pull
	@echo "$(CYAN)✓ Setup complete$(RESET)"

# ── Docker (backend + db) ──────────────────────────────────────────────────────
build: ## Build Docker images
	docker compose build

start: ## Start backend + db in Docker (detached), then start the FE dev server
	docker compose up -d
	@echo "$(CYAN)▶ Starting frontend dev server…$(RESET)"
	cd frontend && pnpm dev

stop: ## Stop all Docker services
	docker compose down

restart: ## Rebuild images and restart all Docker services
	docker compose up --build -d

logs: ## Tail logs for all Docker services
	docker compose logs -f

# ── Individual services ───────────────────────────────────────────────────────
be: ## Start backend + db only (Docker, detached)
	docker compose up -d
	@echo "$(CYAN)✓ Backend running at http://localhost:8000$(RESET)"
	@echo "$(CYAN)  API docs at  http://localhost:8000/docs$(RESET)"

fe: ## Start frontend dev server only
	cd frontend && pnpm dev

# ── Data ──────────────────────────────────────────────────────────────────────
ingest: ## Run the ingestion pipeline (parse → chunk → embed → Qdrant)
	@echo "$(CYAN)▶ Running ingestion pipeline…$(RESET)"
	cd backend && uv run --env-file ../.env python ingest.py

eval: ## Compare saved retrieval runs offline
	@cd backend && python3 -m evaluation.report evaluation/runs/production.json evaluation/runs/dense.json evaluation/runs/bm25.json evaluation/runs/hybrid.json

eval-stress: ## Replay 118 hard retrieval cases offline (set CANDIDATE to check a new run)
	@cd backend && python3 -m evaluation.report --stress $(if $(CANDIDATE),--check-against evaluation/runs/hybrid-stress.json "$(abspath $(CANDIDATE))",evaluation/runs/bm25-stress.json evaluation/runs/hybrid-stress.json)
