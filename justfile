# Unit tests
test:
    npx vitest run

# TypeScript
typecheck:
    npx tsc --noEmit

# REUSE compliance
reuse:
    uvx reuse lint

# Everything checked before a commit
check: typecheck test reuse

# The Worker locally, on http://localhost:8787
dev:
    npx wrangler dev

# Deploy (normally done by the Deploy workflow)
deploy:
    npx wrangler deploy
