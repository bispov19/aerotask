// SPDX-License-Identifier: LicenseRef-MIT-Attribution
// AeroTask
// Copyright (c) 2026 Vinícius de Souza Bispo
// Licensed under the MIT License with Attribution Requirement - see LICENSE file
// Página Lembretes do pop-up do relógio.
//
//   [ Novo lembrete…                                           ]
//   ○  Comprar café
//   ○  Ligar para o dentista          ← clicar no texto: renomear
//   ✓  ~~Enviar relatório~~           ← marcado: riscado e some
//
// Enter adiciona/confirma, Esc cancela a edição. Renomear para vazio apaga.
// A lista é salva em ~/.local/share/aerotask/reminders.json (ReminderStore).

import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {setPseudoClass, showListOr} from '../pageUtils.js';
import {T} from '../strings.js';

export class RemindersPage {
    /**
     * @param {Gio.Settings} settings
     * @param {ReminderStore} store
     */
    constructor(settings, store) {
        this.id = 'reminders';
        this._store = store;
        this._editing = null; // id do lembrete sendo renomeado
        this._visible = false;

        this.actor = new St.BoxLayout({
            style_class: 'aerotask-reminders',
            orientation: Clutter.Orientation.VERTICAL,
        });

        this._entry = new St.Entry({
            style_class: 'aerotask-reminders-entry',
            hint_text: T.newReminder,
            can_focus: true,
            x_expand: true,
        });
        this._entry.clutter_text.connect('activate', () => {
            store.add(this._entry.text);
            this._entry.text = '';
        });
        this.actor.add_child(this._entry);

        this._list = new St.BoxLayout({
            style_class: 'aerotask-reminders-list',
            orientation: Clutter.Orientation.VERTICAL,
        });
        this._scroll = new St.ScrollView({
            style_class: 'aerotask-reminders-scroll',
            child: this._list,
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
            overlay_scrollbars: true,
            y_expand: true,
        });
        this.actor.add_child(this._scroll);

        this._empty = new St.Label({
            style_class: 'aerotask-farol-placeholder',
            text: T.noReminders,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
            y_expand: true,
        });
        this.actor.add_child(this._empty);

        store.connectObject('changed', () => this._sync(), this);
        this.actor.connect('destroy', () => this._store.disconnectObject(this));
        this._sync();
    }

    get title() {
        return T.reminders;
    }

    get isLive() {
        return false;
    }

    show() {
        this._visible = true;
        this._sync();
    }

    hide() {
        this._visible = false;
        this._editing = null;
        this._entry.text = '';
    }

    _sync() {
        const items = this._store.items;
        showListOr(this._scroll, this._empty, items.length > 0);
        if (!this._visible)
            return;
        this._list.destroy_all_children();
        for (const item of items)
            this._list.add_child(this._buildRow(item));
    }

    /** Campo no lugar do texto, para renomear o lembrete. */
    _buildRenameEntry(item) {
        const entry = new St.Entry({
            style_class: 'aerotask-reminders-entry',
            text: item.text,
            x_expand: true,
            can_focus: true,
        });
        const field = entry.clutter_text;
        // Enter ou clicar fora guardam.
        for (const signal of ['activate', 'key-focus-out'])
            field.connect(signal, () => this._stopRenaming(item, entry.text));
        // Esc cancela (KeyController: o jeito atual do Clutter de ouvir
        // teclas, o mesmo que o Shell 51 usa).
        const keys = new Clutter.KeyController();
        keys.connect('key-press', () => {
            if (keys.get_key()[1] !== Clutter.KEY_Escape)
                return Clutter.EVENT_PROPAGATE;
            this._stopRenaming(item, null);
            return Clutter.EVENT_STOP;
        });
        field.add_action(keys);
        // O foco vai para o campo depois que ele entra no palco.
        entry.connect('notify::mapped', () => {
            if (!entry.mapped)
                return;
            entry.grab_key_focus();
            field.set_selection(0, -1);
        });
        return entry;
    }

    /**
     * Guardar redesenha a lista, e o campo, ao sumir, perde o foco e chama
     * isto de novo: por isso a primeira chamada já marca "não estou renomeando".
     *
     * @param {object} item
     * @param {string|null} text - novo texto; null = desistiu
     */
    _stopRenaming(item, text) {
        if (this._editing !== item.id)
            return;
        this._editing = null;
        if (text === null)
            this._sync();
        else
            this._store.rename(item.id, text);
    }

    _buildRow(item) {
        const row = new St.BoxLayout({style_class: 'aerotask-reminder'});
        if (item.done)
            row.add_style_class_name('aerotask-reminder-done');

        // Círculo: clique marca como feito.
        const check = new St.Button({
            style_class: 'aerotask-reminder-check',
            child: new St.Icon({icon_name: item.done ? 'object-select-symbolic' : ''}),
            accessible_name: T.done,
            can_focus: true,
            y_align: Clutter.ActorAlign.CENTER,
        });
        setPseudoClass(check, 'checked', item.done);
        check.connect('clicked', () => this._store.complete(item.id));
        row.add_child(check);

        if (this._editing === item.id) {
            row.add_child(this._buildRenameEntry(item));
            return row;
        }

        const text = new St.Button({
            style_class: 'aerotask-reminder-text',
            x_expand: true,
            can_focus: true,
        });
        const label = new St.Label({text: item.text, x_expand: true});
        // Texto longo quebra em linhas (o pop-up não alarga).
        label.clutter_text.line_wrap = true;
        label.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
        text.set_child(label);
        text.connect('clicked', () => {
            if (item.done)
                return;
            this._editing = item.id;
            this._sync();
        });
        row.add_child(text);
        return row;
    }

    destroy() {
        this.actor.destroy();
    }
}
