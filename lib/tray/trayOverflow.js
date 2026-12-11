// SPDX-License-Identifier: LicenseRef-MIT-Attribution
// AeroTask
// Copyright (c) 2026 Vinícius de Souza Bispo
// Licensed under the MIT License with Attribution Requirement - see LICENSE file
// O botão "Programas": UM ícone na barra que guarda os ícones de bandeja de
// todos os programas abertos, para a barra ficar só com os ícones dela (o
// padrão). Clicar abre um pop-up com uma linha por programa: ícone e nome.
//
//   - programa com menu: a linha abre o menu dele ao lado (a mesma cascata
//     dos submenus da barra), no clique ou parando o mouse;
//   - sem menu: o clique "ativa" o programa (ex.: mostra a janela);
//   - botão do meio e rolagem: repassados ao programa, como na barra.
//
// As linhas são criadas uma vez, quando o programa aparece, e não a cada
// abertura: o clique no botão não constrói nada. Sem nenhum programa, o
// botão some. Se um programa escondido aqui pede atenção, o ícone do botão
// ganha um ponto — senão o aviso passaria despercebido.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';

import {SubmenuItem, fillMenu} from '../popup.js';
import {StatusMenuButton} from '../statusBar/common.js';
import {TrayItem} from './trayItem.js';

/** Uma linha do pop-up: um programa. */
export const TrayRow = GObject.registerClass(
class AeroTaskTrayRow extends SubmenuItem {
    /**
     * @param {object} item - {id, bus, path}
     * @param {Gio.Settings} settings
     * @param {object} host - {getMenuOptions(), remember(key, title)}
     */
    _init(item, settings, host) {
        super._init({label: ''}, cascade => {
            this._item.aboutToShowMenu();
            fillMenu(cascade, this._item.getMenuNodes(), host.getMenuOptions());
        });
        this._host = host;
        this._check.visible = false; // nada aqui é marcável
        this.visible = false;

        this._item = new TrayItem(item, settings, host, 'aerotask-menu-item-icon');
        this.insert_child_below(this._item.icon, this.label);
        this.add_action(this._item.createScrollAction());

        this._item.connectObject(
            'changed', () => this._sync(),
            'menu-changed', () => this._refreshCascade(),
            this);
        this.connect('destroy', () => {
            this._item.disconnectObject(this);
            this._item.destroy();
        });
    }

    get needsAttention() {
        return this._item.needsAttention;
    }

    _sync() {
        this.label.text = this._item.title;
        this._side.visible = this._item.hasMenu;
        this.visible = this._item.shown;
        this.onChanged?.();
        if (!this.visible)
            this._cascade?.close({animate: false});
    }

    /** O programa mudou o menu com ele aberto: mostra o novo. */
    _refreshCascade() {
        if (!this._cascade?.isOpen)
            return;
        if (!this._item.hasMenu) {
            this._cascade.close({animate: false});
            return;
        }
        this._cascade.removeAll();
        fillMenu(this._cascade, this._item.getMenuNodes(), this._host.getMenuOptions());
    }

    openCascade(focusFirst) {
        if (this._item.hasMenu)
            super.openCascade(focusFirst);
    }

    activate(event) {
        const type = event?.type();
        const button = type === Clutter.EventType.BUTTON_PRESS ||
            type === Clutter.EventType.BUTTON_RELEASE
            ? event.get_button() : Clutter.BUTTON_PRIMARY;
        if (button !== Clutter.BUTTON_MIDDLE && this._item.hasMenu) {
            super.activate(event);
            return;
        }
        // "activate" fecha o pop-up e solta o teclado ANTES de o programa agir
        // (a janela que ele abrir já recebe o foco).
        this.emit('activate', event);
        this._item.click(button);
    }
});

export const TrayOverflowButton = GObject.registerClass(
class AeroTaskTrayOverflowButton extends StatusMenuButton {
    /**
     * @param {object} host - {getAppearance(), iconsDir}
     */
    _init(host) {
        super._init(_('Open Programs'), host.getAppearance);
        this.menu.box.add_style_class_name('aerotask-tray-menu');
        const icon = name => new Gio.FileIcon({file: host.iconsDir.get_child(name)});
        this._normalIcon = icon('tray-symbolic.svg');
        this._attentionIcon = icon('tray-attention-symbolic.svg');
        this._icon = new St.Icon({
            style_class: 'system-status-icon',
            gicon: this._normalIcon,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this.add_child(this._icon);
        this._rows = new Set();
        this.visible = false;
        // Destruir o botão destrói o menu e as linhas: nada a atualizar aí.
        this.connect('destroy', () => {
            this._destroyed = true;
        });
    }

    /** @param {TrayRow} row */
    addRow(row) {
        this._rows.add(row);
        this.menu.addMenuItem(row);
        // Apareceu, sumiu ou pede atenção.
        row.onChanged = () => this._sync();
        row.connectObject('destroy', () => {
            this._rows.delete(row);
            if (!this._destroyed)
                this._sync();
        }, this);
        this._sync();
    }

    _sync() {
        const rows = [...this._rows].filter(row => row.visible);
        this._icon.gicon = rows.some(row => row.needsAttention)
            ? this._attentionIcon : this._normalIcon;
        this.visible = rows.length > 0;
        if (!this.visible)
            this.menu.close();
    }

    setAppearance(appearance) {
        this.menu.setAppearance(appearance);
    }
});
