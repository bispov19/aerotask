// SPDX-License-Identifier: LicenseRef-MIT-Attribution
// AeroTask
// Copyright (c) 2026 Vinícius de Souza Bispo
// Licensed under the MIT License with Attribution Requirement - see LICENSE file
// Movimento dos pop-ups: UM lugar para durações, curvas, escala, deslize e o
// jeito de abrir e fechar. Todo pop-up que sai da barra passa por aqui: menus
// do AeroTask, submenus, centro de controle, relógio, alertas, HUD do centro
// e os menus de outras extensões na barra (PanelPopupMotion, abaixo) — menos
// os que já têm animação própria (a Wavebar, com os mesmos números daqui).
//
// O movimento (pedido do usuário, 2026-12-09): abre com fade + escala de 0,96
// para 1 + um deslize curto, nascendo do botão clicado; fecha pelo caminho
// inverso, um pouco mais rápido, acelerando. Só mexemos em opacity, scale e
// translation do BALÃO inteiro: o vidro do Aero Blur fica na caixa do menu,
// DENTRO do balão — vidro e conteúdo recebem a mesma transformação e a mesma
// opacidade, no mesmo quadro (não há como se "descolarem"). Tamanho e lugar
// do balão não mudam durante a animação: nada de relayout, e o Aero Blur
// (0.10+) desfoca UMA vez por abertura e só reposiciona esse desfoque
// enquanto o balão se move e cresce.
//
// Curvas: a opacidade usa uma curva mais suave que a da escala. Com a mesma
// curva "cúbica" nas duas, o pop-up chegava a 88% de opacidade na metade do
// tempo e parecia aparecer de uma vez (medido em câmera lenta); ao fechar, a
// opacidade cai devagar no começo e rápido no fim, encurtando o trecho
// semitransparente (vidro meio desfocado sobre o fundo nítido = "fantasma").

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {PopupAnimation} from 'resource:///org/gnome/shell/ui/boxpointer.js';

// Durações, escala e deslize iguais aos do card de mídia da Wavebar (que
// tem animação própria e não é tocado daqui): a mesma sensação em toda a barra.
export const POPUP_OPEN_TIME = 240; // ms
export const POPUP_OPEN_MODE = Clutter.AnimationMode.EASE_OUT_CUBIC; // escala e deslize
export const POPUP_OPEN_FADE_MODE = Clutter.AnimationMode.EASE_OUT_QUAD; // opacidade
export const POPUP_CLOSE_TIME = 170; // ms
export const POPUP_CLOSE_MODE = Clutter.AnimationMode.EASE_IN_QUAD; // escala e deslize
export const POPUP_CLOSE_FADE_MODE = Clutter.AnimationMode.EASE_IN_CUBIC; // opacidade
export const POPUP_START_SCALE = 0.96;
export const POPUP_RISE = 10; // px lógicos (× escala da tela), na direção do botão

const MOTION_MARK = Symbol('aerotask-popup-motion');

/** "Reduzir movimento" do GNOME: só o fade (sem escala nem deslize). */
function useMotion() {
    return St.Settings.get().reducedMotion !== St.ReducedMotion.REDUCE;
}

/**
 * Estado "fechado" do movimento (de onde abre e para onde fecha).
 *
 * @param {object} from - {pivotX, pivotY, dx, dy}
 * @returns {object} propriedades do ator
 */
function hiddenState(from) {
    if (!useMotion())
        return {opacity: 0, scale_x: 1, scale_y: 1, translation_y: 0};
    const state = {opacity: 0, scale_x: POPUP_START_SCALE, scale_y: POPUP_START_SCALE};
    if (from.dy)
        state.translation_y = from.dy;
    if (from.dx)
        state.translation_x = from.dx;
    return state;
}

/**
 * Anima até "aberto" a partir de onde o ator estiver (reabrir no meio do
 * fechamento continua do ponto atual, sem piscar).
 *
 * @param {Clutter.Actor} actor
 * @param {object} from - {pivotX, pivotY, dx, dy}
 * @param {Function} [onComplete]
 */
function easeIn(actor, from, onComplete) {
    actor.remove_all_transitions();
    actor.set_pivot_point(from.pivotX, from.pivotY);
    const transform = {scale_x: 1, scale_y: 1};
    if (from.dy)
        transform.translation_y = 0;
    if (from.dx)
        transform.translation_x = 0;
    actor.ease({...transform, duration: POPUP_OPEN_TIME, mode: POPUP_OPEN_MODE});
    actor.ease({
        opacity: 255,
        duration: POPUP_OPEN_TIME,
        mode: POPUP_OPEN_FADE_MODE,
        onComplete: () => onComplete?.(),
    });
}

