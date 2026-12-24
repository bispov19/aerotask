// SPDX-License-Identifier: LicenseRef-MIT-Attribution
// AeroTask
// Copyright (c) 2026 Vinícius de Souza Bispo
// Licensed under the MIT License with Attribution Requirement - see LICENSE file
//
// Forma do destaque dos botões da barra (mouse em cima, menu aberto).
//
// Por que existe: o CSS não sabe a LARGURA de um botão nem o que está
// desenhado dentro dele, então não consegue escolher a forma sozinho. Pedido
// do usuário (2026-12-24): o destaque acompanha a forma do ícone.
//
// Três casos, para todo `.panel-button` da barra (do GNOME, nossos e de
// outras extensões, inclusive os que aparecerem depois):
//
// 1. O botão já DESENHA uma forma arredondada própria — um filho com fundo
//    colorido e cantos de pílula/círculo, como a pílula azul da Wavebar. O
//    destaque vira essa mesma forma, no MESMO lugar e tamanho (PILL_CLASS +
//    bordas em linha, ver abaixo).
// 2. Botão de UM ícone (área do destaque quadrada): círculo (ROUND_CLASS).
// 3. Os demais (texto, bateria, dois ícones…): retângulo de cantos
//    arredondados (regra geral do stylesheet.css).
//
// Como o destaque fica exatamente sobre a forma do caso 1: o destaque do tema
// é uma sombra "inset" pintada DENTRO da borda (transparente) do botão. O
// `PanelMenu.ButtonBox` do GNOME posiciona o filho só pela folga lateral
// (`-natural-hpadding`) e ignora a borda (conferido em ui/panelMenu.js do
// GNOME 51), então podemos dar a cada lado a borda que quisermos sem mover
// nada: borda de cada lado = distância da forma até aquela borda do botão.
//
// Medimos depois do layout (later BEFORE_REDRAW) quando o tamanho do botão ou
// da forma muda. Só classes e bordas mudam (bordas não mudam o tamanho nem a
// posição do conteúdo), então não há ciclo de layout. No destroy() tiramos
// tudo o que pusemos.

import Meta from 'gi://Meta';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export const ROUND_CLASS = 'aerotask-panel-button-round';
export const PILL_CLASS = 'aerotask-panel-button-pill';
/** Diferença (px) entre largura e altura do destaque ainda considerada "quadrada". */
const SQUARE_TOLERANCE = 2;
/** Até onde descer a partir das caixas da barra (a barra de menus é uma caixa dentro de outra). */
const MAX_DEPTH = 4;
/** Até onde procurar a forma desenhada dentro do botão (Wavebar: botão → pilha → pílula). */
const SHAPE_DEPTH = 3;
/** A forma tem de ter ao menos esta altura (px lógicos) para ser "o ícone". */
const SHAPE_MIN_HEIGHT = 14;

