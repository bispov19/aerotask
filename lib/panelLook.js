// SPDX-License-Identifier: LicenseRef-MIT-Attribution
// AeroTask
// Copyright (c) 2026 Vinícius de Souza Bispo
// Licensed under the MIT License with Attribution Requirement - see LICENSE file
// "Estilo da barra" (chave panel-style), com cinco opções:
//
//   transparent  Transparente (padrão): sem fundo nenhum, como a barra de
//          menus do macOS; o papel de parede aparece inteiro atrás do texto.
//   gnome  Padrão GNOME: o AeroTask não pinta nada. O tema e o Blur my Shell
//          (se estiver ligado) desenham a barra como sempre.
//   glass  Vidro: papel de parede desfocado pelo PRÓPRIO AeroTask, com o
//          mesmo material de vidro da Orla Dock (lib/glass.js): sem camada
//          escura, cores vivas, reflexo e uma linha clara embaixo.
//   liquid Liquid Glass: a mesma receita do Vidro com outros valores
//          (LIQUID_MATERIAL): desfoque forte, cores bem vivas, reflexo forte
//          de cima, refração na borda e um brilho fino no topo.
//   blur   Blur padrão: só o desfoque, com um fundo neutro translúcido por
//          cima (sem shader extra: o mais leve).
// ("Preto absoluto" saiu em 2026-12-07; quem o tinha salvo volta para o
// Transparente — migratePanelStyle, chamada pelo extension.js.)
//
// Aero Blur (outra extensão do autor): em TODOS os estilos a barra é do
// AeroTask — a classe "aero-blur-skip" fica na barra, e o Aero Blur nunca
// põe o vidro dele nela. O resto do Shell (menus, dock, centro de controle,
// notificações, Visão Geral) continua com ele. Veja docs/COEXISTENCIA-AERO-BLUR.md.
//
// Nos modos transparent, glass, liquid e blur o visual é "absoluto": o Blur my Shell não pode
// somar o desfoque dele nem trocar o fundo. Sem mexer nas configurações
// dele (as chaves do schema dele ficam intactas), o BmsGuard abaixo
// neutraliza o que ele põe na barra e desfaz de novo se ele reaplicar:
//
//   1. o desfoque dele é um ator "bms-panel-backgroundgroup" dentro do
//      panelBox: escondemos o GRUPO (ele só mostra/esconde o filho de dentro,
//      então não há "briga" de visibilidade);
//   2. o fundo dele vem de classes CSS na barra (transparent-panel,
//      dark-panel…) e a cor do texto de classes no panelBox
//      (panel-light-text): tiramos as classes e, se ele as puser de novo,
//      tiramos outra vez (notify::style-class);
//   3. o nosso fundo é estilo EM LINHA (Main.panel.style): em linha vence
//      qualquer classe do tema ou do Blur my Shell.
//
// Ao voltar para "gnome" (ou desligar a extensão), tudo é devolvido: o grupo
// do Blur my Shell aparece de novo e as classes dele voltam.

import Clutter from 'gi://Clutter';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Background from 'resource:///org/gnome/shell/ui/background.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {
    addPanelDeclaration, hasPanelDeclaration, removePanelDeclaration,
    unwatchPanelStyle, watchPanelStyle,
} from './panelStyle.js';
// Os valores do vidro (raio, brilho, saturação, cor, borda…) ficam todos no
// topo de lib/glass.js.
import {
    GLASS_BORDER, GLASS_MATERIAL, GLASS_TINT, GlassEffect, LIQUID_BORDER, LIQUID_MATERIAL,
} from './glass.js';
import {SKIP_CLASS as AERO_BLUR_SKIP} from './aeroBlur.js';

/** Os estilos que existem (a ordem das preferências). */
export const PANEL_STYLES = ['transparent', 'gnome', 'glass', 'liquid', 'blur'];
/** Os que pintam a barra ("absolutos": o Blur my Shell não age neles). */
const ABSOLUTE_STYLES = ['transparent', 'glass', 'liquid', 'blur'];
/** Fundo neutro do Blur padrão (r, g, b); a opacidade vem de blur-opacity. */
const BLUR_TINT = [28, 28, 30];

