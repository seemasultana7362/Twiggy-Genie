#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-http://localhost:3000}"

echo "1. Testing unauthenticated /mcp returns 401..."
STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE_URL/mcp" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}')
echo "   HTTP Status: $STATUS"
test "$STATUS" -eq 401

echo "2. Minting isolated eval user token via POST /api/eval/token..."
TOKEN_RESP=$(curl -sS -X POST "$BASE_URL/api/eval/token" \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":800}')
TOKEN=$(echo "$TOKEN_RESP" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.token || '');")
test -n "$TOKEN"
echo "   Minted token: ${TOKEN:0:12}..."

echo "3. Calling MCP tools/list at $BASE_URL/mcp..."
TOOLS_RESP=$(curl -sS -X POST "$BASE_URL/mcp" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}')
echo "$TOOLS_RESP" | node -e "
  const d = JSON.parse(require('fs').readFileSync(0,'utf8'));
  const names = (d.result?.tools || []).map(t => t.name).sort();
  console.log('   Tools (' + names.length + '):', names.join(', '));
  const expected = ['add_to_cart','cancel_order','get_menu','place_order','preview_order','search_restaurants','track_order','view_cart'];
  if (JSON.stringify(names) !== JSON.stringify(expected)) {
    console.error('Tool mismatch! Expected:', expected);
    process.exit(1);
  }
"

echo "4. Calling search_restaurants..."
SEARCH_RESP=$(curl -sS -X POST "$BASE_URL/mcp" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"search_restaurants","arguments":{"city":"Bengaluru","limit":3}}}')
echo "$SEARCH_RESP" | head -c 400
echo ""
echo "MCP smoke verification passed!"