/**
 * Anima até "fechado"; onComplete só se terminou de verdade (uma reabertura
 * no meio interrompe e não chama).
 *
 * @param {Clutter.Actor} actor
 * @param {object} from - {pivotX, pivotY, dx, dy}
 * @param {Function} [onComplete]
 */
function easeOut(actor, from, onComplete) {
    actor.remove_all_transitions();
    actor.set_pivot_point(from.pivotX, from.pivotY);
    const {opacity, ...transform} = hiddenState(from);
    actor.ease({...transform, duration: POPUP_CLOSE_TIME, mode: POPUP_CLOSE_MODE});
    actor.ease({
        opacity,
        duration: POPUP_CLOSE_TIME,
        mode: POPUP_CLOSE_FADE_MODE,
        onStopped: finished => {
            if (finished)
                onComplete?.();
        },
    });
}

/** Volta o ator ao estado neutro (sem escala nem deslize). */
function resetTransform(actor) {
    actor.scale_x = 1;
    actor.scale_y = 1;
    actor.translation_y = 0;
}

// ----- HUD e outros atores soltos (sem botão de origem) ---------------------

const CENTER = {pivotX: 0.5, pivotY: 0.5, dx: 0, dy: 0};

/**
 * Mostra um ator solto (ex.: HUD do centro): cresce do centro dele.
 *
 * @param {Clutter.Actor} actor
 * @param {Function} [onComplete]
 */
export function popIn(actor, onComplete = null) {
    if (!actor.visible) {
        actor.set_pivot_point(0.5, 0.5);
        actor.set(hiddenState(CENTER));
        actor.show();
    }
    easeIn(actor, CENTER, onComplete);
}

/**
 * Esconde um ator solto pelo caminho inverso e o esconde de verdade no fim.
 *
 * @param {Clutter.Actor} actor
 * @param {Function} [onComplete]
 */
export function popOut(actor, onComplete = null) {
    easeOut(actor, CENTER, () => {
        actor.hide();
        resetTransform(actor);
        onComplete?.();
    });
}

// ----- Balões (BoxPointer) --------------------------------------------------------

/**
 * De onde o balão nasce: pivô no ponto do botão para onde ele aponta, e o
 * deslize vem do lado do botão. Medido com a posição final do balão (a do
 * último layout; numa 1ª abertura ainda não existe e o pivô é recalculado
 * quando o layout chega, antes do 1º quadro pintado).
 *
 * @param {BoxPointer.BoxPointer} bp
 * @returns {object} {pivotX, pivotY, dx, dy}
 */
function originOf(bp) {
    const side = bp._arrowSide ?? St.Side.TOP;
    const rise = POPUP_RISE * St.ThemeContext.get_for_stage(global.stage).scale_factor;
    const from = {pivotX: 0.5, pivotY: 0, dx: 0, dy: -rise};
    switch (side) {
        case St.Side.BOTTOM:
            Object.assign(from, {pivotY: 1, dy: rise});
            break;
        case St.Side.LEFT:
            Object.assign(from, {pivotX: 0, pivotY: 0.5, dx: -rise, dy: 0});
            break;
        case St.Side.RIGHT:
            Object.assign(from, {pivotX: 1, pivotY: 0.5, dx: rise, dy: 0});
            break;
    }
    // Ponto do botão (centro, ou a borda conforme o alinhamento do balão).
    const source = bp._sourceActor;
    const box = bp.allocation;
    const width = box ? box.x2 - box.x1 : 0;
    if ((side === St.Side.TOP || side === St.Side.BOTTOM) && source && width > 0 &&
        source.get_stage()) {
        const [sx] = source.get_transformed_position();
        const [sw] = source.get_transformed_size();
        const align = bp._sourceAlignment ?? 0.5;
        // O balão pode estar deslocado (relógio: translation_x de alinhamento
        // à borda): a conta é na posição em que ele é desenhado.
        const left = box.x1 + bp.translation_x;
        from.pivotX = Math.min(1, Math.max(0, (sx + sw * align - left) / width));
    }
    return from;
}

/**
 * Troca, SÓ neste balão, o abrir/fechar do GNOME pelo movimento daqui. Vale
 * para qualquer chamada: clique, troca de menu passando o mouse, teclado,
 * Esc. Chamar de novo no mesmo balão não faz nada.
 *
 * @param {BoxPointer.BoxPointer} boxPointer
 * @returns {Function} desfaz (volta aos métodos do GNOME)
 */