/**
 * Os três fundos desfocados: qual chave dá o raio, qual dá a cor e qual
 * efeito usar. Vidro e Liquid Glass: o material do lib/glass.js; Blur
 * padrão: só o Shell.BlurEffect do GNOME.
 */
const BACKDROPS = {
    glass: {
        radiusKey: 'glass-blur-radius',
        tintKey: 'glass-opacity',
        effect: radius => new GlassEffect(radius, GLASS_MATERIAL),
    },
    liquid: {
        radiusKey: 'liquid-blur-radius',
        tintKey: 'liquid-tint',
        effect: radius => new GlassEffect(radius, LIQUID_MATERIAL),
    },
    blur: {
        radiusKey: 'blur-radius',
        tintKey: null,
        effect: radius => new Shell.BlurEffect({mode: Shell.BlurMode.ACTOR, brightness: 1, radius}),
    },
};

/**
 * "Preto absoluto" saiu: quem o tinha salvo volta para o padrão
 * (Transparente). O GSettings já descarta um valor fora da lista ao ler (o
 * get_string devolve o padrão e o get_user_value devolve null, testado), mas
 * o "black" velho ficaria gravado no dconf. Sem escolha válida guardada,
 * reset() apaga a chave; uma escolha válida nunca é tocada.
 *
 * @param {Gio.Settings} settings
 */
export function migratePanelStyle(settings) {
    try {
        const stored = settings.get_user_value('panel-style')?.unpack();
        if (!PANEL_STYLES.includes(stored))
            settings.reset('panel-style');
    } catch (e) {
        console.error(`AeroTask: migrando o estilo da barra: ${e}`);
    }
}

/**
 * Cor de TODOS os textos e ícones da barra (relógio, data, menus, ícones de
 * status e do sistema), em qualquer estilo — UM lugar só (pedido do usuário,
 * 2026-12-06: branco fixo, nada de cor automática).
 *
 * Como chega a todos: ela vai EM LINHA na própria barra (estilo em linha
 * vence qualquer regra de tema ou de outra extensão), e a regra da classe
 * FOREGROUND_CLASS no stylesheet.css faz cada botão da barra HERDAR essa cor
 * (os rótulos e os ícones simbólicos seguem o botão).
 */
export const PANEL_FOREGROUND = '#ffffff';
export const FOREGROUND_CLASS = 'aerotask-panel-fg';
/** Acha só a NOSSA "color:" (não o "background-color:"). */
const FOREGROUND_PATTERN = /(?<![-\w])color:\s*[^;]*;?/g;
const FOREGROUND_DECLARATION = [FOREGROUND_PATTERN, `color: ${PANEL_FOREGROUND};`];

// ----- Blur my Shell -------------------------------------------------------------

const BMS_GROUP_NAME = 'bms-panel-backgroundgroup';
/** Pede ao Aero Blur que não ponha vidro na barra (docs/COEXISTENCIA-AERO-BLUR.md). */
/** Classes de fundo que o Blur my Shell põe na barra (components/panel/panel_style.js). */
const BMS_PANEL_CLASSES = [
    'transparent-panel', 'light-panel', 'dark-panel', 'contrasted-panel',
    'gradient-panel', 'gradient-panel-reverse',
];
/** Classes de cor do texto que ele põe no panelBox. */
const BMS_BOX_CLASSES = ['panel-light-text', 'bms-panel-overview-light-theme'];

// Acham as nossas declarações (com ou sem ";": o Blur my Shell tira o ";"
// final do que não é dele ao reescrever o estilo).
const BACKGROUND_PATTERN = /background-color:\s*rgba\([^)]*\)\s*;?/g;
const BORDER_PATTERN = /box-shadow:\s*inset[^;]*;?/g;
/** Fundo da barra no Vidro: TRANSPARENTE (a cor vem do material do vidro). */
const GLASS_BACKGROUND = 'background-color: rgba(0, 0, 0, 0);';

