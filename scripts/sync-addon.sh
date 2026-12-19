#!/bin/sh
# Copy the built integration into the add-on folder, so the add-on image ships it.
set -e
cd "$(dirname "$0")/.."
rm -rf horasanev/integration
mkdir -p horasanev/integration
cp -R custom_components/horasanev/. horasanev/integration/
find horasanev/integration -name '__pycache__' -type d -prune -exec rm -rf {} +
# Keep the add-on version equal to the integration version.
version=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' custom_components/horasanev/manifest.json)
sed -i.bak "s/^version: .*/version: \"${version}\"/" horasanev/config.yaml && rm -f horasanev/config.yaml.bak
echo "Add-on synced at version ${version}"
