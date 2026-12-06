// SPDX-License-Identifier: LicenseRef-MIT-Attribution
// AeroTask
// Copyright (c) 2026 Vinícius de Souza Bispo
// Licensed under the MIT License with Attribution Requirement - see LICENSE file
// Tamanho do pop-up do relógio: UM só para todas as abas.
//
// Para ajustar, mude só POPUP_WIDTH e POPUP_HEIGHT. São as medidas da caixa
// que você vê (com borda e margem interna), em px lógicos, com a fonte na
// escala normal. De onde vieram (medido no GNOME 51, fonte padrão, pt-BR):
//   largura: 6 abas (501) + espaço (8) + resumo do tempo mais longo (208)
//            + margem interna de 16 de cada lado;
//   altura:  aba Clima com a previsão de 8 dias (382), a mais alta
//            + abas (25) + espaço (12) + margem interna de 16 em cima e embaixo.
// O que passar disso (listas longas) rola DENTRO da aba. As margens internas
// ficam no stylesheet.css (.aerotask-farol-content).

import Gio from 'gi://Gio';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export const POPUP_WIDTH = 752;
export const POPUP_HEIGHT = 456;
/** Distância mínima até as bordas da tela quando ela é pequena. */
const SCREEN_MARGIN = 12;

/**
 * Mantém o conteúdo do pop-up no tamanho único.
 */
export class PopupSize {
    /**
     * @param {St.Widget} content - o que está dentro da caixa do menu
     * @param {PopupMenu} menu
     * @param {Clutter.Actor} button - o relógio (diz em qual monitor estamos)
     */
    constructor(content, menu, button) {
        this._content = content;
        this._menu = menu;
        this._button = button;
        this._interface = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
        // Só muda junto com a tela ou a fonte, nunca com o conteúdo.
        global.display.connectObject('workareas-changed', () => this.apply(), this);
        this._interface.connectObject('changed::text-scaling-factor', () => this.apply(), this);
        St.ThemeContext.get_for_stage(global.stage)
            .connectObject('notify::scale-factor', () => this.apply(), this);
        // Ao sair da sessão o GNOME destrói a barra (e o relógio) ANTES de
        // desativar a extensão; uma mudança de tela nesse meio tempo não pode
        // mexer no menu já destruído.
        button.connectObject('destroy', () => this.destroy(), this);
    }

    apply() {
        if (this._destroyed)
            return;
        const box = this._menu.box;
        const monitor = Main.layoutManager.findIndexForActor(this._button);
        if (!box.get_stage() || monitor < 0)
            return;

        // O que a caixa do menu acrescenta em volta (borda e padding) e a
        // distância dela até a barra (margem de cima). Tudo aqui já vem
        // multiplicado pela escala da tela.
        const node = box.get_theme_node();
        const frameX = node.get_horizontal_padding() +
            node.get_border_width(St.Side.LEFT) + node.get_border_width(St.Side.RIGHT);
        const frameY = node.get_vertical_padding() +
            node.get_border_width(St.Side.TOP) + node.get_border_width(St.Side.BOTTOM);

        const {scaleFactor} = St.ThemeContext.get_for_stage(global.stage);
        // Letras maiores (Acessibilidade) pedem um pop-up maior na mesma medida.
        const zoom = scaleFactor * Math.max(1, this._interface.get_double('text-scaling-factor'));
        const area = Main.layoutManager.getWorkAreaForMonitor(monitor);
        const margin = SCREEN_MARGIN * scaleFactor;
        const width = Math.min(Math.round(POPUP_WIDTH * zoom), area.width - 2 * margin);
        const height = Math.min(Math.round(POPUP_HEIGHT * zoom),
            area.height - node.get_margin(St.Side.TOP) - margin);

        this._content.set_size(width - frameX, height - frameY);
    }

    destroy() {
        if (this._destroyed)
            return;
        this._destroyed = true;
        this._button.disconnectObject(this);
        global.display.disconnectObject(this);
        this._interface.disconnectObject(this);
        St.ThemeContext.get_for_stage(global.stage).disconnectObject(this);
    }
}
