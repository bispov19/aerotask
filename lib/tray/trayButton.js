// SPDX-License-Identifier: LicenseRef-MIT-Attribution
// AeroTask
// Copyright (c) 2026 Vinícius de Souza Bispo
// Licensed under the MIT License with Attribution Requirement - see LICENSE file
// Um programa de bandeja com botão PRÓPRIO na barra (opção "Agrupar os ícones"
// desligada). O menu abre no AeroTaskMenu, o mesmo pop-up dos outros menus.
//
// Clique (como no macOS): esquerdo ou direito abre o menu; sem menu, o
// esquerdo "ativa" o programa (ex.: mostra a janela). Botão do meio: ação
// secundária. Rolar o mouse: repassado ao programa.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';

import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';

import {AeroTaskMenu, fillMenu} from '../popup.js';
import {STATUS_BUTTON_CLASS} from '../statusBar/common.js';
import {TrayItem} from './trayItem.js';

export const TrayButton = GObject.registerClass(
class AeroTaskTrayButton extends PanelMenu.Button {
    /**
     * @param {object} item - {id, bus, path}
     * @param {Gio.Settings} settings
     * @param {object} host - {getAppearance(), getMenuOptions(), remember(key, title)}
     */
    _init(item, settings, host) {
        // true = sem o menu padrão do GNOME: usamos o AeroTaskMenu.
        super._init(0.5, '', true);
        this.add_style_class_name('aerotask-tray-button');
        // Mesmo espaço entre ícones que o resto da barra (stylesheet.css).
        this.add_style_class_name(STATUS_BUTTON_CLASS);
        this._host = host;
        this.visible = false;

        this._item = new TrayItem(item, settings, host, 'system-status-icon aerotask-tray-icon');
        this.add_child(this._item.icon);

        this.setMenu(new AeroTaskMenu(this, host.getAppearance(), 0.5));
        this.menu.beforeOpen = () => {
            this._item.aboutToShowMenu();
            this._rebuildMenu();
        };
        // O PanelMenu.Button abre o menu com QUALQUER botão; trocamos pelo
        // nosso gesto, que diferencia os botões do mouse.
        this._clickGesture.set_enabled(false);
        const click = new Clutter.ClickGesture();
        click.set_recognize_on_press(true);
        click.connect('recognize', gesture => this._onClick(gesture.get_button()));
        this.add_action(click);
        this.add_action(this._item.createScrollAction());

        this._item.connectObject(
            'changed', () => this._sync(),
            'menu-changed', () => {
                if (this.menu.isOpen)
                    this._rebuildMenu();
            }, this);
        this.connect('destroy', () => {
            this._item.disconnectObject(this);
            this._item.destroy();
        });
    }

    _sync() {
        this.accessible_name = this._item.title;
        this.visible = this._item.shown;
        if (!this.visible)
            this.menu.close();
    }

    _rebuildMenu() {
        this.menu.removeAll();
        fillMenu(this.menu, this._item.getMenuNodes(), this._host.getMenuOptions());
    }

    _onClick(button) {
        if (button !== Clutter.BUTTON_MIDDLE && this._item.hasMenu)
            this.menu.toggle();
        else
            this._item.click(button);
    }

    setAppearance(appearance) {
        this.menu.setAppearance(appearance);
    }
});
