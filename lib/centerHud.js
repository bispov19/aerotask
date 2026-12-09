// SPDX-License-Identifier: LicenseRef-MIT-Attribution
// AeroTask
// Copyright (c) 2026 Vinícius de Souza Bispo
// Licensed under the MIT License with Attribution Requirement - see LICENSE file
// O "esqueleto" dos HUDs no centro da tela, como os do macOS: uma caixa
// escura e arredondada que aparece no meio do monitor principal e some
// sozinha pouco depois. Quem usa (o HUD de volume, o de "tela sempre
// ligada") só põe o conteúdo dentro de `actor` e chama flash().
//
// Animação: só fade, com as durações e curvas de lib/popupMotion.js. Antes
// ele crescia de 96% para 100%: com o vidro do Aero Blur, cada quadro mudava
// o tamanho e o desfoque era refeito inteiro. "Reduzir animação" zera tudo
// (o ease() do Shell já ajusta as durações).

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {surfaceClasses} from './aeroBlur.js';
import {fadeIn, fadeOut} from './popupMotion.js';
import {TimeoutRegistry} from './util.js';

/** Some 1,5 s depois do último aviso — o mesmo tempo do OSD do GNOME. */
const HIDE_TIMEOUT = 1500;

export class CenterHud {
    /** @param {string} styleClass - classe extra (a base é "aerotask-hud") */
    constructor(styleClass) {
        this._timers = new TimeoutRegistry();
        this._hideTimer = 0;

        this.actor = new St.BoxLayout({
            // Com o Aero Blur ativo, a caixa ganha o vidro de OSD dele (e o
            // fundo, a borda e a sombra daqui somem); sem ele, vale o CSS.
            style_class: `aerotask-hud ${styleClass} ${surfaceClasses('osd')}`,
            orientation: Clutter.Orientation.VERTICAL,
            visible: false,
            opacity: 0,
            // Só mostra; nunca rouba cliques de quem está embaixo.
            reactive: false,
        });

        // Na camada de interface do Shell (acima das janelas, inclusive em
        // tela cheia), como o OSD do GNOME.
        Main.uiGroup.add_child(this.actor);
    }

    /** Mostra (ou mantém na tela) e reinicia a contagem para sumir. */
    flash() {
        this._appear();
        this._timers.remove(this._hideTimer);
        this._hideTimer = this._timers.add(HIDE_TIMEOUT, () => {
            this._hideTimer = 0;
            this._disappear();
        });
    }

    _appear() {
        const actor = this.actor;
        // No centro do monitor principal.
        const monitor = Main.layoutManager.primaryMonitor;
        if (monitor) {
            const [, width] = actor.get_preferred_width(-1);
            const [, height] = actor.get_preferred_height(width);
            actor.set_position(
                Math.round(monitor.x + (monitor.width - width) / 2),
                Math.round(monitor.y + (monitor.height - height) / 2));
        }
        Main.uiGroup.set_child_above_sibling(actor, null);
        if (actor.visible && actor.opacity === 255 && !actor.get_transition('opacity'))
            return; // já na tela: só o conteúdo mudou
        if (!actor.visible) {
            actor.opacity = 0;
            actor.show();
        }
        // Continua de onde estava (ex.: um aviso novo no meio do sumiço).
        fadeIn(actor);
    }

    _disappear() {
        fadeOut(this.actor, () => this.actor.hide());
    }

    destroy() {
        this._timers.clear();
        // Animação rodando em ator que sai do palco gera aviso: parar antes.
        this.actor.remove_all_transitions();
        this.actor.destroy();
    }
}
