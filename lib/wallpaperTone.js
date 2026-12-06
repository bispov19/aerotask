// SPDX-License-Identifier: LicenseRef-MIT-Attribution
// AeroTask
// Copyright (c) 2026 Vinícius de Souza Bispo
// Licensed under the MIT License with Attribution Requirement - see LICENSE file
// O papel de parede é claro ou escuro ATRÁS DA BARRA?
//
// Usado no estilo Transparente: sem fundo nenhum, o texto fica direto sobre o
// papel de parede. Como no macOS, ele fica escuro sobre papel de parede claro
// e branco sobre papel de parede escuro.
//
// Como medimos: a imagem do papel de parede (o mesmo arquivo que o GNOME
// desenha, da chave picture-uri ou picture-uri-dark, conforme o tema) é
// carregada já REDUZIDA pelo GdkPixbuf, de forma assíncrona (o Shell nunca
// trava esperando o disco), e olhamos só a FAIXA DE CIMA, a parte que fica
// atrás da barra. Sem imagem (só cor), usamos a cor.
//
// Por que não só a média (2026-12-06): um papel de parede com céu claro de um
// lado e montanhas escuras do outro deu média 0,63 (acima do limite) e o texto
// ficou preto — ilegível sobre o quarto escuro da barra. Agora o texto só
// fica escuro com CONFIANÇA: a faixa precisa ser clara na média E quase sem
// trechos escuros. Na dúvida (ou se a leitura falhar), fica o padrão: claro.
//
// O arquivo também é VIGIADO: algumas ferramentas trocam o papel de parede
// sobrescrevendo o mesmo arquivo (ex.: ~/.config/background). A chave do
// GNOME não muda, e sem o vigia a medida antiga ficaria até o próximo login.

import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Signals from 'resource:///org/gnome/shell/misc/signals.js';

/** Largura da imagem reduzida (a altura acompanha a proporção). */
const SAMPLE_WIDTH = 128;
/** Faixa de cima analisada (fração da altura): a barra e um pouco abaixo. */
const TOP_STRIP = 0.05;
/** Brilho médio (0–1) mínimo para a faixa contar como clara. */
const LIGHT_THRESHOLD = 0.6;
/** Abaixo deste brilho, um pixel é "escuro" (texto preto não se lê ali). */
const DARK_PIXEL = 0.5;
/** Fração máxima de pixels escuros para ainda confiar no texto escuro. */
const MAX_DARK_SHARE = 0.08;
/** Espera depois de o arquivo mudar (a ferramenta pode gravar em partes). */
const FILE_SETTLE = 500; // ms

/** Brilho percebido de uma cor (0–255 por canal) → 0–1 (pesos Rec. 709). */
const luminance = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

function parseHex(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? '');
    const n = m ? parseInt(m[1], 16) : 0;
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
}

/**
 * As linhas de cima de uma imagem já reduzida são claras o bastante para
 * texto escuro? Média clara E quase nenhum trecho escuro.
 *
 * @param {GdkPixbuf.Pixbuf} pixbuf
 * @returns {boolean}
 */
export function isLightStrip(pixbuf) {
    const pixels = pixbuf.get_pixels();
    const channels = pixbuf.get_n_channels();
    const stride = pixbuf.get_rowstride();
    const rows = Math.max(1, Math.ceil(pixbuf.get_height() * TOP_STRIP));
    const rowLength = pixbuf.get_width() * channels;
    let total = 0, dark = 0;
    // Cada linha começa a "stride" bytes da anterior (pode sobrar espaço no fim).
    for (let start = 0; start < rows * stride; start += stride) {
        for (let p = start; p < start + rowLength; p += channels) {
            const value = luminance(...pixels.subarray(p, p + 3));
            total += value;
            if (value < DARK_PIXEL)
                dark++;
        }
    }
    const count = rows * pixbuf.get_width();
    return total / count >= LIGHT_THRESHOLD && dark / count <= MAX_DARK_SHARE;
}

