// SPDX-License-Identifier: LicenseRef-MIT-Attribution
// AeroTask
// Copyright (c) 2026 Vinícius de Souza Bispo
// Licensed under the MIT License with Attribution Requirement - see LICENSE file
// Monitor do Sistema: o ícone na barra e o pop-up com os detalhes.
//
//   Processador   44 °C        2%  ›   ← uma linha por item
//   ▬▬▬▬▬─────────────────────────     ← barrinha (só onde é porcentagem)
//   Memória   8,6 GB / 16,5 GB 52%  ›
//   ▬▬▬▬▬▬▬▬▬▬────────────────────
//
// Compacto (pedido do usuário): à vista fica só o essencial. O resto
// (frequência, swap, IP, saúde da bateria, sensores…) são os DETALHES do
// item: um clique na linha abre, outro fecha, e só um fica aberto por vez.
// O pop-up sempre abre compacto.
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
};

/**
 * Seções sem linha própria: aparecem nos detalhes do processador e só são
 * lidas com eles abertos. A GPU entra aqui quando não informa o uso (sem
 * porcentagem não há o que resumir numa linha).
 */
const DETAIL_SECTIONS = ['gpu', 'sensors', 'system'];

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
        this._rows = null; // id → {value, bar?}
        this._blocks = []; // {section, box, details, arrow, header}
        this._detailLines = []; // {section, line}: linhas de DETAIL_SECTIONS
        this._expanded = null; // bloco com os detalhes abertos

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

    /**
     * Um item: cabeçalho clicável (nome, complemento, valor, seta), barrinha
     * opcional e a caixa de detalhes, que nasce fechada.
     */
    _addBlock(section, id, title, withBar) {
        const box = new St.BoxLayout({
            style_class: 'aerotask-sysmon-block',
            orientation: Clutter.Orientation.VERTICAL,
        });
        const line = new St.BoxLayout({style_class: 'aerotask-sysmon-row', x_expand: true});
        const center = Clutter.ActorAlign.CENTER;
        const note = new St.Label({style_class: 'aerotask-sysmon-note', x_expand: true, y_align: center});
        const value = new St.Label({style_class: 'aerotask-sysmon-value', text: NONE, y_align: center});
        const arrow = new St.Icon({
            style_class: 'aerotask-sysmon-arrow',
            icon_name: 'pan-end-symbolic',
            y_align: center,
        });
        line.add_child(new St.Label({style_class: 'aerotask-sysmon-name', text: title, y_align: center}));
        line.add_child(note);
        line.add_child(value);
        line.add_child(arrow);

        const content = new St.BoxLayout({
            style_class: 'aerotask-sysmon-header-content',
            orientation: Clutter.Orientation.VERTICAL,
            x_expand: true,
        });
        content.add_child(line);
        let bar = null;
        if (withBar) {
            // Trilho + preenchimento (BoxLayout: o preenchimento começa na
            // esquerda; a largura muda, o trilho não).
            const track = new St.BoxLayout({style_class: 'aerotask-sysmon-track'});
            bar = new St.Widget({style_class: 'aerotask-sysmon-fill', y_expand: true});
            track.add_child(bar);
            content.add_child(track);
            bar._track = track;
        }
        const header = new St.Button({
            style_class: 'aerotask-sysmon-header',
            child: content,
            can_focus: true,
            x_expand: true,
            accessible_name: title,
        });
        const details = new St.BoxLayout({
            style_class: 'aerotask-sysmon-details',
            orientation: Clutter.Orientation.VERTICAL,
            visible: false,
        });
        box.add_child(header);
        box.add_child(details);
        this._list.add_child(box);

        const block = {section, box, header, details, arrow};
        header.connect('clicked', () => this._expand(this._expanded === block ? null : block));
        this._blocks.push(block);
        this._rows[id] = {value, bar};
        this._rows[`${id}.note`] = {value: note, bar: null};
        return block;
    }

    /** Uma linha de detalhe: nome à esquerda, valor à direita. */
    _addDetail(block, id, label, section = block.section) {
        const line = new St.BoxLayout({style_class: 'aerotask-sysmon-row'});
        line.add_child(new St.Label({style_class: 'aerotask-sysmon-label', text: label, x_expand: true}));
        const value = new St.Label({style_class: 'aerotask-sysmon-detail-value', text: NONE});
        line.add_child(value);
        block.details.add_child(line);
        this._rows[id] = {value, bar: null};
        if (section !== block.section)
            this._detailLines.push({section, line});
    }

    /** Cria as linhas de tudo o que este computador oferece. */
    _build(hw) {
        this._rows = {};

        const cpu = this._addBlock('cpu', 'cpu', TITLES.cpu(), true);
        if (hw.cpuFreqPaths.length)
            this._addDetail(cpu, 'cpu.freq', _('Frequency'));

        const memory = this._addBlock('memory', 'memory', TITLES.memory(), true);
        this._addDetail(memory, 'memory.swap', _('Swap'));

        hw.gpus.forEach((g, i) => {
            const name = hw.gpus.length > 1 ? `${TITLES.gpu()} ${g.title}` : TITLES.gpu();
            if (g.busy) {
                const gpu = this._addBlock('gpu', `gpu.${i}`, name, true);
                if (g.freq)
                    this._addDetail(gpu, `gpu.${i}.freq`, _('Frequency'));
                else
                    this._setExpandable(gpu, false);
                return;
            }
            if (g.freq)
                this._addDetail(cpu, `gpu.${i}.freq`, name, 'gpu');
            if (g.temp)
                this._addDetail(cpu, `gpu.${i}.note`, name, 'gpu');
        });

        const storage = this._addBlock('storage', 'storage', TITLES.storage(), true);
        this._addDetail(storage, 'storage.used', _('Used'));
        if (hw.disks.length) {
            this._addDetail(storage, 'storage.read', _('Read'));
            this._addDetail(storage, 'storage.write', _('Write'));
        }

        const network = this._addBlock('network', 'network', TITLES.network(), false);
        this._addDetail(network, 'network.ip', _('Local IP'));

        hw.batteries.forEach((_b, i) => {
            const name = hw.batteries.length > 1 ? `${TITLES.battery()} ${i + 1}` : TITLES.battery();
            const battery = this._addBlock('battery', `battery.${i}`, name, true);
            this._addDetail(battery, `battery.${i}.power`, _('Power draw'));
            this._addDetail(battery, `battery.${i}.health`, _('Health'));
            this._addDetail(battery, `battery.${i}.cycles`, _('Charge cycles'));
        });

        hw.sensors.forEach((s, i) => this._addDetail(cpu, `sensors.temp.${i}`, s.title, 'sensors'));
        hw.fans.forEach((f, i) => this._addDetail(cpu, `sensors.fan.${i}`, f.title, 'sensors'));
        this._addDetail(cpu, 'system.load', _('Load (1, 5, 15 min)'), 'system');
        this._addDetail(cpu, 'system.uptime', _('Uptime'), 'system');

        this._syncSections();
    }

    /** Item sem nenhum detalhe: a linha continua, sem seta nem clique. */
    _setExpandable(block, expandable) {
        block.header.reactive = expandable;
        block.header.can_focus = expandable;
        block.arrow.opacity = expandable ? 255 : 0;
    }

    /**
     * Abre os detalhes de um item e fecha os do outro (null = fecha tudo).
     * O pop-up cresce só o necessário.
     */
    _expand(block) {
        if (this._expanded === block)
            return;
        this._expanded = block;
        for (const other of this._blocks) {
            const open = other === block;
            other.details.visible = open;
            other.arrow.icon_name = open ? 'pan-down-symbolic' : 'pan-end-symbolic';
        }
        // Os detalhes do processador só são lidos abertos: busca já.
        if (block)
            this._refreshSoon();
    }

    /** Mostra só as seções escolhidas nas preferências. */
    _syncSections() {
        const wanted = new Set(this._settings.get_strv('sysmon-sections'));
        for (const {section, box} of this._blocks)
            box.visible = wanted.has(section);
        for (const {section, line} of this._detailLines)
            line.visible = wanted.has(section);
        if (this._expanded && !this._expanded.box.visible)
            this._expand(null);
        // Seção escondida não é lida; as taxas recomeçam sem "pulo".
        this._sampler.resetRates();
        this._refreshSoon();
    }

    /** O que ler agora: o que está à vista, nada mais. */
    _sectionsToRead() {
        const wanted = this._settings.get_strv('sysmon-sections').filter(id => SECTIONS.includes(id));
        const ownBlock = new Set(this._blocks.map(block => block.section));
        const cpuOpen = this._expanded?.section === 'cpu';
        return new Set(wanted.filter(id =>
            cpuOpen || !DETAIL_SECTIONS.includes(id) || ownBlock.has(id)));
    }

    // ---- Abrir / fechar --------------------------------------------------------

    _onMenuOpen() {
        // Sempre começa compacto (aqui, antes da animação: fechar os detalhes
        // ao fechar o menu encolheria o pop-up enquanto ele some).
        this._expand(null);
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
            const sections = this._sectionsToRead();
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
            this._set('cpu', percent(data.cpu.usage), data.cpu.usage);
            this._set('cpu.note', data.cpu.temp === null ? '' : this._temperature(data.cpu.temp));
            this._set('cpu.freq', data.cpu.freq ? frequency(data.cpu.freq) : NONE);
        }
        if (data.memory) {
            const m = data.memory;
            const used = m.total ? m.used / m.total : null;
            this._set('memory', percent(used), used);
            this._set('memory.note', of(m.used, m.total));
            this._set('memory.swap', m.swapTotal ? of(m.swapUsed, m.swapTotal) : _('Off'));
        }
        data.gpu?.forEach((g, i) => {
            this._set(`gpu.${i}`, percent(g.busy), g.busy);
            this._set(`gpu.${i}.note`, g.temp === null ? '' : this._temperature(g.temp));
            this._set(`gpu.${i}.freq`, g.freq === null ? NONE
                : g.maxFreq ? `${frequency(g.freq)} / ${frequency(g.maxFreq)}` : frequency(g.freq));
        });
        if (data.storage) {
            const s = data.storage;
            const used = s.size && s.free !== null ? s.size - s.free : null;
            const fraction = used === null ? null : used / s.size;
            this._set('storage', percent(fraction), fraction);
            /* Translators: free disk space, e.g. "474.6 GB free". */
            this._set('storage.note', s.free === null ? '' : _('%s free').replace('%s', size(s.free)));
            this._set('storage.used', used === null ? NONE : of(used, s.size));
            this._set('storage.read', speed(s.read));
            this._set('storage.write', speed(s.write));
        }
        if (data.network) {
            const {down, up, ip} = data.network;
            this._set('network', ip || down || up ? `↓ ${speed(down)}   ↑ ${speed(up)}` : _('Not connected'));
            this._set('network.ip', ip ?? NONE);
        }
        data.battery?.forEach((b, i) => {
            const level = b.level === null ? null : b.level / 100;
            this._set(`battery.${i}`, percent(level), level);
            this._set(`battery.${i}.note`, batteryStatus(b.status));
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
