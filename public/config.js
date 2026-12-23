// Runtime configuration pointing the frontend to the live noconfig Express backend.
// On Google Cloud Run, docker-entrypoint.frontend.sh overwrites this file at startup
// using the API_BASE_URL environment variable (no rebuild required).
window.__VEXPLAY_CONFIG__ = {
  API_BASE_URL: "https://vexplay.noconfig.online"
};
