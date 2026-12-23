// Default empty runtime configuration for local development and same-origin preview.
// On Google Cloud Run, docker-entrypoint.frontend.sh overwrites this file at startup
// using the API_BASE_URL environment variable (no rebuild required).
window.__VEXPLAY_CONFIG__ = window.__VEXPLAY_CONFIG__ || {};
