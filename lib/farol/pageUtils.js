// SPDX-License-Identifier: LicenseRef-MIT-Attribution
// AeroTask
// Copyright (c) 2026 Vinícius de Souza Bispo
// Licensed under the MIT License with Attribution Requirement - see LICENSE file
// Pequenas ajudas para as páginas do Farol.

/**
 * Mostra a lista OU o aviso de "nada aqui", nunca os dois.
 *
 * @param {Clutter.Actor} list
 * @param {Clutter.Actor} placeholder
 * @param {boolean} hasContent
 */
export function showListOr(list, placeholder, hasContent) {
    list.visible = hasContent;
    placeholder.visible = !hasContent;
}

/**
 * Liga/desliga uma pseudo-classe do CSS (ex.: :checked) conforme a condição.
 *
 * @param {St.Widget} widget
 * @param {string} name
 * @param {boolean} on
 */
export function setPseudoClass(widget, name, on) {
    const change = on ? widget.add_style_pseudo_class : widget.remove_style_pseudo_class;
    change.call(widget, name);
}