/**
 * Enquanto existe, impede o Blur my Shell de desenhar na barra principal.
 * Não toca nas configurações dele: só esconde/tira o que ele pôs e devolve
 * tudo no destroy().
 */
class BmsGuard {
    constructor() {
        this._box = Main.layoutManager.panelBox;
        this._groups = new Set();
        // Classes que tiramos (para devolver no destroy).
        this._panelClasses = new Set();
        this._boxClasses = new Set();

        // O grupo do desfoque pode ser (re)criado depois: Blur my Shell
        // ativado mais tarde, monitores trocados…
        this._box.connectObject(
            'child-added', (_box, child) => this._adopt(child),
            'notify::style-class', () => this._strip(this._box, BMS_BOX_CLASSES, this._boxClasses),
            this);
        Main.panel.connectObject('notify::style-class',
            () => this._strip(Main.panel, BMS_PANEL_CLASSES, this._panelClasses), this);

        for (const child of this._box.get_children())
            this._adopt(child);
        this._strip(this._box, BMS_BOX_CLASSES, this._boxClasses);
        this._strip(Main.panel, BMS_PANEL_CLASSES, this._panelClasses);
    }

    _adopt(child) {
        if (child.name !== BMS_GROUP_NAME || this._groups.has(child))
            return;
        this._groups.add(child);
        child.hide();
        child.connectObject(
            'notify::visible', () => {
                if (child.visible)
                    child.hide();
            },
            'destroy', () => this._groups.delete(child),
            this);
    }

    /**
     * Tira as classes do Blur my Shell. Se ele trocou de classe (ex.: de
     * transparent para dark), guardamos só a mais recente: é a que ele quer.
     */
    _strip(actor, classes, removed) {
        const present = classes.filter(name => actor.has_style_class_name(name));
        if (!present.length)
            return;
        removed.clear();
        for (const name of present) {
            removed.add(name);
            actor.remove_style_class_name(name); // dispara notify de novo: sem efeito
        }
    }

    destroy() {
        this._box.disconnectObject(this);
        Main.panel.disconnectObject(this);
        for (const group of this._groups) {
            group.disconnectObject(this);
            group.show();
        }
        this._groups.clear();
        for (const name of this._panelClasses)
            Main.panel.add_style_class_name(name);
        for (const name of this._boxClasses)
            this._box.add_style_class_name(name);
    }
}

// ----- Fundo desfocado (Vidro, Liquid Glass e Blur padrão) ---------------------------

/**
 * O fundo desfocado atrás da barra. Mesma montagem do vidro estático da Orla Dock:
 *
 *   painel de vidro (do tamanho da barra, recorta o que passa dele)
 *     └ papel de parede do monitor INTEIRO, posicionado de modo que o pedaço
 *       visível seja exatamente o que está atrás da barra
 *
 * O GlassEffect (lib/glass.js) desfoca o painel e aplica o material. Ele
 * fica no PAINEL (do tamanho da barra), e não no papel de parede: assim o
 * shader "enxerga" as bordas da barra (refração, reflexo de cima).
 *
 * Por que o papel de parede e não "o que está atrás" em tempo real? As
 * janelas nunca passam por trás da barra (a área dela é reservada), então o
 * que fica atrás é sempre o papel de parede; e o desfoque em tempo real
 * (modo BACKGROUND) não aceita o recorte da máscara da barra flutuante.
 */
