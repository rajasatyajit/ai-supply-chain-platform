#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo "=== Supply Chain Platform — Local Setup ==="

# ─── 1. Write .env ───
echo "[1/5] Writing .env..."
cat > .env <<'EOF'
# Database (existing local postgres container)
DATABASE_URL="postgresql://supplychain:password@localhost:5432/supplychain_app?schema=public"

# Auth
NEXTAUTH_SECRET="local-dev-secret-change-me-in-prod-minimum-32-chars"
NEXTAUTH_URL="http://localhost:3000"

# Ollama
OLLAMA_BASE_URL="http://localhost:11434/v1"
DEFAULT_MODEL="llama3.1:8b"
FAST_MODEL="llama3.1:8b"

# Razorpay (test mode — use your test keys, or leave these placeholders)
RAZORPAY_KEY_ID="rzp_test_placeholder"
RAZORPAY_KEY_SECRET="test_secret_placeholder"
RAZORPAY_WEBHOOK_SECRET="webhook_secret_placeholder"

# PayPal (sandbox — use your sandbox keys, or leave these placeholders)
PAYPAL_CLIENT_ID="paypal_test_placeholder"
PAYPAL_CLIENT_SECRET="paypal_secret_placeholder"
PAYPAL_WEBHOOK_ID="webhook_id_placeholder"

# App
NODE_ENV="development"
APP_URL="http://localhost:3000"
EOF

# ─── 2. Create database ───
echo "[2/5] Creating database..."
docker exec supplychain-postgres-1 \
  psql -U supplychain -c "CREATE DATABASE supplychain_app;" 2>/dev/null || echo "  (database already exists, continuing)"

# ─── 3. Run Prisma migration ───
echo "[3/5] Running Prisma migrations..."
npx prisma migrate dev --name init 2>&1 | tail -5

# ─── 4. Verify Ollama ───
echo "[4/5] Checking Ollama..."
if ! ollama list | grep -q "llama3.1:8b"; then
  echo "  Pulling llama3.1:8b (you already have this, should be instant)..."
  ollama pull llama3.1:8b
fi
echo "  Ollama ready with llama3.1:8b"

# ─── 5. Start dev server ───
echo "[5/5] Starting dev server..."
echo ""
echo "========================================="
echo "  Ready! Open http://localhost:3000"
echo ""
echo "  1. Go to /signup — create an account"
echo "  2. You're auto-logged in → /dashboard"
echo "  3. Chat with the AI, view usage stats"
echo "  4. /pricing — see plans"
echo "  5. /checkout — test payment flows"
echo "========================================="
echo ""
exec npm run dev
