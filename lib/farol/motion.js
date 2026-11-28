// SPDX-License-Identifier: LicenseRef-MIT-Attribution
// AeroTask
// Copyright (c) 2026 Vinícius de Souza Bispo
// Licensed under the MIT License with Attribution Requirement - see LICENSE file
// Movimento das formas de vidro: vários números (x, largura, altura…) indo
// juntos até um destino, como se cada um estivesse preso a uma mola.
//
// Por que mola? Se o destino muda no meio do caminho, o movimento continua
// com a velocidade que já tinha, sem tranco. A equação da mola com atrito
// tem solução exata, então não somamos passinhos a cada quadro: na partida
// escrevemos a FÓRMULA da posição no tempo (um "trajeto") e, em cada quadro,
// só perguntamos a ela onde o número está. Como a fórmula é conhecida,
// também calculamos de antemão QUANDO o movimento acaba — e a animação é um
// Clutter.Timeline comum, com começo e fim.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

/**
 * Jeitos de se mover.
 * rate = frequência da mola (rad/s): maior = mais rápida.
 * bounce = 0 chega direto; perto de 1, balança muito antes de parar.
 */
export const LIVELY = {rate: 13.4, bounce: 0.22}; // passa ~2% e volta
export const CALM = {rate: 13.4, bounce: 0};

/** Abaixo destas fatias da unidade do canal, ninguém vê a diferença. */
const VISIBLE = 0.3;
/** Nenhum movimento daqui passa disto (proteção). */
const LONGEST = 2; // s

/**
 * Fórmula do movimento de um canal.
 *
 * @param {number} gap - distância até o destino na partida (com sinal)
 * @param {number} speed - velocidade na partida (unidades/s)
 * @param {{rate: number, bounce: number}} style
 * @returns {{at: Function, envelope: Function}} at(s) → [distância, velocidade];
 *   envelope(s) → o máximo que ainda pode estar longe do destino
 */
function trajectory(gap, speed, {rate, bounce}) {
    const friction = rate * (1 - bounce);
    const push = speed + friction * gap;

    if (bounce === 0) {
        // Atrito na medida exata: reta × exponencial, sem balanço.
        return {
            at: s => {
                const line = gap + push * s;
                const fade = Math.exp(-friction * s);
                return [line * fade, (push - friction * line) * fade];
            },
            envelope: s => (Math.abs(gap) + Math.abs(push) * s) * Math.exp(-friction * s),
        };
    }

    // Pouco atrito: uma onda (amplitude + fase) que vai morrendo.
    const wave = Math.sqrt(rate * rate - friction * friction);
    const amplitude = Math.hypot(gap, push / wave);
    const phase = Math.atan2(push / wave, gap);
    return {
        at: s => {
            const size = amplitude * Math.exp(-friction * s);
            const angle = wave * s - phase;
            return [
                size * Math.cos(angle),
                -size * (friction * Math.cos(angle) + wave * Math.sin(angle)),
            ];
        },
        envelope: s => amplitude * Math.exp(-friction * s),
    };
}

export class Motion {
    /**
     * @param {Clutter.Actor} actor - dita o ritmo dos quadros
     * @param {Object<string, number>} start - canais e valores iniciais
     * @param {object} handlers
     * @param {Function} handlers.moved - (valores) => void, a cada quadro
     * @param {Function} handlers.arrived - () => void, quando tudo chega
     * @param {Object<string, number>} [handlers.tolerance] - por canal, a
     *   distância do destino que já não se percebe (padrão: VISIBLE)
     */
    constructor(actor, start, {moved, arrived, tolerance = {}}) {
        this._goal = {...start};
        this._paths = {};
        this._tolerance = tolerance;
        this._moved = moved;
        this._arrived = arrived;
        this._departure = 0; // µs (relógio monotônico)
        this._timeline = new Clutter.Timeline({actor, duration: 1});
        this._timeline.connect('new-frame', () => this._moved(this.values));
        this._timeline.connect('completed', () => this._finish());
    }

    _elapsed() {
        return (GLib.get_monotonic_time() - this._departure) / 1e6;
    }

    /** Onde cada canal está agora. */
    get values() {
        const s = this._elapsed();
        const now = {};
        for (const [name, goal] of Object.entries(this._goal))
            now[name] = goal + (this._paths[name]?.at(s)[0] ?? 0);
        return now;
    }

    /**
     * Vai até o destino, aproveitando a velocidade atual.
     *
     * @param {Object<string, number>} goal
     * @param {Function} styleOf - (canal) => LIVELY ou CALM
     */
    go(goal, styleOf) {
        const s = this._elapsed();
        const paths = {};
        let length = 0;
        for (const [name, end] of Object.entries(goal)) {
            const [gap, speed] = this._paths[name]?.at(s) ?? [0, 0];
            const path = trajectory(this._goal[name] + gap - end, speed, styleOf(name));
            const enough = this._tolerance[name] ?? VISIBLE;
            let time = 0;
            while (time < LONGEST && path.envelope(time) > enough)
                time += 0.02;
            length = Math.max(length, time);
            paths[name] = path;
        }
        this._goal = {...goal};
        this._paths = paths;
        this._departure = GLib.get_monotonic_time();
        this._timeline.stop();

        // Nada a percorrer, ou "Reduzir animação" ligado: já chegou.
        if (length === 0 || !St.Settings.get().enable_animations) {
            this._finish();
            return;
        }
        this._timeline.duration = Math.ceil(length * 1000);
        this._timeline.rewind();
        this._timeline.start();
        this._moved(this.values);
    }

    /** Aparece direto no lugar, parado. */
    place(goal) {
        this._timeline.stop();
        this._goal = {...goal};
        this._paths = {};
        this._moved(this.values);
    }

    _finish() {
        this._paths = {};
        this._moved(this.values);
        this._arrived();
    }

    /** Interrompe (também antes de o ator sair do palco). */
    stop() {
        this._timeline.stop();
    }
}