class BlurBackground {
    /**
     * @param {Gio.Settings} settings
     * @param {string} kind - 'glass', 'liquid' ou 'blur' (BACKDROPS)
     */
    constructor(settings, kind) {
        this._settings = settings;
        this.kind = kind;
        this._config = BACKDROPS[kind];
        this._box = Main.layoutManager.panelBox;
        this._later = 0;
        this._paintId = 0;

        // Contêiner de tamanho zero no começo do panelBox (atrás da barra):
        // não ocupa espaço no layout; o painel é posicionado à mão.
        this._root = new Clutter.Actor({name: 'aerotask-panel-glass', width: 0, height: 0});
        this._box.insert_child_at_index(this._root, 0);
        this._pane = null;
        this._wallpaper = null;
        this._bgManager = null;
        this._build();

        // Só as chaves DESTE estilo; mudar uma não recria nada (só o efeito).
        const keys = [this._config.radiusKey, this._config.tintKey].filter(Boolean);
        settings.connectObject(...keys.flatMap(key => [`changed::${key}`, () => this._syncEffect()]), this);
        Main.layoutManager.connectObject('monitors-changed', () => this._build(), this);
        St.ThemeContext.get_for_stage(global.stage).connectObject(
            'notify::scale-factor', () => this._build(), this);
        // A barra muda de lugar/tamanho (barra flutuante, escala, monitor).
        Main.panel.connectObject('notify::allocation', () => this._queuePlace(), this);
        this._box.connectObject('notify::allocation', () => this._queuePlace(), this);
    }

    _build() {
        this._destroyPane();
        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor)
            return;
        this._monitor = monitor;
        // Escondido até ser posicionado (sem tamanho ainda, não há o que mostrar).
        this._pane = new St.Widget({clip_to_allocation: true, visible: false});
        try {
            this._effect = this._config.effect(this._settings.get_int(this._config.radiusKey));
        } catch (e) {
            // Sem desfoque (driver sem suporte…): a barra fica como no
            // Transparente, em vez de quebrar a extensão.
            console.error(`AeroTask: criando o desfoque da barra (${this.kind}): ${e}`);
            this._effect = null;
        }
        if (this._effect)
            this._pane.add_effect(this._effect);
        this._wallpaper = new St.Widget({width: monitor.width, height: monitor.height});
        this._bgManager = new Background.BackgroundManager({
            container: this._wallpaper,
            monitorIndex: monitor.index,
            controlPosition: false,
        });
        this._pane.add_child(this._wallpaper);
        this._root.add_child(this._pane);
        this._syncEffect();
        this._queuePlace();
    }

    _syncEffect() {
        if (!this._effect)
            return;
        // Em px, como na Orla Dock (sem multiplicar pela escala da tela), para
        // barra e dock ficarem com o mesmo desfoque.
        this._effect.radius = this._settings.get_int(this._config.radiusKey);
        if (this._config.tintKey)
            this._effect.tintOpacity = this._settings.get_int(this._config.tintKey) / 100;
    }

    /**
     * Posiciona no próximo quadro (ler a geometria agora forçaria o layout).
     * Se a barra ainda espera layout (acabamos de inserir um ator no
     * panelBox), espera o próximo quadro DESENHADO (after-paint: o layout já
     * terminou) e tenta de novo. O notify::allocation não serve: ele não vem
     * quando o tamanho final da barra não muda. Sem laço: só tenta de novo
     * quando um quadro de fato acontece.
     */
    _queuePlace() {
        if (this._later)
            return;
        this._later = global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            this._later = 0;
            if (!this._place())
                this._retryAfterPaint();
            return false;
        });
    }

    _retryAfterPaint() {
        if (this._paintId)
            return;
        this._paintId = global.stage.connect('after-paint', () => {
            global.stage.disconnect(this._paintId);
            this._paintId = 0;
            this._queuePlace();
        });
    }

    /** @returns {boolean} conseguiu posicionar (ou não há o que posicionar)? */
    _place() {
        // Criado antes de o monitor existir (ex.: logo no início da sessão):
        // monta agora, quando a barra já tem lugar na tela.
        if (!this._pane) {
            if (Main.layoutManager.primaryMonitor)
                this._build(); // ele mesmo agenda um novo posicionamento
            return true;
        }
        if (!Main.panel.has_allocation() || !this._box.has_allocation())
            return false;
        const [panelX, panelY] = Main.panel.get_position(); // dentro do panelBox
        const [width, height] = Main.panel.get_size();
        const [boxX, boxY] = this._box.get_position();
        const [parentX, parentY] = this._box.get_parent()?.get_position() ?? [0, 0];
        if (!width || !height)
            return false;
        // Onde a barra está, em coordenadas do monitor (= do papel de parede).
        const x = boxX + parentX - this._monitor.x + panelX;
        const y = boxY + parentY - this._monitor.y + panelY;
        this._pane.set_position(panelX, panelY);
        this._pane.set_size(width, height);
        this._wallpaper.set_position(-x, -y);
        this._pane.show();
        return true;
    }

    _destroyPane() {
        this._bgManager?.destroy();
        this._bgManager = null;
        this._pane?.destroy(); // leva junto o papel de parede (filho)
        this._pane = null;
        this._wallpaper = null;
        this._effect = null;
    }

    destroy() {
        if (this._later)
            global.compositor.get_laters().remove(this._later);
        this._later = 0;
        if (this._paintId)
            global.stage.disconnect(this._paintId);
        this._paintId = 0;
        this._settings.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
        St.ThemeContext.get_for_stage(global.stage).disconnectObject(this);
        Main.panel.disconnectObject(this);
        this._box.disconnectObject(this);
        this._destroyPane();
        this._root.destroy();
    }
}

