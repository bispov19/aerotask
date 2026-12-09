// SPDX-License-Identifier: LicenseRef-MIT-Attribution
// AeroTask
// Copyright (c) 2026 Vinícius de Souza Bispo
// Licensed under the MIT License with Attribution Requirement - see LICENSE file
// Movimento dos pop-ups: UM lugar para durações, curvas e o jeito de abrir e
// fechar (pedido do usuário, 2026-12-09: "a maior fluidez possível").
//
// Por que só a OPACIDADE. Com o Aero Blur no modo dinâmico, o vidro de um
// pop-up relê a tela atrás dele e a desfoca; esse desfoque é REAPROVEITADO
// enquanto o pop-up fica no mesmo lugar e no mesmo tamanho (lib/render/
// glassEffect.js do Aero Blur). O GNOME abre e fecha o balão deslizando 6 px
// e encolhendo para 0,96: cada quadro muda o lugar e o tamanho, e o desfoque
// inteiro era refeito a cada quadro — medido: 15 de 16 quadros refeitos ao
// abrir um menu, com quadros de 33 ms numa GPU integrada. Mexendo só na
// opacidade, o pop-up já nasce no tamanho e no lugar finais: o desfoque é
// feito UMA vez e a animação só "acende" o que já está pronto.
//
// Durações e curvas: as mesmas da Orla Dock (menu iniciar: abre em 200 ms,
// fecha em 150 ms) — abrir desacelerando no fim, fechar acelerando.

import Clutter from 'gi://Clutter';

import {PopupAnimation} from 'resource:///org/gnome/shell/ui/boxpointer.js';

export const POPUP_OPEN_TIME = 200; // ms
export const POPUP_OPEN_MODE = Clutter.AnimationMode.EASE_OUT_CUBIC;
export const POPUP_CLOSE_TIME = 150; // ms
export const POPUP_CLOSE_MODE = Clutter.AnimationMode.EASE_IN_QUAD;

/**
 * Aparece com fade (cancela o que estiver em andamento antes: abrir e fechar
 * rápido nunca empilha animações). O ease() do Shell respeita "Reduzir
 * animação" (duração 0).
 *
 * @param {Clutter.Actor} actor
 * @param {Function} [onComplete]
 */
export function fadeIn(actor, onComplete = null) {
    actor.remove_all_transitions();
    actor.ease({
        opacity: 255,
        duration: POPUP_OPEN_TIME,
        mode: POPUP_OPEN_MODE,
        onComplete: () => onComplete?.(),
    });
}

/**
 * Some com fade; onComplete só quando terminou de verdade (interrompido por
 * uma nova abertura, não chama).
 *
 * @param {Clutter.Actor} actor
 * @param {Function} [onComplete]
 */
export function fadeOut(actor, onComplete = null) {
    actor.remove_all_transitions();
    actor.ease({
        opacity: 0,
        duration: POPUP_CLOSE_TIME,
        mode: POPUP_CLOSE_MODE,
        onStopped: finished => {
            if (finished)
                onComplete?.();
        },
    });
}

/**
 * Troca, SÓ neste balão, o abrir/fechar do GNOME (deslize + escala) por fade
 * com as curvas daqui. Vale para qualquer chamada: clique, troca de menu
 * passando o mouse (o gerenciador de menus pede FADE), teclado, Esc.
 *
 * @param {BoxPointer.BoxPointer} boxPointer
 * @returns {Function} desfaz (volta aos métodos do GNOME)
 */
export function softenBoxPointer(boxPointer) {
    const proto = Object.getPrototypeOf(boxPointer);

    boxPointer.open = function(animate, onComplete) {
        // Sem animação: o caminho do GNOME, intacto.
        proto.open.call(this, PopupAnimation.NONE, animate ? null : onComplete);
        // (com NONE o GNOME termina na hora: opacidade 255, entrada liberada)
        if (!animate)
            return;
        this.opacity = 0;
        fadeIn(this, onComplete);
    };

    boxPointer.close = function(animate, onComplete) {
        if (!animate || !this.visible) {
            proto.close.call(this, PopupAnimation.NONE, onComplete);
            return;
        }
        // Como o GNOME: durante o fechamento, nada de cliques nem teclas.
        if (this._muteInput)
            this._muteInput.enabled = true;
        if (this._muteKeys)
            this._muteKeys.enabled = true;
        fadeOut(this, () => proto.close.call(this, PopupAnimation.NONE, onComplete));
    };

    return () => {
        delete boxPointer.open;
        delete boxPointer.close;
    };
}
