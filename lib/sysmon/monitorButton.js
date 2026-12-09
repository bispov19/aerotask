// SPDX-License-Identifier: LicenseRef-MIT-Attribution
// AeroTask
// Copyright (c) 2026 Vinícius de Souza Bispo
// Licensed under the MIT License with Attribution Requirement - see LICENSE file
// Monitor do Sistema: o ícone na barra e o pop-up com os detalhes.
//
//   PROCESSADOR                      ← título da seção
//   Uso                       12%
//   ▬▬▬▬▬───────────────────────     ← barrinha (só onde é porcentagem)
//   Frequência              2,4 GHz
//   Temperatura               51 °C
//   MEMÓRIA …
//
// Desempenho (pedido do usuário):
//   - os números só são lidos com o pop-up ABERTO: ao abrir, uma leitura na
//     hora; depois, uma a cada "intervalo", e a próxima só é agendada quando
//     a anterior terminou (nunca duas ao mesmo tempo);
//   - ao fechar, o timer para e a leitura pendente é cancelada;
//   - com o monitor desligado nas preferências, este botão nem existe.
//
// Sem "piscar": as linhas são criadas UMA vez (a partir do hardware que o
// SystemSampler descobriu) e depois só o texto muda. O pop-up tem largura
// fixa e os números usam dígitos de largura igual, então nada muda de
// tamanho a cada atualização. Taxas mostram "—" até a segunda leitura.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';

import {POPUP_OPEN_TIME} from '../popupMotion.js';
import {StatusMenuButton} from '../statusBar/common.js';
import {formatPercent} from '../farol/strings.js';
import {TimeoutRegistry, logError} from '../util.js';
import {SECTIONS, SystemSampler} from './sampler.js';

/** Sem valor (ainda não medido, ou a taxa precisa de duas leituras). */
const NONE = '—';
/** Espaço entre a borda do pop-up e a tela (px lógicos). */
const SCREEN_MARGIN = 48;

const TITLES = {
    cpu: () => _('Processor'),
    memory: () => _('Memory'),
    gpu: () => _('Graphics'),
    storage: () => _('Storage'),
    network: () => _('Network'),
    battery: () => _('Battery'),
    sensors: () => _('Sensors'),
    system: () => _('System'),
};

// ---- Formatação -----------------------------------------------------------

const number = (value, digits = 1) => new Intl.NumberFormat(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
}).format(value);

/** Bytes → "12,3 GB" (unidades decimais, como o Arquivos do GNOME). */
const size = bytes => GLib.format_size(Math.max(0, Math.round(bytes)));

/** Bytes por segundo → "1,2 MB/s". */
const speed = bytesPerSecond => bytesPerSecond === null ? NONE
    /* Translators: a transfer rate, e.g. "1.2 MB/s". */
    : _('%s/s').replace('%s', size(bytesPerSecond));

/** Hz → "2,4 GHz" ou "650 MHz". */
const frequency = hz => hz >= 1e9
    ? `${number(hz / 1e9, 1)} GHz`
    : `${number(hz / 1e6, 0)} MHz`;

/** Segundos → "3 d 4 h", "5 h 12 min", "8 min". */
function uptime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor(minutes % 1440 / 60);
    if (days > 0)
        /* Translators: an uptime, e.g. "3 d 4 h". */
        return _('%d d %d h').replace('%d', days).replace('%d', hours);
    if (hours > 0)
        /* Translators: an uptime, e.g. "5 h 12 min". */
        return _('%d h %d min').replace('%d', hours).replace('%d', minutes % 60);
    return _('%d min').replace('%d', minutes);
}

/** Estado da bateria como o kernel escreve → texto. */
function batteryStatus(status) {
    return {
        'Charging': _('Charging'),
        'Discharging': _('On battery'),
        'Full': _('Fully charged'),
        'Not charging': _('Not charging'),
    }[status] ?? _('Unknown');
}

/**
 * O pop-up: uma única linha "item" que não acende nem fica cinza (como as
 * linhas informativas do pop-up da bateria) e segura a lista rolável.
 */
const PanelItem = GObject.registerClass(
class AeroTaskSysmonItem extends PopupMenu.PopupBaseMenuItem {
    _init() {
        super._init({
            style_class: 'aerotask-sysmon-item',
            reactive: true,
            activate: false,
            hover: false,
            can_focus: false,
        });
        this.track_hover = false;
        this.remove_style_class_name('popup-inactive-menu-item');
    }
});