// ----- O estilo em si ---------------------------------------------------------------

/**
 * A cor da barra, para as formas que saem dela (BarLook).
 *
 * @param {Gio.Settings} settings
 * @returns {number[]} [r, g, b (0–255), alfa (0–1)], ou null (gnome)
 */
export function panelTint(settings) {
    switch (settings.get_string('panel-style')) {
    case 'transparent':
        return [0, 0, 0, 0];
    case 'glass':
        return [...GLASS_TINT, settings.get_int('glass-opacity') / 100];
    case 'liquid':
        return [...GLASS_TINT, settings.get_int('liquid-tint') / 100];
    case 'blur':
        return [...BLUR_TINT, settings.get_int('blur-opacity') / 100];
    default:
        return null;
    }
}

/**
 * As declarações em linha de cada estilo: [padrão que acha, declaração].
 *
 * @param {string} style
 * @returns {Array} pares [RegExp, string]
 */
function declarationsFor(style, settings) {
    switch (style) {
    case 'transparent':
        // Sem fundo: a cor transparente EM LINHA vence a cor que o tema dá à
        // barra (no WhiteSur, preto translúcido).
        return [[BACKGROUND_PATTERN, 'background-color: rgba(0, 0, 0, 0);']];
    case 'glass':
        // Transparente (nada de camada escura por cima do vidro) + a linha
        // clara embaixo. A sombra interna (inset) não muda o tamanho da
        // barra, ao contrário de uma borda (border) de 1 px.
        return [[BACKGROUND_PATTERN, GLASS_BACKGROUND], [BORDER_PATTERN, GLASS_BORDER]];
    case 'liquid':
        // Também sem camada: o brilho fino do topo é uma sombra interna.
        return [[BACKGROUND_PATTERN, GLASS_BACKGROUND], [BORDER_PATTERN, LIQUID_BORDER]];
    case 'blur': {
        // Fundo neutro translúcido POR CIMA do desfoque (a força vem das
        // preferências).
        const alpha = settings.get_int('blur-opacity') / 100;
        return [[BACKGROUND_PATTERN, `background-color: rgba(${BLUR_TINT.join(', ')}, ${alpha});`]];
    }
    default:
        return [];
    }
}

export class PanelLook {
    /** @param {Gio.Settings} settings */
    constructor(settings) {
        this._settings = settings;
        this._style = null; // estilo aplicado agora
        this._declarations = []; // nossas declarações no Main.panel.style
        this._guard = null;
        this._backdrop = null; // fundo desfocado (Vidro, Liquid Glass, Blur padrão)

        settings.connectObject(
            'changed::panel-style', () => this._sync(),
            // A opacidade do Blur padrão é uma declaração em linha.
            'changed::blur-opacity', () => this._sync(true),
            this);
        Main.panel.connectObject('notify::style-class', () => {
            // Outra extensão (ou o GNOME) tirou uma classe nossa: devolve UMA
            // vez. Só age se ela faltar, então não há laço.
            for (const name of [FOREGROUND_CLASS, AERO_BLUR_SKIP]) {
                if (!Main.panel.has_style_class_name(name))
                    Main.panel.add_style_class_name(name);
            }
        }, this);
        // O GNOME apaga o estilo da barra no login e ao fechar a Visão Geral:
        // repomos as nossas declarações quando elas somem.
        watchPanelStyle(this, () => {
            for (const [pattern, declaration] of this._declarations) {
                if (!hasPanelDeclaration(pattern))
                    addPanelDeclaration(pattern, declaration);
            }
        });
        this._sync();
    }

