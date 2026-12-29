SHELL = /usr/bin/env bash -o pipefail
.SHELLFLAGS = -ec

HTTP_PORT ?= 8090
CONTAINER_TOOL ?= docker

.PHONY: all
all: help

##@ General

.PHONY: help
help: ## Display this help.
	@awk 'BEGIN {FS = ":.*##"; printf "\nUsage:\n  make \033[36m<target>\033[0m\n"} /^[a-zA-Z_0-9-]+:.*?##/ { printf "  \033[36m%-15s\033[0m %s\n", $$1, $$2 } /^##@/ { printf "\n\033[1m%s\033[0m\n", substr($$0, 5) } ' $(MAKEFILE_LIST)

##@ Development

.PHONY: container-up
container-up: ## Start the app with docker compose (http://localhost:8090).
	$(CONTAINER_TOOL) compose up -d --force-recreate

.PHONY: container-down
container-down: ## Stop and remove the containers.
	$(CONTAINER_TOOL) compose down --remove-orphans

.PHONY: container-logs
container-logs: ## Follow the container logs.
	$(CONTAINER_TOOL) compose logs -f

.PHONY: serve
serve: ## Serve static/ without docker on http://localhost:8090 (override with HTTP_PORT).
	python3 -m http.server $(HTTP_PORT) --directory static

##@ Tests

.PHONY: test
test: ## Run all checks.
	npm test

.PHONY: test-engine
test-engine: ## Run the game engine checks.
	node tests/verify_engine.mjs

.PHONY: test-i18n
test-i18n: ## Run the i18n checks.
	node tests/verify_i18n.mjs

.PHONY: test-crypto
test-crypto: ## Run the room encryption checks.
	node tests/verify_crypto.mjs