export function softenBoxPointer(boxPointer) {
    if (boxPointer[MOTION_MARK])
        return boxPointer[MOTION_MARK];
    const proto = Object.getPrototypeOf(boxPointer);
    let layoutId = 0;
    const stopFollowingLayout = () => {
        if (layoutId)
            boxPointer.disconnect(layoutId);
        layoutId = 0;
    };

    boxPointer.open = function(animate, onComplete) {
        stopFollowingLayout();
        if (!animate) {
            // Sem animação: o caminho do GNOME, intacto.
            this.remove_all_transitions();
            resetTransform(this);
            proto.open.call(this, PopupAnimation.NONE, onComplete);
            return;
        }
        // Reabrindo no meio do fechamento: guardamos o ponto atual (o
        // open() do GNOME sem animação poria tudo no estado final).
        const midway = this.visible
            ? {opacity: this.opacity, scale_x: this.scale_x, scale_y: this.scale_y,
                translation_y: this.translation_y}
            : null;
        proto.open.call(this, PopupAnimation.NONE, null);
        const from = originOf(this);
        this.set_pivot_point(from.pivotX, from.pivotY);
        this.set(midway ?? hiddenState(from));
        easeIn(this, from, () => {
            stopFollowingLayout();
            onComplete?.();
        });
        // 1ª abertura (ou o balão mudou de lugar): o pivô certo só existe
        // depois do layout, que acontece antes de o 1º quadro ser pintado.
        layoutId = this.connect('notify::allocation', () => {
            const now = originOf(this);
            this.set_pivot_point(now.pivotX, now.pivotY);
        });
    };

    boxPointer.close = function(animate, onComplete) {
        stopFollowingLayout();
        if (!animate || !this.visible) {
            this.remove_all_transitions();
            resetTransform(this);
            proto.close.call(this, PopupAnimation.NONE, onComplete);
            return;
        }
        // Como o GNOME: durante o fechamento, nada de cliques nem teclas.
        if (this._muteInput)
            this._muteInput.enabled = true;
        if (this._muteKeys)
            this._muteKeys.enabled = true;
        easeOut(this, originOf(this), () => {
            resetTransform(this);
            proto.close.call(this, PopupAnimation.NONE, onComplete);
        });
    };

    const ours = {open: boxPointer.open, close: boxPointer.close};
    const restore = () => {
        stopFollowingLayout();
        // Só apaga o que ainda é nosso (o dono do menu pode ter posto a
        // própria animação depois de nós).
        for (const key of ['open', 'close']) {
            if (boxPointer[key] === ours[key])
                delete boxPointer[key];
        }
        delete boxPointer[MOTION_MARK];
    };
    boxPointer[MOTION_MARK] = restore;
    return restore;
}

// ----- Menus de outras extensões na barra -----------------------------------------

/**
 * Todo menu registrado no gerenciador de menus da barra ganha o mesmo
 * movimento (ex.: OneShot, teclado, acessibilidade). Só a INSTÂNCIA do balão
 * é trocada; nada no código das outras extensões muda, e tudo volta ao
 * normal no destroy(). Balão que o dono já animou do jeito dele (o card da
 * Wavebar) fica como está.
 */
export class PanelPopupMotion {
    constructor() {
        this._restores = new Map();
        const manager = Main.panel.menuManager;
        for (const menu of manager._menus ?? [])
            this._take(menu);
        // Menus que chegarem depois (outra extensão ativada mais tarde).
        const original = manager.addMenu;
        this._manager = manager;
        this._addMenu = (menu, position) => {
            original.call(manager, menu, position);
            this._take(menu);
        };
        manager.addMenu = this._addMenu;
    }

    _take(menu) {
        const bp = menu?._boxPointer;
        if (!bp || this._restores.has(menu) || bp[MOTION_MARK])
            return;
        // O dono já deu ao balão uma animação própria (ex.: o card da
        // Wavebar): é dele, não mexemos.
        if (Object.hasOwn(bp, 'open') || Object.hasOwn(bp, 'close'))
            return;
        this._restores.set(menu, softenBoxPointer(bp));
        menu.connectObject('destroy', () => this._restores.delete(menu), this);
    }

    destroy() {
        // addMenu foi trocado só na instância: apagar devolve o do protótipo
        // (se ninguém o trocou de novo depois de nós).
        if (this._manager.addMenu === this._addMenu)
            delete this._manager.addMenu;
        for (const [menu, restore] of this._restores) {
            menu.disconnectObject(this);
            restore();
        }
        this._restores.clear();
    }
}
