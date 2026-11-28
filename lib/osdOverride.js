// SPDX-License-Identifier: LicenseRef-MIT-Attribution
// AeroTask
// Copyright (c) 2026 Vinícius de Souza Bispo
// Licensed under the MIT License with Attribution Requirement - see LICENSE file
// O ÚNICO ponto que intercepta o "OSD" do GNOME (a caixinha de volume/brilho).
//
// Quem mostra o OSD:
//   - teclas de volume/brilho/brilho do teclado: o gsd-media-keys chama
//     org.gnome.Shell.ShowOSD → Main.osdWindowManager.showOne(...);
//   - rolar o mouse no ícone de volume: volume.js → showAll(...);
//   - teclas de brilho da tela: brightnessManager.js → show(...).
//
// Interceptamos os três métodos com o InjectionManager do GNOME (a forma
// oficial de "remendar" o Shell; clear() devolve os originais) e repassamos
// cada tipo para quem se registrou — hoje, todos para o HUD do centro da
// tela (lib/osdHud.js):
//   - 'volume', 'brightness' (tela), 'keyboard' (luz do teclado);
//   - 'other': qualquer outro aviso (microfone, touchpad…), com ou sem nível.
// Sem ninguém registrado (ou se ele recusar), segue o OSD original — nunca
// aparecem dois indicadores.
//
// Por que um ponto só? Duas extensões (ou duas partes da mesma) remendando o
// mesmo método e desfazendo em ordem diferente deixariam um remendo "órfão".

import Gio from 'gi://Gio';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {InjectionManager} from 'resource:///org/gnome/shell/extensions/extension.js';

/**
 * O brilho vem por monitor: vale o do principal; sem ele, o primeiro da lista.
 *
 * @param {object|null} levels - número do monitor → {level, maxLevel}
 * @returns {object|undefined}
 */
function mainLevel(levels) {
    const list = Object.entries(levels ?? {});
    const primary = list.find(([monitor]) => Number(monitor) === Main.layoutManager.primaryIndex);
    return (primary ?? list[0])?.[1];
}

export class OsdOverride {
    constructor() {
        this._handlers = new Map(); // tipo → (osd) => boolean
        this._injections = new InjectionManager();

        const self = this;
        const osd = Main.osdWindowManager;
        this._injections.overrideMethod(osd, 'showAll', original =>
            function(icon, label, level, maxLevel) {
                if (!self._dispatch(icon, label, level, maxLevel))
                    original.call(this, icon, label, level, maxLevel);
            });
        this._injections.overrideMethod(osd, 'showOne', original =>
            function(monitorIndex, icon, label, level, maxLevel) {
                if (!self._dispatch(icon, label, level, maxLevel))
                    original.call(this, monitorIndex, icon, label, level, maxLevel);
            });
        this._injections.overrideMethod(osd, 'show', original =>
            function(icon, label, levels) {
                const shown = mainLevel(levels);
                if (!shown || !self._dispatch(icon, label, shown.level, shown.maxLevel))
                    original.call(this, icon, label, levels);
            });
    }

    /**
     * @param {string} kind - 'volume', 'brightness', 'keyboard' ou 'other'
     * @param {Function|null} handler - (osd) => boolean; true = mostrou
     */
    setHandler(kind, handler) {
        if (handler)
            this._handlers.set(kind, handler);
        else
            this._handlers.delete(kind);
    }

    /** @returns {boolean} true = alguém mostrou (o OSD original não aparece) */
    _dispatch(icon, label, level, maxLevel) {
        if (!icon)
            return false;
        const name = iconName(icon);
        const kind = name.startsWith('audio-volume') ? 'volume'
            : name.startsWith('display-brightness') ? 'brightness'
                : name.startsWith('keyboard-brightness') ? 'keyboard'
                    : 'other';
        // Nível de volume/brilho sempre vem; sem ele, é um aviso "outro".
        if ((level === null || level === undefined) && kind !== 'other')
            return false;
        const handler = this._handlers.get(kind);
        if (!handler)
            return false;
        const shown = handler({
            kind,
            icon,
            name,
            label,
            level,
            maxLevel: maxLevel > 0 ? maxLevel : 1,
            muted: name.includes('muted'),
        });
        if (!shown)
            return false;
        // Se o OSD do GNOME estava na tela (de antes), some com ele.
        Main.osdWindowManager.hideAll();
        return true;
    }

    destroy() {
        this._handlers.clear();
        this._injections.clear();
    }
}

/**
 * Nome do ícone (ex.: "audio-volume-high-symbolic") de um Gio.Icon.
 *
 * @param {Gio.Icon} icon
 * @returns {string}
 */
export function iconName(icon) {
    if (icon instanceof Gio.ThemedIcon)
        return icon.get_names()[0] ?? '';
    return icon?.to_string?.() ?? '';
}
