#!/usr/bin/env bash
# SPDX-License-Identifier: LicenseRef-MIT-Attribution
# AeroTask
# Copyright (c) 2026 Vinícius de Souza Bispo
# Licensed under the MIT License with Attribution Requirement - see LICENSE file
# Gera o pacote .zip da extensão em build/ usando a ferramenta OFICIAL
# (`gnome-extensions pack`) — o mesmo formato aceito pelo extensions.gnome.org.
#
# O pack inclui sozinho: metadata.json, extension.js, prefs.js e stylesheet.css.
# Todo o resto precisa ser listado com --extra-source.
# Com --podir ele também compila po/*.po em locale/<idioma>/LC_MESSAGES/*.mo.

set -euo pipefail
cd "$(dirname "$0")/.."

mkdir -p build

ARGS=(
    --force
    --out-dir=build
    --podir=po
    --gettext-domain=aerotask
    --extra-source=lib
    --extra-source=icons
    --extra-source=tray
    --extra-source=prefs
    --extra-source=LICENSE
)

# O schema de configurações só existirá a partir da fase em que criarmos opções.
SCHEMA=schemas/org.gnome.shell.extensions.aerotask.gschema.xml
[ -f "$SCHEMA" ] && ARGS+=(--schema="$SCHEMA")

gnome-extensions pack "${ARGS[@]}" .
echo "Pacote: build/aerotask@bispov19.shell-extension.zip"
