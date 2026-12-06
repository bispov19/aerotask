#!/usr/bin/env bash
# SPDX-License-Identifier: LicenseRef-MIT-Attribution
# AeroTask
# Copyright (c) 2026 Vinícius de Souza Bispo
# Licensed under the MIT License with Attribution Requirement - see LICENSE file
#
# Cor do texto da barra × as outras extensões (precisa do Shell aninhado:
# ./scripts/nested-restart.sh). A barra tem de ficar BRANCA sempre
# (PANEL_FOREGROUND em lib/panelLook.js). Confere TODO rótulo e ícone visível
# da barra; desliga cada outra extensão ativa, UMA POR VEZ, confere de novo e
# a liga de volta; no fim, recarrega o tema do Shell e confere outra vez.
#
# Uso: ./scripts/panel-color-test.sh

set -euo pipefail
cd "$(dirname "$0")/.."

./scripts/nested-eval.sh "(async () => {
  const m = Main.extensionManager;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const mine = ['aerotask@bispov19', 'aerotask-devtools@bispov19'];
  // Todo rótulo e ícone simbólico visível dentro dos botões da barra: quantos
  // NÃO estão brancos (o que você vê é a cor que o tema calcula para eles).
  const color = () => {
    const off = [];
    let total = 0;
    const walk = (actor, inButton) => {
      if (!actor.visible)
        return;
      const button = inButton || actor.has_style_class_name?.('panel-button');
      const name = actor.constructor.name;
      if (button && (name === 'St_Label' || name === 'St_Icon') && actor.get_stage()) {
        const icon = name === 'St_Icon';
        // Ícones coloridos de verdade (logo colorido, ícone de app) não contam.
        const symbolic = !icon || actor.get_theme_node().get_icon_style() !== 2;
        if (symbolic) {
          total++;
          const c = actor.get_theme_node().get_foreground_color();
          if (c.red !== 255 || c.green !== 255 || c.blue !== 255)
            off.push(name + '(' + (actor.text ?? actor.icon_name ?? '') + ')=' + [c.red, c.green, c.blue].join(','));
        }
      }
      for (const child of actor.get_children())
        walk(child, button);
    };
    walk(Main.panel, false);
    return off.length ? 'NÃO branco: ' + off.slice(0, 4).join(' ') : 'branco (' + total + ' itens)';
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
    rows.push({uuid, desligada: off, religada: on, ok: off.startsWith('branco') && on.startsWith('branco')});
  }
  // Recarregar o tema do Shell (o mesmo que o User Themes faz).
  Main.loadTheme(); await wait(900);
  const theme = color();
  rows.push({uuid: '(tema do Shell recarregado)', desligada: theme, religada: theme, ok: theme.startsWith('branco')});
  rows.unshift({uuid: '(início)', desligada: base, religada: base, ok: base.startsWith('branco')});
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
