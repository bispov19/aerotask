// SPDX-License-Identifier: LicenseRef-MIT-Attribution
// AeroTask
// Copyright (c) 2026 Vinícius de Souza Bispo
// Licensed under the MIT License with Attribution Requirement - see LICENSE file
// Monitor do Sistema: de onde vêm os números.
//
// Tudo sai de arquivos de texto do kernel (/proc e /sys), lidos de forma
// ASSÍNCRONA pelo Gio: o Shell nunca para esperando o disco, e nada aqui
// precisa de root nem roda programas externos.
//
// Duas etapas:
//   1. discover(): olha UMA vez o que este computador oferece (quais sensores,
//      GPUs, discos, baterias…). O que não existir simplesmente não aparece.
//   2. sample(): lê os valores de agora. Quem é "taxa" (uso do processador,
//      leitura/escrita do disco, download/upload) precisa de duas leituras:
//      guardamos os contadores da anterior e dividimos pela diferença de
//      tempo. Na primeira leitura essas taxas vêm como null ("—" na tela).

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.File.prototype, 'load_contents_async');
Gio._promisify(Gio.File.prototype, 'enumerate_children_async');
Gio._promisify(Gio.File.prototype, 'query_filesystem_info_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'next_files_async');

/** Todas as seções, na ordem do pop-up. */
export const SECTIONS = ['cpu', 'memory', 'gpu', 'storage', 'network', 'battery', 'sensors', 'system'];

/** O /proc/diskstats conta setores de 512 bytes, qualquer que seja o disco. */
const SECTOR = 512;

/** Fabricantes de GPU pelo código PCI. */
const GPU_VENDORS = {'0x8086': 'Intel', '0x1002': 'AMD', '0x10de': 'NVIDIA'};

/** Sensores do processador (ficam na seção Processador, não em Sensores). */
const CPU_SENSORS = ['coretemp', 'k10temp', 'zenpower', 'cpu_thermal'];
/** Sensores de GPU (seção GPU) e de bateria (não são temperatura útil aqui). */
const SKIPPED_SENSORS = ['amdgpu', 'radeon', 'nouveau', 'i915', 'xe'];

const decoder = new TextDecoder();

/**
 * Lê um arquivo de texto pequeno. Arquivo que não existe ou não pode ser
 * lido (sem permissão, sensor dormindo) vira null — nunca um erro.
 *
 * @param {string} path
 * @param {Gio.Cancellable} [cancellable]
 * @returns {Promise<string|null>}
 */
async function readText(path, cancellable = null) {
    try {
        const [bytes] = await Gio.File.new_for_path(path).load_contents_async(cancellable);
        return decoder.decode(bytes);
    } catch (e) {
        if (e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
            throw e;
        return null;
    }
}

/** Número de um arquivo (ex.: temperatura em milésimos de grau) ou null. */
async function readNumber(path, cancellable) {
    const text = await readText(path, cancellable);
    const value = text === null ? NaN : Number(text.trim());
    return Number.isFinite(value) ? value : null;
}

/** Nomes dentro de uma pasta (vazio se ela não existir). */
async function listDir(path) {
    try {
        const enumerator = await Gio.File.new_for_path(path).enumerate_children_async(
            'standard::name', Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_LOW, null);
        const names = [];
        for (;;) {
            // eslint-disable-next-line no-await-in-loop
            const infos = await enumerator.next_files_async(64, GLib.PRIORITY_LOW, null);
            if (infos.length === 0)
                break;
            names.push(...infos.map(info => info.get_name()));
        }
        enumerator.close(null);
        return names.sort((a, b) => a.localeCompare(b, undefined, {numeric: true}));
    } catch {
        return [];
    }
}

const exists = path => GLib.file_test(path, GLib.FileTest.EXISTS);

/** Nome amigável de um sensor do hwmon (o que o driver chama de "nvme"…). */
function sensorTitle(chip, label) {
    const name = chip.replace(/_\d+$/, '');
    const friendly = {
        nvme: 'SSD',
        iwlwifi: 'Wi-Fi',
        acpitz: 'ACPI',
        pch: 'Chipset',
        thinkpad: 'ThinkPad',
        'dell_smm': 'Dell',
    }[name.replace(/_.*$/, '')] ?? name;
    return label && !/^temp\d+$/.test(label) ? `${friendly} · ${label}` : friendly;
}

export class SystemSampler {
    constructor() {
        this.hardware = null;
        this._previous = null; // contadores da leitura anterior
    }

    /**
     * Descobre o hardware (uma vez). Pode ser chamado de novo: devolve o
     * mesmo resultado.
     *
     * @returns {Promise<object>}
     */
    discover() {
        this._discovery ??= this._discover();
        return this._discovery;
    }

    async _discover() {
        const hw = {
            cpuFreqPaths: [],
            cpuTemp: null, // caminho do temp*_input
            gpus: [],
            disks: [],
            interfaces: [],
            batteries: [],
            sensors: [], // {title, path}
            fans: [], // {title, path}
        };

        // ---- Processador: frequência de cada núcleo (média).
        for (const name of await listDir('/sys/devices/system/cpu')) {
            const path = `/sys/devices/system/cpu/${name}/cpufreq/scaling_cur_freq`;
            if (/^cpu\d+$/.test(name) && exists(path))
                hw.cpuFreqPaths.push(path);
        }

        // ---- Sensores do hwmon: processador, GPU, os outros e ventoinhas.
        for (const dir of await listDir('/sys/class/hwmon')) {
            const base = `/sys/class/hwmon/${dir}`;
            const chip = (await readText(`${base}/name`))?.trim() ?? dir;
            const files = await listDir(base);
            const temps = files.filter(f => /^temp\d+_input$/.test(f));
            const labelOf = async f => (await readText(`${base}/${f.replace('_input', '_label')}`))?.trim() ?? null;

            if (CPU_SENSORS.includes(chip)) {
                // O sensor do pacote inteiro ("Package id 0", "Tctl", "Tdie").
                let chosen = null;
                for (const f of temps) {
                    const label = await labelOf(f);
                    if (/package|tctl|tdie/i.test(label ?? '')) {
                        chosen = f;
                        break;
                    }
                }
                chosen ??= temps[0];
                if (chosen && !hw.cpuTemp)
                    hw.cpuTemp = `${base}/${chosen}`;
                continue;
            }
            if (SKIPPED_SENSORS.includes(chip) || /^(BAT|hidpp|ADP|AC)/i.test(chip))
                continue;
            for (const f of temps) {
                const label = await labelOf(f);
                // Num SSD NVMe, "Sensor 1/2" repetem o "Composite": só ele.
                if (chip === 'nvme' && label && label !== 'Composite')
                    continue;
                hw.sensors.push({title: sensorTitle(chip, label), path: `${base}/${f}`});
            }
            for (const f of files.filter(name => /^fan\d+_input$/.test(name))) {
                const label = await labelOf(f);
                hw.fans.push({title: label ?? sensorTitle(chip, f.replace('_input', '')), path: `${base}/${f}`});
            }
        }
        // Sem coretemp/k10temp: a zona térmica do pacote do processador.
        if (!hw.cpuTemp) {
            for (const zone of await listDir('/sys/class/thermal')) {
                const type = (await readText(`/sys/class/thermal/${zone}/type`))?.trim();
                if (type === 'x86_pkg_temp' || type === 'cpu-thermal') {
                    hw.cpuTemp = `/sys/class/thermal/${zone}/temp`;
                    break;
                }
            }
        }

        // ---- GPUs (cardN, não as saídas de vídeo cardN-HDMI-A-1).
        for (const card of await listDir('/sys/class/drm')) {
            if (!/^card\d+$/.test(card))
                continue;
            const base = `/sys/class/drm/${card}`;
            const vendor = (await readText(`${base}/device/vendor`))?.trim();
            const gpu = {
                title: GPU_VENDORS[vendor] ?? card,
                busy: exists(`${base}/device/gpu_busy_percent`) ? `${base}/device/gpu_busy_percent` : null,
                freq: ['gt_act_freq_mhz', 'gt_cur_freq_mhz'].map(f => `${base}/${f}`).find(exists) ?? null,
                maxFreq: exists(`${base}/gt_max_freq_mhz`) ? `${base}/gt_max_freq_mhz` : null,
                temp: null,
            };
            for (const dir of await listDir(`${base}/device/hwmon`)) {
                if (exists(`${base}/device/hwmon/${dir}/temp1_input`)) {
                    gpu.temp = `${base}/device/hwmon/${dir}/temp1_input`;
                    break;
                }
            }
            if (gpu.busy || gpu.freq || gpu.temp)
                hw.gpus.push(gpu);
        }

        // ---- Discos físicos (os que têm "device": nada de zram, loop, dm…).
        for (const name of await listDir('/sys/block')) {
            if (exists(`/sys/block/${name}/device`))
                hw.disks.push(name);
        }

        // ---- Placas de rede físicas (com "device": nada de lo, docker, veth…).
        for (const name of await listDir('/sys/class/net')) {
            if (exists(`/sys/class/net/${name}/device`))
                hw.interfaces.push(name);
        }

        // ---- Baterias do computador (não as do mouse/teclado: scope Device).
        for (const name of await listDir('/sys/class/power_supply')) {
            const base = `/sys/class/power_supply/${name}`;
            const type = (await readText(`${base}/type`))?.trim();
            const scope = (await readText(`${base}/scope`))?.trim();
            if (type === 'Battery' && scope !== 'Device')
                hw.batteries.push(base);
        }

        this.hardware = hw;
        return hw;
    }

    /** Esquece os contadores (o próximo sample() começa as taxas do zero). */
    resetRates() {
        this._previous = null;
    }

    /**
     * Lê os valores de agora, só das seções pedidas.
     *
     * @param {Set<string>} sections
     * @param {Gio.Cancellable} cancellable
     * @param {Function} [localIp] - () => string|null
     * @returns {Promise<object>}
     */
    async sample(sections, cancellable, localIp = null) {
        const hw = await this.discover();
        const now = GLib.get_monotonic_time() / 1e6;
        const previous = this._previous;
        const counters = {time: now};
        const elapsed = previous ? now - previous.time : 0;
        const rate = (key, value) => {
            counters[key] = value;
            const before = previous?.[key];
            return before !== undefined && elapsed > 0 && value >= before
                ? (value - before) / elapsed : null;
        };
        const read = path => path ? readNumber(path, cancellable) : Promise.resolve(null);
        // Valor × fator, sem transformar "não sei" (null) em zero.
        const scaled = async (path, factor) => {
            const value = await read(path);
            return value === null ? null : value * factor;
        };
        const out = {};

        if (sections.has('cpu')) {
            const stat = await readText('/proc/stat', cancellable);
            const fields = stat?.split('\n')[0].trim().split(/\s+/).slice(1).map(Number) ?? [];
            // ocioso = idle + iowait; o resto é trabalho.
            const total = fields.reduce((a, b) => a + b, 0);
            const idle = (fields[3] ?? 0) + (fields[4] ?? 0);
            const busy = rate('cpuBusy', total - idle);
            const all = rate('cpuTotal', total);
            const freqs = (await Promise.all(hw.cpuFreqPaths.map(read))).filter(f => f !== null);
            out.cpu = {
                usage: busy !== null && all ? busy / all : null,
                freq: freqs.length ? freqs.reduce((a, b) => a + b, 0) / freqs.length * 1000 : null, // Hz
                temp: await scaled(hw.cpuTemp, 1 / 1000),
                cores: hw.cpuFreqPaths.length,
            };
        }

        if (sections.has('memory')) {
            const info = parseMeminfo(await readText('/proc/meminfo', cancellable));
            out.memory = {
                total: info.MemTotal ?? null,
                used: info.MemTotal ? info.MemTotal - (info.MemAvailable ?? info.MemFree ?? 0) : null,
                swapTotal: info.SwapTotal ?? 0,
                swapUsed: info.SwapTotal ? info.SwapTotal - (info.SwapFree ?? 0) : 0,
            };
        }

        if (sections.has('gpu')) {
            out.gpu = await Promise.all(hw.gpus.map(async gpu => ({
                title: gpu.title,
                busy: await scaled(gpu.busy, 1 / 100),
                freq: await scaled(gpu.freq, 1e6), // Hz
                maxFreq: await scaled(gpu.maxFreq, 1e6),
                temp: await scaled(gpu.temp, 1 / 1000),
            })));
        }

        if (sections.has('storage')) {
            let size = null, free = null;
            try {
                const info = await Gio.File.new_for_path('/').query_filesystem_info_async(
                    'filesystem::size,filesystem::free', GLib.PRIORITY_LOW, cancellable);
                size = info.get_attribute_uint64('filesystem::size');
                free = info.get_attribute_uint64('filesystem::free');
            } catch (e) {
                if (e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                    throw e;
            }
            const stats = parseDiskstats(await readText('/proc/diskstats', cancellable), hw.disks);
            out.storage = {
                size,
                free,
                read: stats ? rate('diskRead', stats.read * SECTOR) : null,
                write: stats ? rate('diskWrite', stats.write * SECTOR) : null,
            };
        }

        if (sections.has('network')) {
            const net = parseNetDev(await readText('/proc/net/dev', cancellable), hw.interfaces);
            out.network = {
                down: net ? rate('netDown', net.down) : null,
                up: net ? rate('netUp', net.up) : null,
                ip: localIp?.() ?? null,
            };
        }

        if (sections.has('battery')) {
            out.battery = await Promise.all(hw.batteries.map(async base => {
                const value = async name => read(`${base}/${name}`);
                const status = (await readText(`${base}/status`, cancellable))?.trim() ?? null;
                const voltage = await value('voltage_now');
                let power = await value('power_now');
                if (power === null) {
                    const current = await value('current_now');
                    power = current !== null && voltage !== null ? current * voltage / 1e6 : null;
                }
                const full = await value('energy_full') ?? await value('charge_full');
                const design = await value('energy_full_design') ?? await value('charge_full_design');
                const cycles = await value('cycle_count');
                return {
                    level: await value('capacity'),
                    status,
                    power: power !== null ? power / 1e6 : null, // W
                    health: full && design ? full / design : null,
                    cycles: cycles > 0 ? cycles : null,
                };
            }));
        }

        if (sections.has('sensors')) {
            out.sensors = {
                temps: await Promise.all(hw.sensors.map(sensor => scaled(sensor.path, 1 / 1000))),
                fans: await Promise.all(hw.fans.map(f => read(f.path))),
            };
        }

        if (sections.has('system')) {
            const uptime = await readText('/proc/uptime', cancellable);
            const load = await readText('/proc/loadavg', cancellable);
            out.system = {
                uptime: uptime ? Number(uptime.split(' ')[0]) : null,
                load: load ? load.split(' ').slice(0, 3).map(Number) : null,
            };
        }

        // Taxas de seções desligadas não ficam com contadores velhos.
        this._previous = counters;
        return out;
    }
}

/** "/proc/meminfo" → {MemTotal: bytes, …} */
function parseMeminfo(text) {
    const info = {};
    for (const line of text?.split('\n') ?? []) {
        const match = /^(\w+):\s+(\d+)\s*kB/.exec(line);
        if (match)
            info[match[1]] = Number(match[2]) * 1024;
    }
    return info;
}

/** Setores lidos e escritos, somando os discos físicos. */
function parseDiskstats(text, disks) {
    if (!text || disks.length === 0)
        return null;
    let read = 0, write = 0;
    for (const line of text.split('\n')) {
        const f = line.trim().split(/\s+/);
        // major minor nome lidos… setores-lidos(5) … setores-escritos(9)
        if (disks.includes(f[2])) {
            read += Number(f[5]);
            write += Number(f[9]);
        }
    }
    return {read, write};
}

/** Bytes recebidos e enviados, somando as placas de rede físicas. */
function parseNetDev(text, interfaces) {
    if (!text || interfaces.length === 0)
        return null;
    let down = 0, up = 0;
    for (const line of text.split('\n')) {
        const [name, data] = line.split(':');
        if (!data || !interfaces.includes(name.trim()))
            continue;
        const f = data.trim().split(/\s+/).map(Number);
        down += f[0];
        up += f[8];
    }
    return {down, up};
}