    /** @param {boolean} [force] - refaz as declarações mesmo sem trocar de estilo */
    _sync(force = false) {
        let style = this._settings.get_string('panel-style');
        if (!PANEL_STYLES.includes(style))
            style = 'transparent';
        // Os estilos que pintam a barra; só o "gnome" deixa o Blur my Shell agir.
        const absolute = ABSOLUTE_STYLES.includes(style);

        // Guarda do Blur my Shell: só nos modos "absolutos".
        if (absolute && !this._guard)
            this._guard = new BmsGuard();
        else if (!absolute && this._guard)
            this._destroyGuard();

        // Fundo desfocado: um só, do tipo do estilo (troca = recria).
        const kind = style in BACKDROPS ? style : null;
        if (this._backdrop && this._backdrop.kind !== kind)
            this._destroyBackdrop();
        if (kind && !this._backdrop)
            this._backdrop = new BlurBackground(this._settings, kind);

        // A barra é SEMPRE do AeroTask: a classe pede ao Aero Blur que não
        // ponha o vidro dele nela, em qualquer estilo (inclusive o GNOME), e
        // ele nunca soma um segundo desfoque ao nosso
        // (docs/COEXISTENCIA-AERO-BLUR.md).
        Main.panel.add_style_class_name(AERO_BLUR_SKIP);

        // Branco fixo em qualquer estilo (veja PANEL_FOREGROUND).
        Main.panel.add_style_class_name(FOREGROUND_CLASS);

        // Classe de cada estilo (as sombras do texto, no stylesheet.css).
        for (const name of ABSOLUTE_STYLES) {
            if (name === style)
                Main.panel.add_style_class_name(`aerotask-panel-${name}`);
            else
                Main.panel.remove_style_class_name(`aerotask-panel-${name}`);
        }

        // Fundo (e borda) em linha: vence classes do tema e do Blur my Shell.
        // A cor do texto vai junto, em todos os estilos. O vigia do estilo
        // (watchPanelStyle, no construtor) devolve tudo se alguém apagar.
        if (style !== this._style || force) {
            this._removeDeclarations();
            this._declarations = [...declarationsFor(style, this._settings), FOREGROUND_DECLARATION];
            for (const [pattern, declaration] of this._declarations)
                addPanelDeclaration(pattern, declaration);
        }
        this._style = style;
    }

    /** Tira SÓ as nossas declarações; o resto do estilo fica como estava. */
    _removeDeclarations() {
        // Esvazia ANTES de remover: a remoção dispara o vigia do estilo, que
        // poria as declarações de volta.
        const old = this._declarations;
        this._declarations = [];
        for (const [pattern] of old)
            removePanelDeclaration(pattern);
    }

    _destroyGuard() {
        this._guard.destroy();
        this._guard = null;
    }

    _destroyBackdrop() {
        this._backdrop.destroy();
        this._backdrop = null;
    }

    destroy() {
        this._settings.disconnectObject(this);
        Main.panel.disconnectObject(this);
        unwatchPanelStyle(this);
        if (this._backdrop)
            this._destroyBackdrop();
        if (this._guard)
            this._destroyGuard();
        Main.panel.remove_style_class_name(FOREGROUND_CLASS);
        for (const name of ABSOLUTE_STYLES)
            Main.panel.remove_style_class_name(`aerotask-panel-${name}`);
        Main.panel.remove_style_class_name(AERO_BLUR_SKIP);
        this._removeDeclarations();
    }
}