export const MonitorButton = GObject.registerClass(
class AeroTaskSysmonButton extends StatusMenuButton {
    /**
     * @param {Gio.Settings} settings
     * @param {Function} getAppearance
     * @param {Gio.File} iconsDir - pasta icons/ da extensão
     */
    _init(settings, getAppearance, iconsDir) {
        super._init(_('System Monitor'), getAppearance);
        this._settings = settings;
        this._sampler = new SystemSampler();
        this._timers = new TimeoutRegistry();
        this._cancellable = null;
        this._rows = null; // id → {row, value, bar?}
        this._sections = new Map(); // seção → caixa

        this.add_child(new St.Icon({
            gicon: new Gio.FileIcon({file: iconsDir.get_child('system-monitor-symbolic.svg')}),
            style_class: 'system-status-icon',
        }));

        this.menu.box.add_style_class_name('aerotask-sysmon-menu');
        this._list = new St.BoxLayout({
            style_class: 'aerotask-sysmon',
            orientation: Clutter.Orientation.VERTICAL,
        });
        this._scroll = new St.ScrollView({
            style_class: 'aerotask-sysmon-scroll',
            child: this._list,
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
            overlay_scrollbars: true,
        });
        const item = new PanelItem();
        item.add_child(this._scroll);
        this.menu.addMenuItem(item);

        settings.connectObject(
            'changed::sysmon-sections', () => this._syncSections(),
            'changed::sysmon-temperature-unit', () => this._refreshSoon(),
            'changed::sysmon-interval', () => this._refreshSoon(),
            this);

        // Descobre o hardware já (leve: ~15 ms, assíncrono). Assim, ao abrir,
        // as linhas já existem e o pop-up abre no tamanho final.
        this._sampler.discover().then(hw => {
            if (!this._destroyed)
                this._build(hw);
        }).catch(e => logError(e, 'monitor: descobrindo o hardware'));

        this.connect('destroy', () => {
            this._destroyed = true;
            this._stop();
            this._settings.disconnectObject(this);
        });
    }

    // ---- Montagem (uma vez) ------------------------------------------------

    /** Cria as linhas de tudo o que este computador oferece. */
    _build(hw) {
        const rows = {};
        const section = id => {
            const box = new St.BoxLayout({
                style_class: 'aerotask-sysmon-section',
                orientation: Clutter.Orientation.VERTICAL,
            });
            box.add_child(new St.Label({style_class: 'aerotask-sysmon-title', text: TITLES[id]().toUpperCase()}));
            this._list.add_child(box);
            this._sections.set(id, box);
            return box;
        };
        const row = (box, id, label, withBar = false) => {
            const line = new St.BoxLayout({style_class: 'aerotask-sysmon-row'});
            line.add_child(new St.Label({style_class: 'aerotask-sysmon-label', text: label, x_expand: true}));
            const value = new St.Label({style_class: 'aerotask-sysmon-value', text: NONE});
            line.add_child(value);
            box.add_child(line);
            let bar = null;
            if (withBar) {
                // Trilho + preenchimento (BoxLayout: o preenchimento começa na
                // esquerda; a largura muda, o trilho não).
                const track = new St.BoxLayout({style_class: 'aerotask-sysmon-track'});
                bar = new St.Widget({style_class: 'aerotask-sysmon-fill', y_expand: true});
                track.add_child(bar);
                box.add_child(track);
                bar._track = track;
            }
            rows[id] = {value, bar};
        };

        const cpu = section('cpu');
        row(cpu, 'cpu.usage', _('Usage'), true);
        if (hw.cpuFreqPaths.length)
            row(cpu, 'cpu.freq', _('Frequency'));
        if (hw.cpuTemp)
            row(cpu, 'cpu.temp', _('Temperature'));

        const memory = section('memory');
        row(memory, 'memory.ram', _('RAM'), true);
        row(memory, 'memory.swap', _('Swap'), true);

        if (hw.gpus.length) {
            const gpu = section('gpu');
            hw.gpus.forEach((g, i) => {
                const prefix = hw.gpus.length > 1 ? `${g.title} · ` : '';
                if (g.busy)
                    row(gpu, `gpu.${i}.busy`, `${prefix}${_('Usage')}`, true);
                if (g.freq)
                    row(gpu, `gpu.${i}.freq`, `${prefix}${_('Frequency')}`);
                if (g.temp)
                    row(gpu, `gpu.${i}.temp`, `${prefix}${_('Temperature')}`);
            });
        }

        const storage = section('storage');
        row(storage, 'storage.used', _('Used'), true);
        row(storage, 'storage.free', _('Free'));
        if (hw.disks.length) {
            row(storage, 'storage.read', _('Read'));
            row(storage, 'storage.write', _('Write'));
        }

        const network = section('network');
        if (hw.interfaces.length) {
            row(network, 'network.down', _('Download'));
            row(network, 'network.up', _('Upload'));
        }
        row(network, 'network.ip', _('Local IP'));

        if (hw.batteries.length) {
            const battery = section('battery');
            hw.batteries.forEach((_b, i) => {
                const prefix = hw.batteries.length > 1 ? `${i + 1} · ` : '';
                row(battery, `battery.${i}.level`, `${prefix}${_('Level')}`, true);
                row(battery, `battery.${i}.status`, `${prefix}${_('State')}`);
                row(battery, `battery.${i}.power`, `${prefix}${_('Power draw')}`);
                row(battery, `battery.${i}.health`, `${prefix}${_('Health')}`);
                row(battery, `battery.${i}.cycles`, `${prefix}${_('Charge cycles')}`);
            });
        }

        if (hw.sensors.length || hw.fans.length) {
            const sensors = section('sensors');
            hw.sensors.forEach((s, i) => row(sensors, `sensors.temp.${i}`, s.title));
            hw.fans.forEach((f, i) => row(sensors, `sensors.fan.${i}`, f.title));
        }

        const system = section('system');
        row(system, 'system.uptime', _('Uptime'));
        row(system, 'system.load', _('Load (1, 5, 15 min)'));

        this._rows = rows;
        this._syncSections();
    }

    /** Mostra só as seções escolhidas nas preferências. */
    _syncSections() {
        const wanted = new Set(this._settings.get_strv('sysmon-sections'));
        for (const [id, box] of this._sections)
            box.visible = wanted.has(id);
        // Seção escondida não é lida; as taxas recomeçam sem "pulo".
        this._sampler.resetRates();
        this._refreshSoon();
    }

    // ---- Abrir / fechar --------------------------------------------------------

    _onMenuOpen() {
        // Rolável se passar da altura da tela (com folga para a barra).
        const area = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
        const {scaleFactor} = St.ThemeContext.get_for_stage(global.stage);
        // Só se mudou: trocar o estilo refaz o CSS de todo o conteúdo, e isso
        // cairia no quadro do clique (pop-ups abrem sem trabalho extra).
        const style = `max-height: ${Math.round(area.height / scaleFactor) - SCREEN_MARGIN}px;`;
        if (this._scroll.style !== style)
            this._scroll.style = style;
        this._scroll.vadjustment.value = 0;
        this._cancellable = new Gio.Cancellable();
        // Os valores da última abertura continuam na tela: a leitura nova
        // espera a animação de abertura terminar (o resultado mexeria nos
        // textos no meio dela). Na 1ª vez não há o que mostrar: lê já.
        if (this._hasData)
            this._timers.add(POPUP_OPEN_TIME, () => this._tick());
        else
            this._tick();
    }

    _onMenuClose() {
        this._stop();
    }

    _stop() {
        this._timers.clear();
        this._cancellable?.cancel();
        this._cancellable = null;
        this._busy = false;
    }

    /** Preferência mudou com o pop-up aberto: atualiza já. */
    _refreshSoon() {
        if (!this.menu.isOpen || this._busy)
            return;
        this._timers.clear();
        this._tick();
    }

    async _tick() {
        const cancellable = this._cancellable;
        if (!cancellable || !this._rows)
            return;
        this._busy = true;
        try {
            const sections = new Set(this._settings.get_strv('sysmon-sections')
                .filter(id => SECTIONS.includes(id)));
            const data = await this._sampler.sample(sections, cancellable, () => this._localIp());
            if (cancellable.is_cancelled() || this._destroyed)
                return;
            this._show(data);
            this._hasData = true;
        } catch (e) {
            if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                logError(e, 'monitor: lendo os valores');
            return;
        } finally {
            this._busy = false;
        }
        // A próxima só depois desta terminar.
        if (this.menu.isOpen && this._cancellable === cancellable) {
            this._timers.add(this._settings.get_int('sysmon-interval') * 1000,
                () => this._tick());
        }
    }

    // ---- Valores ----------------------------------------------------------------

    _set(id, text, fraction = null) {
        const row = this._rows[id];
        if (!row)
            return;
        if (row.value.text !== text)
            row.value.text = text;
        if (row.bar) {
            // Largura proporcional ao trilho (o trilho tem largura fixa).
            const width = row.bar._track.width;
            const value = fraction === null ? 0 : Math.min(Math.max(fraction, 0), 1);
            row.bar.width = Math.round(width * value);
        }
    }

    _temperature(celsius) {
        if (celsius === null || !Number.isFinite(celsius))
            return NONE;
        if (this._settings.get_string('sysmon-temperature-unit') === 'fahrenheit')
            return `${number(celsius * 9 / 5 + 32, 0)} °F`;
        return `${number(celsius, 0)} °C`;
    }

    _show(data) {
        const percent = value => value === null ? NONE : formatPercent(value);
        const of = (used, total) => total ? `${size(used)} / ${size(total)}` : NONE;

        if (data.cpu) {
            this._set('cpu.usage', percent(data.cpu.usage), data.cpu.usage);
            this._set('cpu.freq', data.cpu.freq ? frequency(data.cpu.freq) : NONE);
            this._set('cpu.temp', this._temperature(data.cpu.temp));
        }
        if (data.memory) {
            const m = data.memory;
            this._set('memory.ram', of(m.used, m.total), m.total ? m.used / m.total : null);
            this._set('memory.swap', m.swapTotal ? of(m.swapUsed, m.swapTotal) : _('Off'),
                m.swapTotal ? m.swapUsed / m.swapTotal : null);
        }
        data.gpu?.forEach((g, i) => {
            this._set(`gpu.${i}.busy`, percent(g.busy), g.busy);
            this._set(`gpu.${i}.freq`, g.freq === null ? NONE
                : g.maxFreq ? `${frequency(g.freq)} / ${frequency(g.maxFreq)}` : frequency(g.freq));
            this._set(`gpu.${i}.temp`, this._temperature(g.temp));
        });
        if (data.storage) {
            const s = data.storage;
            const used = s.size !== null && s.free !== null ? s.size - s.free : null;
            this._set('storage.used', used === null ? NONE : of(used, s.size), used === null ? null : used / s.size);
            this._set('storage.free', s.free === null ? NONE : size(s.free));
            this._set('storage.read', speed(s.read));
            this._set('storage.write', speed(s.write));
        }
        if (data.network) {
            this._set('network.down', speed(data.network.down));
            this._set('network.up', speed(data.network.up));
            this._set('network.ip', data.network.ip ?? _('Not connected'));
        }
        data.battery?.forEach((b, i) => {
            this._set(`battery.${i}.level`, b.level === null ? NONE : formatPercent(b.level / 100),
                b.level === null ? null : b.level / 100);
            this._set(`battery.${i}.status`, batteryStatus(b.status));
            this._set(`battery.${i}.power`, b.power === null ? NONE : `${number(b.power, 1)} W`);
            this._set(`battery.${i}.health`, percent(b.health));
            this._set(`battery.${i}.cycles`, b.cycles === null ? NONE : String(b.cycles));
        });
        if (data.sensors) {
            data.sensors.temps.forEach((t, i) => this._set(`sensors.temp.${i}`, this._temperature(t)));
            data.sensors.fans.forEach((rpm, i) => this._set(`sensors.fan.${i}`,
                /* Translators: fan speed, rotations per minute. */
                rpm === null ? NONE : _('%d RPM').replace('%d', rpm)));
        }
        if (data.system) {
            const sys = data.system;
            this._set('system.uptime', sys.uptime === null ? NONE : uptime(sys.uptime));
            this._set('system.load', sys.load ? sys.load.map(v => number(v, 2)).join('  ') : NONE);
        }
    }

    /**
     * IP local da conexão principal. Usa o cliente do NetworkManager que o
     * próprio GNOME já mantém (o menu de rede): nada de conexão extra.
     *
     * @returns {string|null}
     */
    _localIp() {
        const client = Main.panel.statusArea.quickSettings?._network?._client;
        const connection = client?.get_primary_connection?.();
        const config = connection?.get_ip4_config?.() ?? connection?.get_ip6_config?.();
        return config?.get_addresses?.()[0]?.get_address?.() ?? null;
    }
});
