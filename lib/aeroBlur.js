// SPDX-License-Identifier: LicenseRef-MIT-Attribution
// AeroTask
// Copyright (c) 2026 Vinícius de Souza Bispo
// Licensed under the MIT License with Attribution Requirement - see LICENSE file
// Ligação com o Aero Blur (aero-blur@bispov19, outra extensão do mesmo autor).
//
// O Aero Blur é a ÚNICA fonte do material de vidro quando está ativo
// (contrato versão 2: INTEGRATION.md no repositório dele; o nosso lado está em
// docs/COEXISTENCIA-AERO-BLUR.md). O AeroTask não desenha vidro por cima do
// dele: só marca os widgets com classes, e o Aero Blur põe o vidro, com as
// configurações que você escolheu nele.
//
// Este arquivo é o ponto único:
//   - `surfaceClasses(kind)`: as classes que um pop-up NOVO do AeroTask deve
//     ter (um PopupMenu ou ModalDialog do GNOME não precisa de nada: o Aero
//     Blur os encontra sozinho);
//   - `AeroBlurLink`: diz, em tempo real, se o Aero Blur está ativo. Liga e
//     desliga em qualquer ordem, sem reiniciar a sessão (sinal "changed").
//
// Sem o Aero Blur, as classes não fazem nada e o AeroTask usa o próprio CSS.

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as Signals from 'resource:///org/gnome/shell/misc/signals.js';

const UUID = 'aero-blur@bispov19';
/** ExtensionState.ACTIVE (misc/extensionUtils.js do GNOME 51). */
const ACTIVE = 1;

/** "Este widget é um pop-up: ponha o vidro." */
export const SURFACE_CLASS = 'aero-blur-surface';
/** "Aqui o vidro é do AeroTask: não ponha o seu." */
export const SKIP_CLASS = 'aero-blur-skip';
/** Posta pelo Aero Blur no widget que está com o vidro dele agora. */
export const GLASS_CLASS = 'aero-blur-glass';

/**
 * Classes de um pop-up próprio do AeroTask (que não é PopupMenu).
 *
 * @param {string} kind - de qual elemento do Aero Blur ele herda o visual:
 *   'osd', 'panel-menus', 'menus', 'notifications', 'dialogs'…
 * @returns {string}
 */
export function surfaceClasses(kind) {
    return `${SURFACE_CLASS} aero-blur-kind-${kind}`;
}

export class AeroBlurLink extends Signals.EventEmitter {
    constructor() {
        super();
        this._active = this._read();
        // Ligar, desligar, atualizar ou dar erro: tudo passa por aqui.
        Main.extensionManager.connectObject('extension-state-changed', (_m, extension) => {
            if (extension.uuid === UUID)
                this._sync();
        }, this);
    }

    /** O Aero Blur está ativo e cumpre o contrato (versão 2 ou mais)? */
    get active() {
        return this._active;
    }

    _read() {
        const extension = Main.extensionManager.lookup(UUID);
        // `coexist` só existe entre o enable() e o disable() dele.
        return extension?.state === ACTIVE && (extension.stateObj?.coexist?.version ?? 0) >= 2;
    }

    _sync() {
        const active = this._read();
        if (active === this._active)
            return;
        this._active = active;
        this.emit('changed');
    }

    destroy() {
        Main.extensionManager.disconnectObject(this);
    }
}
