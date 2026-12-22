#!/bin/sh
# Copy the built integration into the add-on folder, so the add-on image ships it.
set -e
cd "$(dirname "$0")/.."
# The old iPad page loads its script by version, so an update is not hidden by Safari's cache.
version=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' custom_components/horasanev/manifest.json)
sed -i.bak "s/ipad\.js?v=[^\"]*/ipad.js?v=${version}/" custom_components/horasanev/frontend/ipad.html && rm -f custom_components/horasanev/frontend/ipad.html.bak
rm -rf horasanev/integration
mkdir -p horasanev/integration
cp -R custom_components/horasanev/. horasanev/integration/
find horasanev/integration -name '__pycache__' -type d -prune -exec rm -rf {} +
# Keep the add-on version equal to the integration version.
sed -i.bak "s/^version: .*/version: \"${version}\"/" horasanev/config.yaml && rm -f horasanev/config.yaml.bak
echo "Add-on synced at version ${version}"
