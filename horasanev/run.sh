#!/usr/bin/with-contenv bashio
# shellcheck shell=bash
# Installs the HorasanEv integration into Home Assistant, restarts Home Assistant
# when the files changed, and adds the integration so the sidebar panel appears.
set -e

SRC=/opt/horasanev/horasanev
CONFIG_DIR=/homeassistant
DEST="${CONFIG_DIR}/custom_components/horasanev"
CORE=http://supervisor/core/api
AUTH="Authorization: Bearer ${SUPERVISOR_TOKEN}"

hash_dir() {
  (cd "$1" && find . -type f ! -path '*/__pycache__/*' -print0 | sort -z | xargs -0 sha256sum | sha256sum | cut -d' ' -f1)
}

core_get() { curl -fsS -H "${AUTH}" "${CORE}$1"; }
core_post() { curl -fsS -X POST -H "${AUTH}" -H "Content-Type: application/json" -d "$2" "${CORE}$1"; }

wait_for_core() {
  local tries=0
  until core_get / >/dev/null 2>&1; do
    tries=$((tries + 1))
    if [ "${tries}" -ge 120 ]; then
      bashio::log.error "Home Assistant did not answer for 10 minutes."
      return 1
    fi
    sleep 5
  done
}

# 1. Copy the integration when it is missing or different.
changed=false
if [ ! -d "${DEST}" ] || [ "$(hash_dir "${SRC}")" != "$(hash_dir "${DEST}")" ]; then
  bashio::log.info "Installing the HorasanEv integration into custom_components."
  mkdir -p "${CONFIG_DIR}/custom_components"
  rm -rf "${DEST}.new"
  cp -a "${SRC}" "${DEST}.new"
  rm -rf "${DEST}"
  mv "${DEST}.new" "${DEST}"
  changed=true
else
  bashio::log.info "The HorasanEv integration is up to date."
fi

wait_for_core

# 2. Restart Home Assistant so that it loads the new files.
loaded=false
if core_get /config | jq -e '.components | index("horasanev")' >/dev/null; then
  loaded=true
fi

if [ "${changed}" = true ] || [ "${loaded}" = false ]; then
  # A fresh install is not known to Home Assistant until it restarts.
  if core_get /config/config_entries/flow_handlers 2>/dev/null | jq -e 'index("horasanev")' >/dev/null; then
    known=true
  else
    known=false
  fi
  if [ "${changed}" = true ] || [ "${known}" = false ]; then
    if bashio::config.true 'auto_restart'; then
      bashio::log.info "Restarting Home Assistant to load HorasanEv."
      bashio::core.restart
      sleep 20
      wait_for_core
    else
      bashio::log.warning "Restart Home Assistant to finish installing HorasanEv."
    fi
  fi
fi

# 3. Add the integration once, so that the sidebar panel appears.
entries=$(core_get /config/config_entries/entry 2>/dev/null | jq '[.[] | select(.domain == "horasanev")] | length' || echo 0)
if [ "${entries}" = "0" ]; then
  if flow=$(core_post /config/config_entries/flow '{"handler":"horasanev","show_advanced_options":false}' 2>/dev/null); then
    flow_id=$(echo "${flow}" | jq -r '.flow_id // empty')
    if [ -n "${flow_id}" ]; then
      result=$(core_post "/config/config_entries/flow/${flow_id}" '{}' 2>/dev/null || echo '{}')
      if [ "$(echo "${result}" | jq -r '.type')" = "create_entry" ]; then
        bashio::log.info "HorasanEv is ready. Open it from the sidebar."
      else
        bashio::log.warning "Could not add HorasanEv by itself: $(echo "${result}" | jq -c '.')"
      fi
    else
      bashio::log.warning "Could not add HorasanEv by itself: $(echo "${flow}" | jq -c '.')"
    fi
  else
    bashio::log.warning "Add HorasanEv in Settings > Devices & services > Add integration."
  fi
else
  bashio::log.info "HorasanEv is ready. Open it from the sidebar."
fi

# Keep running so the add-on shows as started; there is nothing else to do.
exec sleep infinity
