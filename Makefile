.PHONY: install dev tunnel typecheck test build

install:
	npm install

dev:
	npm run dev

typecheck:
	npm run typecheck

test:
	npm test

build:
	npm run build

# Requires cloudflared: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/
tunnel: dev-bg
	@echo "Starting Cloudflare quick tunnel…"
	@cloudflared tunnel --url http://127.0.0.1:5173

dev-bg:
	npm run dev &
	@sleep 2
