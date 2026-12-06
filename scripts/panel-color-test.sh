#!/usr/bin/env bash
# SPDX-License-Identifier: LicenseRef-MIT-Attribution
# AeroTask
# Copyright (c) 2026 Vinícius de Souza Bispo
# Licensed under the MIT License with Attribution Requirement - see LICENSE file
#
# Cor do texto da barra × as outras extensões (precisa do Shell aninhado:
# ./scripts/nested-restart.sh). Desliga cada outra extensão ativa, UMA POR VEZ,
# confere a cor dos textos/ícones da barra e liga de novo. No fim, recarrega o
# tema do Shell e confere outra vez. Se alguma mudar a cor, ela aparece como
# FALHOU com a cor antes e depois.
#
# Uso: ./scripts/panel-color-test.sh

set -euo pipefail
cd "$(dirname "$0")/.."

./scripts/nested-eval.sh "(async () => {
  const m = Main.extensionManager;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const mine = ['aerotask@bispov19', 'aerotask-devtools@bispov19'];
  // A cor que o tema calcula para um botão da barra (o que você vê).
  const color = () => {
    const button = Main.panel.statusArea.quickSettings;
    const c = button.get_theme_node().get_foreground_color();
    const tone = Main.panel.has_style_class_name('aerotask-panel-text-dark') ? 'escura' : 'clara';
    return tone + ' rgba(' + [c.red, c.green, c.blue, c.alpha].join(',') + ')';
  };
  await wait(500);
  const base = color();
  const rows = [];
  const others = [...m._extensions.values()]
    .filter(e => e.state === 1 && !mine.includes(e.uuid)).map(e => e.uuid);
  for (const uuid of others) {
    m.disableExtension(uuid); await wait(700);
    const off = color();
    m.enableExtension(uuid); await wait(900);
    const on = color();
    rows.push({uuid, desligada: off, religada: on, ok: off === base && on === base});
  }
  // Recarregar o tema do Shell (o mesmo que o User Themes faz).
  Main.loadTheme(); await wait(900);
  const theme = color();
  rows.push({uuid: '(tema do Shell recarregado)', desligada: theme, religada: theme, ok: theme === base});
  return {base, rows};
})()" | sed "s/^(true, '//; s/')\$//" | python3 -I -c '
import json, sys
raw = sys.stdin.read()
try:
    data = json.loads(raw)
except json.JSONDecodeError:
    print("Falha no Eval:", raw); sys.exit(1)
print("cor de partida:", data["base"])
bad = 0
for r in data["rows"]:
    mark = "✓" if r["ok"] else "✗"
    bad += not r["ok"]
    print("  %s %s: desligada %s; religada %s" % (mark, r["uuid"], r["desligada"], r["religada"]))
print("RESULTADO:", "OK" if bad == 0 else f"FALHOU ({bad})")
sys.exit(1 if bad else 0)
'
