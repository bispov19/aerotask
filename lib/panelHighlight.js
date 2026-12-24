// SPDX-License-Identifier: LicenseRef-MIT-Attribution
// AeroTask
// Copyright (c) 2026 Vinícius de Souza Bispo
// Licensed under the MIT License with Attribution Requirement - see LICENSE file
//
// Forma do destaque dos botões da barra (mouse em cima, menu aberto).
//
// Por que existe: o CSS não sabe a LARGURA de um botão, então não consegue
// escolher a forma sozinho. Pedido do usuário (2026-12-24): um botão de UM
// ícone (o destaque é um quadrado de 22 × 22) ganha destaque REDONDO, que
// acompanha o desenho do ícone; os botões mais largos (texto, bateria, dois
// ícones…) continuam com um retângulo de cantos arredondados.
//
// Como: vigiamos os botões da barra (`.panel-button`, do GNOME, nossos e de
// outras extensões, inclusive os que aparecerem depois) e, quando o tamanho
// deles muda, medimos a área do destaque (a alocação menos a borda — a sombra
// "inset" do tema é pintada DENTRO da borda). Se ela é (quase) quadrada, o
// botão ganha a classe ROUND_CLASS; o stylesheet.css troca o raio para um
// círculo. Só a classe muda (nenhum tamanho), então não há ciclo de layout.
// No destroy() tiramos a classe de todos.

import Meta from 'gi://Meta';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export const ROUND_CLASS = 'aerotask-panel-button-round';
/** Diferença (px) entre largura e altura do destaque ainda considerada "quadrada". */
const SQUARE_TOLERANCE = 2;
/** Até onde descer a partir das caixas da barra (a barra de menus é uma caixa dentro de outra). */
const MAX_DEPTH = 4;

export class PanelHighlight {
    constructor() {
        /** Botões vigiados. */
        this._buttons = new Set();
        /** Atores intermediários vigiados (`child-added`). */
        this._parents = new Set();
        /** Botões esperando nova medida. */
        this._pending = new Set();
        this._laterId = 0;

        const boxes = [Main.panel._leftBox, Main.panel._centerBox, Main.panel._rightBox];
        for (const box of boxes)
            this._scan(box, 0);
    }

    /** Procura botões dentro de `actor` e passa a vigiar os novos filhos dele. */
    _scan(actor, depth) {
        if (!actor || depth > MAX_DEPTH)
            return;
        if (actor.has_style_class_name?.('panel-button')) {
            this._watchButton(actor);
            return;
        }
        if (!this._parents.has(actor)) {
            this._parents.add(actor);
            actor.connectObject(
                'child-added', (_actor, child) => this._scan(child, depth + 1),
                'destroy', () => this._parents.delete(actor),
                this);
        }
        for (const child of actor.get_children())
            this._scan(child, depth + 1);
    }

    _watchButton(button) {
        if (this._buttons.has(button))
            return;
        this._buttons.add(button);
        button.connectObject(
            'notify::allocation', () => this._queue(button),
            'notify::mapped', () => this._queue(button),
            // A borda vem do tema: muda se o tema (ou a nossa regra) mudar.
            'style-changed', () => this._queue(button),
            'destroy', () => {
                this._buttons.delete(button);
                this._pending.delete(button);
            },
            this);
        this._queue(button);
    }

    /**
     * Mede depois do layout, antes de desenhar: trocar a classe DENTRO da
     * alocação geraria um novo pedido de layout no meio dela.
     */
    _queue(button) {
        this._pending.add(button);
        if (this._laterId)
            return;
        this._laterId = global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            this._laterId = 0;
            const buttons = [...this._pending];
            this._pending.clear();
            for (const b of buttons)
                this._update(b);
            return false;
        });
    }

    _update(button) {
        // Fora da tela o tema ainda não foi calculado (e pedir o nó do tema
        // de um ator fora do palco gera aviso): mede quando ele aparecer.
        if (!button.mapped)
            return;
        // Sem alocação válida ainda: o próximo notify::allocation traz a medida.
        const box = button.allocation;
        const width = box.get_width();
        const height = box.get_height();
        if (width <= 0 || height <= 0)
            return;

        const node = button.get_theme_node();
        const hw = width - node.get_border_width(St.Side.LEFT) - node.get_border_width(St.Side.RIGHT);
        const hh = height - node.get_border_width(St.Side.TOP) - node.get_border_width(St.Side.BOTTOM);
        const round = hw > 0 && hh > 0 && Math.abs(hw - hh) <= SQUARE_TOLERANCE;

        if (round !== button.has_style_class_name(ROUND_CLASS)) {
            if (round)
                button.add_style_class_name(ROUND_CLASS);
            else
                button.remove_style_class_name(ROUND_CLASS);
        }
    }

    destroy() {
        if (this._laterId) {
            global.compositor.get_laters().remove(this._laterId);
            this._laterId = 0;
        }
        for (const button of this._buttons) {
            button.disconnectObject(this);
            button.remove_style_class_name(ROUND_CLASS);
        }
        for (const actor of this._parents)
            actor.disconnectObject(this);
        this._buttons.clear();
        this._parents.clear();
        this._pending.clear();
    }
}
