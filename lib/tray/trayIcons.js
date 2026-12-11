// SPDX-License-Identifier: LicenseRef-MIT-Attribution
// AeroTask
// Copyright (c) 2026 Vinícius de Souza Bispo
// Licensed under the MIT License with Attribution Requirement - see LICENSE file
// Os ícones de bandeja: os programas registrados no StatusNotifierWatcher.
// Por padrão todos ficam dentro de UM botão da barra (TrayOverflowButton);
// com "tray-group-icons" desligada, cada um tem o seu (TrayButton). Os dois
// ficam à esquerda do menu de status do GNOME.
//
// O watcher (o serviço D-Bus) vive na EXTENSÃO — continua com a tela
// bloqueada, para os programas não perderem o registro. Esta parte (os
// botões) é da interface: some ao bloquear e volta ao desbloquear, lendo os
// ícones que o watcher já conhece.

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {TrayButton} from './trayButton.js';
import {TrayOverflowButton, TrayRow} from './trayOverflow.js';
import {logError} from '../util.js';

/** Programas vistos, para a lista das preferências ("id<TAB>título"). */
const KNOWN_KEY = 'tray-known-items';
const MAX_KNOWN = 40;
const GROUP_KEY = 'tray-group-icons';

export class TrayIcons {
    /**
     * @param {Gio.Settings} settings
     * @param {object} host - {getAppearance(), getMenuOptions(), iconsDir}
     */
    constructor(settings, host) {
        this._settings = settings;
        this._host = {
            ...host,
            remember: (key, title) => this._remember(key, title),
        };
        this._views = new Map(); // id → TrayRow ou TrayButton
        this._overflow = null; // TrayOverflowButton
        this._watcher = null;
        // Agrupar/separar ao vivo: os mesmos programas, mostrados de novo.
        settings.connectObject(`changed::${GROUP_KEY}`, () => {
            this._clear();
            this._addAll();
        }, this);
    }

    /** O watcher mudou (ligado/desligado nas preferências, conflito…). */
    setWatcher(watcher) {
        if (watcher === this._watcher)
            return;
        this._watcher?.disconnectObject(this);
        this._clear();
        this._watcher = watcher;
        if (!watcher)
            return;
        watcher.connectObject(
            'item-added', (_w, id, bus, path) => this._add(id, bus, path),
            'item-removed', (_w, id) => this._remove(id),
            this);
        this._addAll();
    }

    _addAll() {
        for (const [id, {bus, path}] of this._watcher?.items ?? [])
            this._add(id, bus, path);
    }

    _add(id, bus, path) {
        if (this._views.has(id))
            return;
        try {
            const item = {id, bus, path};
            const grouped = this._settings.get_boolean(GROUP_KEY);
            const view = grouped
                ? new TrayRow(item, this._settings, this._host)
                : new TrayButton(item, this._settings, this._host);
            this._views.set(id, view);
            // Ao encerrar a sessão o GNOME destrói a barra antes de o programa
            // sair do barramento: esquecemos o que já foi destruído.
            view.connect('destroy', () => {
                if (this._views.get(id) === view)
                    this._views.delete(id);
            });
            if (grouped)
                this._ensureOverflow().addRow(view);
            else
                this._addToPanel(`aerotask-tray:${id}`, view);
        } catch (e) {
            logError(e, `bandeja: criando o ícone ${id}`);
        }
    }

    _ensureOverflow() {
        if (!this._overflow) {
            const button = new TrayOverflowButton(this._host);
            this._overflow = button;
            button.connect('destroy', () => {
                if (this._overflow === button)
                    this._overflow = null;
            });
            this._addToPanel('aerotask-tray-programs', button);
        }
        return this._overflow;
    }

    /** À esquerda do menu de status do GNOME (Wi-Fi, som, bateria…). */
    _addToPanel(role, button) {
        const box = Main.panel._rightBox;
        const quick = Main.panel.statusArea.quickSettings?.container;
        const index = quick ? Math.max(0, box.get_children().indexOf(quick)) : 0;
        Main.panel.addToStatusArea(role, button, index, 'right');
    }

    _remove(id) {
        const view = this._views.get(id);
        this._views.delete(id);
        // destroy() tira a linha do pop-up, ou o botão da barra e o menu dele
        // do gerenciador de menus.
        view?.destroy();
    }

    _clear() {
        for (const id of [...this._views.keys()])
            this._remove(id);
        this._overflow?.destroy();
        this._overflow = null;
    }

    /** Guarda o programa na lista das preferências (só quando é novo). */
    _remember(key, title) {
        const known = this._settings.get_strv(KNOWN_KEY);
        const entry = `${key}\t${title}`;
        if (known.includes(entry))
            return;
        const others = known.filter(k => k.split('\t')[0] !== key);
        this._settings.set_strv(KNOWN_KEY, [entry, ...others].slice(0, MAX_KNOWN));
    }

    setAppearance(appearance) {
        this._overflow?.setAppearance(appearance);
        for (const view of this._views.values())
            view.setAppearance?.(appearance);
    }

    destroy() {
        this._settings.disconnectObject(this);
        this._watcher?.disconnectObject(this);
        this._watcher = null;
        this._clear();
    }
}