export class WallpaperTone extends Signals.EventEmitter {
    constructor() {
        super();
        /** O fundo atrás da barra é claro? (padrão: escuro → texto branco) */
        this.light = false;
        this._cancellable = null;
        this._monitor = null; // vigia do arquivo do papel de parede
        this._monitoredUri = null;
        this._settleId = 0;
        this._background = new Gio.Settings({schema_id: 'org.gnome.desktop.background'});
        this._interface = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
        this._background.connectObject('changed', () => this.refresh(), this);
        this._interface.connectObject('changed::color-scheme', () => this.refresh(), this);
        this.refresh();
    }

    _set(light) {
        if (light === this.light)
            return;
        this.light = light;
        this.emit('changed');
    }

    refresh() {
        this._cancellable?.cancel();
        const cancellable = this._cancellable = new Gio.Cancellable();
        const bg = this._background;

        // Sem imagem: só a cor (lisa ou em degradê).
        if (bg.get_string('picture-options') === 'none') {
            this._watch(null);
            const top = parseHex(bg.get_string('primary-color'));
            const other = parseHex(bg.get_string('secondary-color'));
            const shading = bg.get_string('color-shading-type');
            // Degradê vertical: em cima fica a cor primária; horizontal: a média.
            const rgb = shading === 'horizontal' ? top.map((v, i) => (v + other[i]) / 2) : top;
            this._set(luminance(...rgb) > LIGHT_THRESHOLD);
            return;
        }

        const dark = this._interface.get_string('color-scheme') === 'prefer-dark';
        const uri = (dark && bg.get_string('picture-uri-dark')) || bg.get_string('picture-uri');
        this._watch(uri);
        // Sem caminho, ou apresentação de slides (.xml): fica o texto branco.
        if (!uri || uri.endsWith('.xml')) {
            this._set(false);
            return;
        }

        Gio.File.new_for_uri(uri).read_async(GLib.PRIORITY_LOW, cancellable, (file, res) => {
            let stream;
            try {
                stream = file.read_finish(res);
            } catch (e) {
                // Arquivo sumiu ou ilegível: volta ao padrão (texto claro).
                if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                    this._set(false);
                return;
            }
            GdkPixbuf.Pixbuf.new_from_stream_at_scale_async(stream, SAMPLE_WIDTH, -1, true,
                cancellable, (_s, r) => {
                    try {
                        const pixbuf = GdkPixbuf.Pixbuf.new_from_stream_finish(r);
                        this._set(isLightStrip(pixbuf));
                    } catch (e) {
                        // Imagem ilegível: sem confiança, volta ao padrão.
                        if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                            this._set(false);
                    } finally {
                        stream.close_async(GLib.PRIORITY_LOW, null, null);
                    }
                });
        });
    }

    /** Vigia o arquivo do papel de parede (só o atual; troca junto com ele). */
    _watch(uri) {
        if (uri === this._monitoredUri)
            return;
        this._unwatch();
        this._monitoredUri = uri;
        if (!uri?.startsWith('file://') || uri.endsWith('.xml'))
            return;
        try {
            this._monitor = Gio.File.new_for_uri(uri).monitor_file(Gio.FileMonitorFlags.NONE, null);
            this._monitor.connect('changed', (_m, _f, _o, event) => {
                if (event !== Gio.FileMonitorEvent.CHANGES_DONE_HINT &&
                    event !== Gio.FileMonitorEvent.CREATED &&
                    event !== Gio.FileMonitorEvent.CHANGED)
                    return;
                // Várias notificações seguidas viram UMA medida.
                if (this._settleId)
                    GLib.source_remove(this._settleId);
                this._settleId = GLib.timeout_add(GLib.PRIORITY_LOW, FILE_SETTLE, () => {
                    this._settleId = 0;
                    this.refresh();
                    return GLib.SOURCE_REMOVE;
                });
            });
        } catch {
            this._monitor = null; // sem vigia, a chave do GNOME ainda avisa
        }
    }

    _unwatch() {
        if (this._settleId)
            GLib.source_remove(this._settleId);
        this._settleId = 0;
        this._monitor?.cancel();
        this._monitor = null;
        this._monitoredUri = null;
    }

    destroy() {
        this._unwatch();
        this._cancellable?.cancel();
        this._background.disconnectObject(this);
        this._interface.disconnectObject(this);
    }
}