export class PanelHighlight {
    constructor() {
        /** Botões vigiados. */
        this._buttons = new Set();
        /** Atores intermediários vigiados (`child-added`). */
        this._parents = new Set();
        /** Botões esperando nova medida. */
        this._pending = new Set();
        /** Botão → texto das bordas que pusemos no estilo em linha dele. */
        this._borders = new Map();
        /** Botão → forma vigiada (a forma anda sem o botão mudar de tamanho). */
        this._shapes = new Map();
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
                this._borders.delete(button);
                this._watchShape(button, null);
            },
            this);
        this._queue(button);
    }

    /**
     * Mede depois do layout, antes de desenhar: mudar o estilo DENTRO da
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
        const width = button.allocation.get_width();
        const height = button.allocation.get_height();
        if (width <= 0 || height <= 0)
            return;

        // Caso 1: forma própria arredondada → o destaque é ela.
        const shape = this._findShape(button, 0, 0, 0);
        this._watchShape(button, shape?.actor ?? null);
        if (shape) {
            const {x1, y1, x2, y2} = shape;
            this._setBorders(button,
                `border-top-width: ${px(y1)}px; border-bottom-width: ${px(height - y2)}px; ` +
                `border-left-width: ${px(x1)}px; border-right-width: ${px(width - x2)}px;`);
            setClass(button, PILL_CLASS, true);
            setClass(button, ROUND_CLASS, false);
            return;
        }
        // Sem forma própria: bordas do tema (a nossa regra geral).
        if (this._setBorders(button, null))
            return; // o estilo muda → style-changed → medimos de novo com as bordas certas
        setClass(button, PILL_CLASS, false);

        // Casos 2 e 3: quadrado → círculo; senão, retângulo arredondado.
        const node = button.get_theme_node();
        const hw = width - node.get_border_width(St.Side.LEFT) - node.get_border_width(St.Side.RIGHT);
        const hh = height - node.get_border_width(St.Side.TOP) - node.get_border_width(St.Side.BOTTOM);
        setClass(button, ROUND_CLASS, hw > 0 && hh > 0 && Math.abs(hw - hh) <= SQUARE_TOLERANCE);
    }

    /**
     * O 1º filho visível que pinta um fundo com cantos de pílula ou círculo
     * (raio de pelo menos metade do lado menor). Devolve o retângulo dele nas
     * coordenadas do botão.
     */
    _findShape(actor, offsetX, offsetY, depth) {
        if (depth >= SHAPE_DEPTH)
            return null;
        for (const child of actor.get_children()) {
            if (!child.visible || !child.mapped || !(child instanceof St.Widget))
                continue;
            const box = child.allocation;
            const x1 = offsetX + box.x1;
            const y1 = offsetY + box.y1;
            const w = box.get_width();
            const h = box.get_height();
            if (!Number.isFinite(x1) || !Number.isFinite(y1))
                continue;
            if (w > 0 && h >= SHAPE_MIN_HEIGHT) {
                const node = child.get_theme_node();
                const radius = node.get_border_radius(St.Corner.TOPLEFT);
                if (node.get_background_color().alpha > 0 && radius * 2 >= Math.min(w, h) - 1)
                    return {actor: child, x1, y1, x2: x1 + w, y2: y1 + h};
            }
            const inner = this._findShape(child, x1, y1, depth + 1);
            if (inner)
                return inner;
        }
        return null;
    }

    /** Vigia a forma de um botão: ela pode crescer/andar sem o botão mudar. */
    _watchShape(button, shape) {
        const old = this._shapes.get(button) ?? null;
        if (old === shape)
            return;
        old?.disconnectObject(this);
        this._shapes.delete(button);
        if (!shape)
            return;
        this._shapes.set(button, shape);
        shape.connectObject(
            'notify::allocation', () => this._queue(button),
            'destroy', () => {
                this._shapes.delete(button);
                this._queue(button);
            },
            this);
    }

    /**
     * Troca as NOSSAS bordas no estilo em linha do botão (o resto do estilo,
     * que pode ser do dono do botão, fica intacto). `null` tira as nossas.
     * Devolve true se o estilo mudou.
     */
    _setBorders(button, declarations) {
        const previous = this._borders.get(button) ?? null;
        if (previous === declarations)
            return false;
        let style = button.style ?? '';
        if (previous)
            style = style.replace(previous, '');
        if (declarations) {
            style = `${style}${declarations}`;
            this._borders.set(button, declarations);
        } else {
            this._borders.delete(button);
        }
        button.style = style || null;
        return true;
    }

    destroy() {
        if (this._laterId) {
            global.compositor.get_laters().remove(this._laterId);
            this._laterId = 0;
        }
        for (const shape of this._shapes.values())
            shape.disconnectObject(this);
        for (const button of this._buttons) {
            button.disconnectObject(this);
            this._setBorders(button, null);
            button.remove_style_class_name(ROUND_CLASS);
            button.remove_style_class_name(PILL_CLASS);
        }
        for (const actor of this._parents)
            actor.disconnectObject(this);
        this._buttons.clear();
        this._parents.clear();
        this._pending.clear();
        this._borders.clear();
        this._shapes.clear();
    }
}

/** Borda inteira e nunca negativa (a forma pode passar um pouco do botão). */
function px(value) {
    return Math.max(0, Math.round(value));
}

/** Liga/desliga uma classe só se mudou (cada troca recalcula o estilo). */
function setClass(actor, name, on) {
    if (on === actor.has_style_class_name(name))
        return;
    if (on)
        actor.add_style_class_name(name);
    else
        actor.remove_style_class_name(name);
}
