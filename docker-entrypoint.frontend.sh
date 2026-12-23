#!/bin/sh
set -eu

PORT="${PORT:-8080}"
RAW_API_BASE_URL="${API_BASE_URL:-}"

# Validate PORT is strictly numeric
case "$PORT" in
  ''|*[!0-9]*)
    echo "[VEXPLAY] Invalid PORT value; defaulting to 8080." >&2
    PORT="8080"
    ;;
esac

# Validate API_BASE_URL strictly to prevent script injection into /config.js
SAFE_API_BASE_URL=""
if [ -n "$RAW_API_BASE_URL" ]; then
  # Allow clean http(s) URLs only (no quotes, backslashes, semicolons, spaces, or angle brackets)
  if printf '%s' "$RAW_API_BASE_URL" | grep -Eq '^https?://[A-Za-z0-9._~:/?#@!$&()*+,=%-]+$'; then
    SAFE_API_BASE_URL="${RAW_API_BASE_URL%/}"
  else
    echo "[VEXPLAY] Ignoring invalid API_BASE_URL (must be an http:// or https:// URL without quotes or spaces)." >&2
  fi
fi

# Write runtime configuration (strictly public API_BASE_URL only; never write secrets here)
cat > /usr/share/nginx/html/config.js <<EOF
window.__VEXPLAY_CONFIG__ = {
  API_BASE_URL: "${SAFE_API_BASE_URL}"
};
EOF

# Render nginx server configuration with Cloud Run PORT
envsubst '${PORT}' < /etc/nginx/conf.d/default.conf.template > /etc/nginx/conf.d/default.conf

exec nginx -g 'daemon off;'
