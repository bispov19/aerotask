# AeroTask — contexto do projeto

> Este arquivo é carregado automaticamente pelo Claude Code em toda sessão.
> A seção "Achados verificados" é mantida atualizada a cada fase; abaixo dela
> está a especificação original (o prompt do projeto).

## Estado do projeto

Fases 0–9 concluídas em 2026-11-10 (ver `git log`). Testado e aprovado pelo usuário na
sessão REAL. Pendências: Firefox não testado, envio ao extensions.gnome.org.
Fluxo de teste: `./scripts/nested-restart.sh && ./scripts/nested-test.sh 10`.

**Nome: AeroTask (2026-11-16).** **Identidade (2026-11-23): conta `bispov19`** (`viniciusbispo19` é o nick
ANTIGO do usuário no GitHub). UUID `aerotask@bispov19` (devtools `aerotask-devtools@bispov19`, IDs de app
`io.github.bispov19.AeroTask.Tray`/`.AeroTaskTest`), schema `org.gnome.shell.extensions.aerotask`
(caminho `/org/gnome/shell/extensions/aerotask/`), domínio gettext `aerotask`,
classes CSS `aerotask-*`, GTypes `AeroTask*` (a classe do menu é `AeroTaskMenu`),
dados em `~/.local/share/aerotask/`, repositório `github.com/bispov19/aerotask`.
O UUID antigo (`aerotask@viniciusbispo19` + devtools) existe SÓ em `scripts/legacy-names.sh` (`install.sh`
desativa e apaga a versão antiga e liga a nova em `enabled-extensions`; as configurações NÃO migram porque o
caminho do dconf não tem o nome de usuário). Os nomes mais antigos do projeto e a migração da pasta de dados
foram REMOVIDOS em 2026-11-23 (conferido: sem pastas nem dconf deles no sistema). Outras extensões do usuário
com `@viniciusbispo19` (miralight, orla-dock, soft-corners) NÃO são deste projeto: não mexer.
`scripts/dev-nested.sh` NÃO roda o `install.sh` (não mexe na sessão real); desliga as versões
antigas só no dconf isolado. "Luma" que DEVE ficar: Luma Dock (outra extensão do usuário).
Se o Registrar já existir no processo (ex.: uma versão antiga ainda ativa), a extensão
segue sem a camada B em vez de falhar.

**Licença (2026-11-28, pedido do usuário): MIT com atribuição obrigatória** (`LicenseRef-MIT-Attribution`, NÃO é a MIT pura; mesmo
texto da Orla Dock), `Copyright (c) 2026 Vinícius de Souza Bispo`. Todo arquivo de
código (.js/.css/.sh/.py/.xml) começa com `SPDX-License-Identifier: LicenseRef-MIT-Attribution` + nome do projeto + copyright + "Licensed
under the MIT License with Attribution Requirement - see LICENSE file" (depois do `#!`/`# shellcheck`). README tem "Créditos / Credits" (autor
e aviso de manter copyright/licença em cópias e forks); `metadata.json` tem `author`/`author-url`; aba Sobre mostra
o identificador e o crédito exigido (texto exato, sem traduzir). Verificador do EGO: `shexli` (PyPI, num venv). Arquivo novo: copiar o mesmo cabeçalho.
**Publicação (2026-11-17, versão 1.0.0)**: textos de publicação em INGLÊS; autor nos textos de publicação = "Web Developer". `README.md` (inglês) + `docs/README.pt-BR.md` (documentação antiga em pt-BR).
logo (2026-11-22): `icons/aerotask-mark.svg` (símbolo sem fundo: aba Sobre e README), `icons/aerotask-symbolic.svg`
(ícone da aba Sobre via `IconTheme.add_search_path`; asa já convertida de traço para contorno — o GTK 4.24
TAMBÉM preenche traços de -symbolic, testado: virava triângulo cheio), `assets/aerotask-logo.svg` (completo, fundo
escuro; fonte do `assets/icon-512.png`, render por GdkPixbuf). **Aba Sobre (2026-11-22)**: `prefs/aboutPage.js`
(`buildAboutPage(dados)`; dados no `_aboutPage` do prefs.js, versão/url do metadata) + `prefs/prefs.css` (card
`.about-hero`, `var(--card-bg-color)` + borda #ff6b57; `Gtk.CssProvider` por display, retirado no `close-request`).
Autor "ViniB19" (Web Developer · Autor e mantenedor). `build.sh` inclui `--extra-source=prefs`. Link: Gtk.UriLauncher →
portal OpenURI (conferido com dbus-monitor no aninhado; o endereço em `nested-bus` tem sufixo `#pid`: cortar). `assets/screenshots/`
(`raw/` = capturas puras para o campo de screenshot do site; as outras = molde de página, geradas
por `gjs -m scripts/store-images.js` a partir de `captions.json`). Capturas limpas em inglês:
`scripts/store-session.sh` (HOME temporário, LANGUAGE=en_US, clima fixo em San Francisco para não
usar o Geoclue). O zip do `build.sh` leva só o XML do schema (o install/site compila).

## Achados verificados no sistema (atualizar a cada fase)

Ambiente conferido em 2026-11-10: Fedora 45, GNOME Shell 51.1, Mutter 51.1, GJS 1.90.1, Wayland.

### APIs do Mutter 51 (conferidas no typelib `/usr/lib64/mutter-51/Meta-51.typelib`)
- **Existem**: `Meta.Window.get_gtk_unique_bus_name`, `get_gtk_menubar_object_path`,
  `get_gtk_app_menu_object_path`, `get_gtk_application_object_path`,
  `get_gtk_window_object_path`, `get_gtk_application_id`, `get_client_type`,
  `get_wm_class`, `get_sandboxed_app_id`, `get_pid`, `get_id`, `get_description`,
  `minimize`, `maximize`, `unmaximize`, `is_maximized`, `set_maximize_flags`,
  `make_fullscreen`, `unmake_fullscreen`, `is_fullscreen`, `make_above`,
  `unmake_above`, `is_above`, `delete`, `kill`, `change_workspace`, `move_to_monitor`.
  `Meta.Workspace.activate_with_focus` existe.
- **NÃO existem no GJS**: `Meta.Window.get_xwindow()` (o símbolo C
  `meta_window_x11_get_xwindow` existe, mas não é introspectável), `get_maximized()`
  (use `is_maximized()` / `get_maximize_flags()`), `Meta.Display.get_x11_display()`.
- `Meta.X11Display.lookup_xwindow(xid)` existe, mas não há getter público para
  obter o `X11Display` a partir do `Meta.Display`.
- **Como obter o XID na camada B**: `Meta.Window.get_description()`. As strings de
  formato no `libmutter-51.so` são `"0x%lx (%s)"` (janela X11: XID + título) e
  `"W%lu (%s)"` (janela Wayland). Extrair com `/^0x([0-9a-f]+)/i`.
  Confirmado em execução: Wayland `W0 (Calculadora)`, X11 `0x600007 (Reprodutor de Mídias VLC)`.

### GNOME Shell 51 — APIs usadas pelo menu (conferidas)
- `Shell.App`: `get_action_group()` (muxer com `app.*`/`win.*` das GActions do app),
  `update_window_actions(window)`, `request_quit()` (usa `app.quit` ou fecha as janelas),
  `can_open_new_window()`, `open_new_window(-1)`, `activate_action(name, param, 0, -1, null)`
  (promisificado pelo Shell), `get_windows()`, `create_icon_texture(size)`.
- `misc/systemActions.js`: `getDefault()` com `canSuspend/canRestart/canPowerOff/
  canLockScreen/canLogout` e `activateSuspend/Restart/PowerOff/LockScreen/Logout()`.
  Na sessão aninhada suspender/reiniciar/desligar ficam indisponíveis (sem sessão logind).
- Abrir painel das Configurações: `app.activate_action('launch-panel', av[(sav)])` como em
  `ui/status/network.js`; `gnome-control-center system about` é um subpage válido.
- Detalhes do app no GNOME Software: `org.gtk.Actions.Activate('details', [(ss)])` (ui/appMenu.js).
- `Main.wm.addKeybinding(name, settings, flags, modes, handler)` / `removeKeybinding(name)`.
  Conflitos: `<Control><Alt>Escape` = `cycle-panels` do Mutter; `F10` = menubar-accel/Ptyxis.
- PopupMenu: o `PopupMenuManager` faz `Main.pushModal(menu.actor)`; o setter `actor` de
  `PopupMenuBase` liga o destroy do ator ao do menu. BoxPointer `_reposition()` calcula
  posição em coordenadas de TELA (pai precisa estar na origem). Base dos submenus em
  cascata (`lib/popup.js`: raiz de tamanho zero contendo menu + cascatas).
- `Clutter.Actor.allocate_preferred_size(x, y)`; `St.Settings.enable_animations`;
  `animationUtils.adjustAnimationTime` zera durações com "Reduzir animação".
- CSS: `-st-accent-color` / `-st-accent-fg-color` existem no St 51.
- **`Clutter.get_default_backend()` NÃO existe no GNOME 51**: usar
  `global.stage.context.get_backend().get_default_seat()` (como `ui/screenShield.js`).
  Teclado virtual testado: F11 e digitação + Editar › Copiar funcionam.
- `Meta.Window.maximize()` e `unmaximize()` **sem parâmetros** no Mutter 51;
  `set_maximize_flags(directions)` existe. **Não há `Meta.TileMode`** nem API de tiling:
  "Metade esquerda/direita" sintetiza o atalho `org.gnome.mutter.keybindings
  toggle-tiled-left/right` do usuário (fallback: `move_resize_frame`).
- `Meta.Window.change_workspace_by_index(i, append)`, `move_to_monitor(i)`,
  `raise()`, `activate(time)`, `delete(time)`; `Main.activateWindow(window)`.
- GTK4/libadwaita (ex.: Editor de Texto) só exporta ações `app.*`: as `win.*` são
  widget actions, não vão para o D-Bus (o grupo da janela vem vazio).
- Camada A testada com `dev/test-apps/gtk-menubar-app.js` (GTK4 + `set_menubar`):
  o Mutter expõe `get_gtk_menubar_object_path()` em Wayland; `Gio.DBusMenuModel.get()`
  e `Gio.DBusActionGroup.get()` funcionam (leitura assíncrona via `items-changed`).
  Ações booleanas, rádio (alvo) e `win.*` (GActionMap da janela) testadas.
- Apps sem `.desktop` são "window backed" (`app.is_window_backed()`, id `window:N`):
  nome amigável = fim do WM_CLASS (`appDisplayName`).
### Camada B e apps reais (testado na Fase 6)
- Registrar (`lib/sources/registrar.js`) exporta `com.canonical.AppMenu.Registrar`;
  métodos com sufixo `Async` recebem `invocation` (sender = serviço do menu).
- VLC (Qt5, `QT_QPA_PLATFORM=xcb`): registra `/MenuBar/N`; menus com ícones (`icon-data`).
  Rótulos Qt podem trazer `&` de mnemônico (tratado em `cleanLabel`).
- VS Code (Electron, `--ozone-platform=x11` + `window.titleBarStyle: native`): registra
  `/com/canonical/menu/<XID>`. Submenus vêm VAZIOS até `AboutToShow`; ele responde
  `false` mas preenche e emite `LayoutUpdated`. Por isso: AboutToShow só ao ABRIR
  (`onOpen`), nunca ao montar o modelo (senão vira ciclo); submenu vazio → `GetLayout(id)`.
- LibreOffice (GTK3, Wayland nativo): usa a CAMADA A; os menus de topo ficam dentro de
  uma SEÇÃO da barra (getMenus desce nas seções).
- Apps Qt/Electron só registram ao abrir: desativar/reativar a extensão (que recria o
  Registrar) perde os menus deles até reabrir o app. Por isso `session-modes` inclui
  `unlock-dialog`: no bloqueio só o Registrar fica vivo (testado: menus sobrevivem).
- Firefox não foi testado (o perfil do usuário já está em uso na sessão real).
- Ptyxis: perfil de terminal testado (Copiar = Ctrl+Shift+C, Recortar cinza).
- O sistema do usuário tem o diário do gvfs-metadata corrompido (avisos
  `meta_journal_iterate … journal corruption` no `gnome-extensions pack`): inofensivo.

### Preferências (Fase 8)
- libadwaita 1.10, GTK 4.24. `ExtensionPreferences.fillPreferencesWindow(window)` recebe
  um `Adw.PreferencesWindow`. Testar: `Main.extensionManager.openExtensionPrefs(uuid,'',{})`
  via Eval abre a janela DENTRO da sessão aninhada.
- Fora do app Extensões o `gettext` de prefs.js falha ("only be called from extensions");
  uma ferramenta de prévia separada travou no fill — foi descartada.
- Mudanças nas preferências testadas ao vivo (ícone, estilo, tamanho, espaçamento, atalhos).
- `pgrep -f`/`pkill -f` com padrão que aparece na própria linha de comando matam o
  shell da ferramenta (exit 144): usar PID (`$!`) ou `ps -eo pid,args | awk '$2==...'`.

### Painel (Fase 6)
- `Panel.vfunc_allocate` limita a caixa da esquerda a METADE do painel. A barra
  sobrescreve `vfunc_allocate` para transbordar até o 1º item visível do centro/direita
  (`clip_to_allocation` evita desenhar por cima dos ícones).
- `PanelMenu.ButtonBox` calcula a largura em JS: `min-width`/`max-width` no BOTÃO são
  ignorados — aplicar no rótulo (`.aerotask-menu-app-label`).
- Just Perfection move o relógio ao iniciar (e tem guarda `child-added` nas caixas);
  o PanelLayout reaplica (máx. 3 em 10 s) e confere de novo após 3 s.
- Ao desbloquear, o painel mostra o botão Atividades de novo: re-esconder em `notify::visible`.
- - Iniciar programa dentro da sessão aninhada: `GLib.spawn_command_line_async(...)` via
  Eval (o Shell aninhado tem `WAYLAND_DISPLAY=wayland-1`, `DISPLAY=:2` e o barramento dele).
- GJS 1.90 NÃO promisifica tudo: usar `Gio._promisify` (ex.: `load_contents_async`).
- `Gio.DBus.session` / `Gio.DBus.system` reaproveitam a conexão do Shell (sem chamada síncrona).
- Informações do sistema: hostnamed (`HardwareVendor/HardwareModel/KernelRelease`) e
  switcheroo-control (`GPUs`) respondem neste notebook.

### GNOME Shell 51 — painel e extensões (conferido no JS extraído do `libshell-51.so`)
- Para ler o código JS do Shell: `gresource list /usr/lib64/gnome-shell/libshell-51.so`
  e `gresource extract … <arquivo>`.
- `Main.panel._leftBox/_centerBox/_rightBox` (privados). `addToStatusArea(role, indicator,
  position, box)` só aceita um `PanelMenu.Button`.
- O `ActivitiesButton` contém os `WorkspaceIndicators`: escondê-lo some com os dois.
  O ator a esconder/inserir é `button.container` (St.Bin), não o botão.
- `PanelMenu.Button._init(menuAlignment, nameText, dontCreateMenu)`; com
  `dontCreateMenu=true` o menu é um `PopupDummyMenu` (não registrar no menuManager).
- `PopupMenuManager.addMenu()` remove o menu sozinho no `destroy` dele.
- Padding dos botões: propriedades CSS `-natural-hpadding` / `-minimum-hpadding`.
  O tema usa `#panel .panel-button`; para vencer: `#panel .panel-button.aerotask-menu-…`.
- St recolore como simbólico arquivos que terminam em `-symbolic.svg` (confirmado no libst).
- `ExtensionBase` chama `initTranslations()` no construtor (usa `gettext-domain` do
  metadata.json e a pasta `locale/`). `gettext` importado de `extension.js` acha a
  extensão pela pilha de chamadas (precisa do caminho `/gnome-shell/extensions/`).
- Estados (`Main.extensionManager.lookup(uuid).state`): 1 = ACTIVE, 2 = INACTIVE.
- Extensões com `session-modes` padrão são desativadas ao bloquear a tela
  (`unlock-dialog`) e reativadas ao desbloquear. Testado: a barra não duplica.
- `gnome-extensions enable <uuid>` falha ("não existe") se a sessão em execução não
  carregou a extensão no login — por isso o dev usa o dconf isolado (abaixo).

### Sessão aninhada (mutter-devkit) — fluxo de desenvolvimento
- `./scripts/dev-nested.sh`: empacota, instala, cria dconf isolado e abre o Shell aninhado.
  Comando base: `dbus-run-session -- gnome-shell --devkit --wayland --devkit-args="--monitor-size=1600x1000"`.
- dconf isolado: copia `~/.config/dconf/user` → `~/.config/dconf/aerotask_dev` e usa
  `DCONF_PROFILE` (arquivo com `user-db:aerotask_dev`). O nome do banco **não pode ter
  hífen** (vira caminho D-Bus `/ca/desrt/dconf/Writer/<nome>`; com hífen o `gsettings set` trava).
- `dev/aerotask-devtools@bispov19`: liga `global.context.unsafe_mode` só com
  `AEROTASK_DEV=1`. Isso libera `org.gnome.Shell.Eval` e `org.gnome.Shell.Screenshot`.
- `./scripts/nested-eval.sh '<js>'` e `./scripts/nested-screenshot.sh [png]` falam com o
  Shell aninhado pelo endereço salvo em `~/.local/state/aerotask/nested-bus`.
  No escopo do Eval existem `Main`, `global`, `Shell`, `Meta`, mas NÃO `Clutter` nem `St`
  (para criar um ator: `new (Main.panel._centerBox.constructor)({...})` = St.BoxLayout).
- `./scripts/nested-test.sh [ciclos]`: ativa/desativa N vezes + bloqueio simulado e
  só acusa avisos cuja pilha JS passa pelo `aerotask@` (usa `SHELL_DEBUG=backtrace-warnings`).
- `./scripts/nested-stop.sh`: encerra só o Shell aninhado. NUNCA usar
  `pkill -f 'gnome-shell --devkit'` (o padrão casa com o próprio shell e o mata).
- dconf: cada barramento tem seu `dconf-service` com o banco em memória; por isso a
  cópia e as escritas no banco isolado são feitas DENTRO do barramento aninhado.
- Logs da sessão aninhada: `~/.local/state/aerotask/nested-*.log`.
- `MUTTER_DEBUG_DUMMY_MODE_SPECS` **não existe mais** no Mutter 51 (tutoriais antigos).
- Ruído pré-existente no log (não é culpa do AeroTask): `copyous@boerdereinar.dev` falha
  ao importar `highlight.min.js` e gera `No object to track signals`; `dynamic-calendar…`
  gera `setSourceSurface … Not an object`; `hiragana-clock` gera
  `meta_workspace_get_work_area_for_monitor` CRITICAL; Luma Dock gera
  `LumaBackground … needs an allocation`; milhares de `Overwriting existing binding of keysym`.

### Farol: relógio + painel na barra do macOS (projeto 2)
- **Nome (2026-11-16, pedido do usuário)**: o relógio + painel e as formas de vidro se chamam **Farol**
  (`lib/farol/`, `Farol`, `FarolSurface`, `AeroTaskFarol*`, CSS `aerotask-farol-*`, chaves `farol-*`).
  O usuário quer o projeto com identidade própria: NÃO citar o projeto que inspirou o visual
  (nem em código, comentários, textos, README ou commits novos).
- **ATUAL (2026-11-11, decisão final do usuário)**: menus da barra E relógio abrem o
  POP-UP padrão do GNOME (balão, `AeroTaskMenu`; o relógio usa `alignment 1.0`), com o desfoque
  do Blur my Shell. `farol-menus` agora é `false` por padrão (código da forma ainda existe
  como opção). A forma de vidro (`FarolSurface`) continua só nos ALERTAS. Abaixo, histórico.
- **Integração com o Blur my Shell nos pop-ups**: o BMS escreve na caixa do menu
  (`set_style`) um `border-radius` igual ao do vidro dele (`menu-corner-radius` 20) e pinta o
  fundo pela classe (`rgba(30,30,33,.5) !important`). `AeroTaskMenu._applyAppearance` NÃO toca
  no estilo de caixas com `bms-popup-blurred` (antes apagava o raio e cobria o vidro).
  Sem sombra e sem a margem do WhiteSur (`.popup-menu-content` margin 4/12/17px) — viravam
  uma "moldura" escura. `-boxpointer-gap: 0` (encostado na barra).
- Margem dos pop-ups = a do centro de controle (medida: caixa `.quick-settings` com margin
  8/12/17/12 → 8 px abaixo da barra, 12 px da borda): `.aerotask-menu-content { margin: 8px 12px 0 12px }`.
- Pop-up do relógio no canto direito: `boxPointer.setSourceAlignment(1.0)` (o balão mirava o
  CENTRO do botão). Perto da borda o `_reposition` puxa o balão de volta até a "mira" (borda
  direita do CONTEÚDO do relógio, 3 px antes da tela): `translation_x = borda − mira`,
  aplicado em `menu.afterOpen` (o `open-state-changed` vem ANTES de `boxPointer.open()`, que
  faz `ease({translation_x: 0})`).
- Bateria MONOCROMÁTICA (pedido do usuário): raio recortado no preenchimento.
- **Layout decidido pelo usuário (2026-11-11)**: NADA no centro da barra. **Barra preta
  sólida** (chave `black-bar` — SUBSTITUÍDA por `panel-style` em 2026-11-23; `PanelLayout` acrescenta só a sua declaração
  ao `Main.panel.style` e a tira no destroy). Relógio do AeroTask no CANTO DIREITO (último
  item de `_rightBox`, `addToStatusArea('aerotask-menu-clock')`, peso normal). **Clique**
  faz a forma PRETA do Farol sair de baixo do relógio (`farolShape.js`: chrome desenhado
  com Cairo — corpo, cantos 28 px, ombros côncavos na borda de baixo da barra —, mola,
  borda direita presa ao relógio, cresce para baixo/esquerda). Cabeçalho na altura da
  barra: abas à esquerda + cópia da data/hora no mesmo lugar do relógio. Esc/clique
  fora: `GrabHelper` do Shell (`ui/grabHelper.js`, `grab({actor, onUngrab})`). Alertas
  (Fase 2) saem do mesmo lugar, mesma forma. Sem hover.
- **Visual atualizado (2026-11-11, pedido do usuário)**: barra = preto FUMÊ (`black-bar-opacity`,
  padrão 85%) para o desfoque do Blur my Shell aparecer; forma do relógio E menus da barra
  (`farol-menus`) saem da barra como vidro fumê. Peça comum: `lib/farol/surface.js`
  (`FarolSurface`): desfoque ESTÁTICO (cópia do papel de parede via
  `Background.BackgroundManager` + `Shell.BlurEffect` radius 60·escala, brilho 0,6 — igual ao
  BMS do painel), recortado por máscara GLSL (`shapeMask.js`, `Clutter.ShaderEffect` +
  `vfunc_get_static_snippet`), tinta por cima (Cairo), faixa da barra NÃO pintada. Cor:
  `barLook.js` (preto fumê ou cor do tema do painel com a barra preta desligada).
- Desfoque `BACKGROUND` não pode ser recortado por outro efeito (o recorte desenha num
  FBO sem "fundo"): por isso o desfoque é de uma cópia do papel de parede.
- Área do desfoque: `vfunc_get_paint_volume` = `volume.set_from_allocation(this)` (sem
  `clip_to_allocation`). Altura 0 → esconder (senão `cogl_framebuffer_set_viewport` CRITICAL).
- **Blur my Shell 78 desfoca todo popup cuja caixa (`_delegate.box`) tem `popup-menu-content`**
  (classe `bms-popup-blurred`) e desenha o vidro dele por cima. Opt-out: tirar
  `popup-menu-content` da caixa no CONSTRUTOR do menu (o BMS decide no `child-added` do
  uiGroup). Os submenus em cascata continuam com a classe (o BMS desfoca). Opt-in oficial
  do BMS para outras extensões: classe `bms-popup-blur-target`.
- O BMS reescreve `Main.panel.style` (tira o `;` final): remover a nossa regra por regex.
- `get_transformed_position()` de ator sem alocação devolve NaN; menu aberto antes do título
  ter alocação faz o BoxPointer alocar NaN → `AeroTaskMenu.open` recusa sem `has_allocation()`.
- **Fase 2a concluída (2026-11-11)**: `alerts.js` (AlertPresenter: FarolSurface que sai do
  relógio; reaproveita `BarLevel` de `ui/barLevel.js`, com `overdrive` acima de 100%),
  `services/osdOverride.js` (InjectionManager em `Main.osdWindowManager.show/showAll/showOne`;
  ícones `audio-volume*`, `display-brightness*`, `keyboard-brightness*`; o resto e tela
  cheia/painel aberto → OSD original), `services/power.js` (UPower DisplayDevice +
  `org.freedesktop.UPower.PowerProfiles`, XML via `loadInterfaceXML` do Shell),
  `batteryIcon.js` (Cairo; esconde `quickSettings._system`; subtítulo no `powerToggle`),
  `services/weather.js` (GWeather.Info próprio; `get_conditions()` ou `get_sky()` já vêm em
  pt-BR; ícone `get_symbolic_icon_name()` com dia/noite; cache em `weather-cache`).
- Âncora de alertas: medir o relógio NA HORA (`notify::allocation` do botão não dispara
  quando só o contêiner anda).
- No Eval, `imports.gi.Gio` existe (útil para simular OSD: `Main.osdWindowManager.showAll(
  new (imports.gi.Gio.ThemedIcon)({name:'audio-volume-medium-symbolic'}), null, 0.5, 1)`).
- O notebook do usuário fica na tomada com carga completa (UPower State 4): bateria verde
  com raio é o esperado.
- NÃO usar `trackFullscreen` em chrome que fica escondido: o LayoutManager força
  `visible` ao sair da tela cheia.
- `PanelMenu.Button` sem menu (`dontCreateMenu`) desliga o ClickGesture dele: o relógio
  tem o próprio `Clutter.ClickGesture` (recognize_on_press). Padding do botão do painel:
  `get_theme_node().get_length('-natural-hpadding')`.
- Fases 1, 2a e 2b concluídas. **Página Música CANCELADA pelo usuário** (ele usa o
  wavebar-music). 2b = página Notificações (`services/notifications.js` NotificationStore:
  fontes do `Main.messageTray`; `pages/notificationsPage.js`) + pontinho de não vistas no
  relógio (regra do `MessagesIndicator` do GNOME: `Σ source.unseenCount − queueCount`, some no
  Não Perturbe) + banners no CANTO DIREITO (`Main.messageTray.bannerAlignment = END`;
  o painel redefine em `_updatePanel` a cada `sessionMode 'updated'` e o **Just Perfection**
  aplica `notification-banner-position` — padrão 1 = centro — ao ser ativado: reaplicar no
  `updated` e uma vez 3 s depois). Margem direita do banner 12 px (`.message.notification-banner`).
  Fase 3 aprovada pelo usuário em 2026-11-11: 3a (prefs) → 3b (clipboard/bandeja) → 3c (uso de apps).
- **Fase 3a concluída (2026-11-11)**: páginas Relógio e Alertas no prefs. Formato 12/24 h e
  segundos = chaves `clock-format`/`clock-show-seconds` do `org.gnome.desktop.interface`
  (o `GnomeDesktop.WallClock` passa a acordar 1×/s sozinho). Busca de cidade com a base do
  libgweather: `location.next_child(child)` + `get_level() === GWeather.LocationLevel.CITY`
  (4 349 cidades em ~30 ms, nomes já em pt-BR; estado = pai de nível `ADM1`). A última página
  ligada não pode ser desligada. `alert-notifications` removida (banners do GNOME no canto).
  "Tempo de abertura" não se aplica: o relógio abre por clique.
- **Fases 3b e 3c concluídas (2026-11-11)**: Prateleira (`services/clipboard.js`
  ClipboardHistory + `pages/shelfPage.js`), bandeja de arquivos (`tray/tray.js` GTK 4 +
  `services/fileTray.js`), uso de apps (`services/appUsage.js` + `pages/usagePage.js`,
  `app-usage-enabled` falso por padrão; página "usage" entra por último quando ligada).
  Os três serviços vivem na EXTENSÃO. O usuário vai trocar o Copyous pela Prateleira.
  Animações: SÓ o padrão do pop-up (pedido do usuário) — nada de animação nova.
- Área de transferência: `global.display.get_selection()` sinal `owner-changed`
  (tipo `Meta.SelectionType.SELECTION_CLIPBOARD`); ler com `St.Clipboard.get_mimetypes/
  get_text/get_content`. **O GLib.Bytes do callback de `get_content` só vale DENTRO do
  callback** (depois de um await: CRITICAL `g_atomic_ref_count_inc` e lixo) — copiar com
  `GLib.Bytes.new(bytes.toArray())` ali mesmo. Senhas: tipo `x-kde-passwordManagerHint`.
  O GNOME esvazia a área de transferência ao bloquear (`screenShield.js`).
- **Arrastar e soltar no Wayland (Mutter 51)**: `global.backend.get_dnd()` emite
  `dnd-enter`/`dnd-leave` (o `Main.xdndHandler` vira `drag-begin`/`drag-end`), mas
  **NÃO emite `dnd-position-change`** — `handleDragOver` nunca é chamado. Solução: timer
  de 100 ms com `global.get_pointer()` SÓ entre drag-begin e drag-end. O Shell não recebe
  nem entrega arquivos: por isso a bandeja é uma janela GTK.
- GTK 4: arrastar um `Gdk.FileList` oferece primeiro `application/vnd.portal.filetransfer`
  (sem portal, o Nautilus recusa: "Could not convert data…"). Oferecer só
  `Gdk.ContentProvider.new_for_bytes('text/uri-list', …)`. `drag-cancel` vem ANTES de
  `drag-end`.
- Janela Wayland nova: no `window-created` ainda NÃO tem `wm_class`/app_id, e mover cedo é
  desfeito pelo Mutter/gnome-mosaic → esperar o `first-frame` do ator
  (`window.get_compositor_private()` num `laters.add(BEFORE_REDRAW)`), aí `move_frame`,
  `make_above`, `stick`. `window.delete()` fora de evento: usar
  `global.display.get_current_time_roundtrip()` (com 0: "ping … bad serial").
- `Main.wm.removeKeybinding` NÃO apaga `_allowedKeybindings[name]`: deixa o modo `NONE` (0).
- gnome-mosaic gera `Source ID … was not found` (CRITICAL) a cada janela movida — ruído
  dele; o `nested-test.sh` ignora avisos cujo frame #0 é de outra extensão.
- Inatividade: `global.backend.get_core_idle_monitor()` → `add_idle_watch(ms, cb)` (repete)
  e `add_user_active_watch(cb)` (uma vez só); `remove_watch(id)`.
- Miniatura sem travar: `GdkPixbuf.Pixbuf.new_from_stream_at_scale_async` +
  `St.ImageContent.new_with_preferred_size` + `set_bytes(coglContext, pixbuf.read_pixel_bytes(),
  Cogl.PixelFormat.RGBA_8888|RGB_888, w, h, rowstride)` (como `ui/screenshot.js`).
- Em `St.Widget` com `Clutter.BinLayout`, o filho fica CENTRALIZADO mesmo com
  `x_align: START`: para barra de progresso use `St.BoxLayout`.
- `Intl.RelativeTimeFormat(undefined, {numeric: 'auto'})` já sai em pt-BR ("há 5 minutos").
- **Sessão aninhada usa o MESMO `$HOME`**: testes gravam em `~/.local/share/aerotask/`
  (clipboard.json, usage.json, tray.json…) — apagar depois de testar (com o aninhado parado).
- Arrastar com o mouse virtual: mandar os movimentos de DENTRO do Shell
  (`GLib.timeout_add` de 30 ms percorrendo um caminho de passos pequenos); saltos grandes via
  vários Evals não iniciam o arraste do GTK. O ponteiro do aninhado parado em (0,0) "passa"
  sobre o logo e troca o menu aberto para o menu do sistema.
- **Missão 1 (2026-11-14)**: alertas (brilho, bateria, Caps Lock, Bluetooth, rede, foco,
  eventos) agora usam o POP-UP PADRÃO (um `AeroTaskMenu` anclado no relógio, alinhamento 1.0,
  `clock.alignToEdge(menu)`), aberto SEM o menuManager (sem grab: não prende teclado/mouse).
  A forma de vidro saiu dos alertas (`FarolSurface` só resta na opção `farol-menus`).
  Desligar `menu._onKeyPress` (o PopupMenu liga Espaço/Enter/↓ no ator de origem = relógio).
  Abrir no meio da animação de fechar interrompe o `menu-closed` → zerar `_closing` no `_open`.
  Nível substituindo mensagem: fechar sem animação e reabrir (o Blur my Shell mede o desfoque
  ao abrir; trocar o conteúdo aberto deixa uma "sobra" desfocada).
- **Missão 3 (2026-11-14)**: HUD de volume no centro (`lib/volumeHud.js`): escuta o mixer
  (`getMixerControl()` de `ui/status/volume.js`; `default-sink-changed`/`state-changed`; na saída
  padrão `notify::volume`/`notify::is-muted`; `push_volume()`/`change_is_muted()` para testar —
  CUIDADO: a sessão aninhada mexe no áudio REAL, sempre devolver o valor). Teclas no máximo/mínimo
  não mudam o mixer: vêm pelo OSD. Animação = a do BoxPointer (`POPUP_ANIMATION_TIME` 150 ms,
  escala 0,96 + fade); some após 1,5 s (`HIDE_TIMEOUT` do OSD). Chaves: `alert-volume` (= HUD
  ligado) e `volume-hud-show-percentage`.
- `lib/osdOverride.js` é o ÚNICO remendo em `Main.osdWindowManager.show/showAll/showOne`
  (vive na extensão; `setHandler(kind, fn)`): 'volume' → HUD; 'brightness'/'keyboard' → alertas
  do relógio (registra/desregistra no Farol). Dois remendos no mesmo método desfeitos em ordem
  diferente deixam um wrapper "órfão" — visto quando a extensão ANTIGA (luma) e a nova rodaram
  juntas na sessão aninhada (o dconf copiado ainda tem a antiga ativa: desativá-la no teste).
- **Missão 4 (2026-11-14)**: barra flutuante (`lib/floatingPanel.js`, chave `floating-panel`):
  `padding` no `Main.layoutManager.panelBox` (struts acompanham; muda UMA vez por troca) +
  máscara GLSL de retângulo arredondado no panelBox (recorta barra E desfoque do BMS; o BMS
  reescreve o `border-radius` da barra). Transição visual com `Clutter.Timeline` (máscara +
  `translation_y`/`scale_x` da barra, pivô no centro de cima), 150 ms; encostada e parada =
  sem máscara. Encosta se há janela NORMAL visível no monitor primário, área atual, com
  `maximized_vertically` (meia tela também). Sinais: `global.window_manager` size-changed/
  minimize/unminimize/map/destroy/switch-workspace, `active-workspace-changed`, `restacked`,
  overview — agrupados num `laters` BEFORE_REDRAW.
- **Correção (2026-11-15)**: a margem da barra flutuante saiu do `padding` do panelBox para
  `margin` no CSS do `Main.panel` (St zera `margin_top` do ator a cada mudança de estilo). O BMS
  põe o grupo do desfoque DENTRO do panelBox e supõe que ele fica em (0, 0); com padding o
  grupo andava junto → desfoque deslocado 6 px para baixo/8 px à direita (faixa clara no topo).
  `Main.panel.style` é dividido (barra preta, margem, raio do BMS): `lib/panelStyle.js`. Nunca
  tirar o `;` final do resto — o BMS acha a regra dele por texto exato e a DUPLICA.
  `get_allocation_box()` de ator esperando layout força o layout do palco (no `enable()` gerou
  CRITICAL no HUD de volume fora do palco): checar `has_allocation()` antes.
  **O GNOME sobrescreve `Main.panel.style` INTEIRO** (`ui/overview.js`): no login
  (`'transition-duration: 0ms;'` → `null`) e a cada vez que a Visão Geral fecha (`null`). Quem
  põe declaração ali vigia `notify::style` e repõe (`watchPanelStyle` em `lib/panelStyle.js`).
  `Main.overview.show()/hide()` via Eval no aninhado NÃO reproduziu: simular com `Main.panel.style = null`.
- **Manter Tela Ligada (2026-11-15)**: `lib/keepAwake.js` — `KeepAwake` (serviço, vive na EXTENSÃO,
  sobrevive ao bloqueio) chama `org.gnome.SessionManager.Inhibit(app_id, 0, motivo, 8)` (8 = IDLE;
  a flag 4 SUSPEND bloquearia até fechar a tampa) e `Uninhibit(cookie)`; laço `_sync` evita
  inibidor "perdido" com cliques rápidos. `KeepAwakeIndicator` = `SystemIndicator` + `QuickToggle`
  via `quickSettings.addExternalIndicator()`. HUD no centro (chave `alert-keep-awake`) com o
  `CenterHud` (`lib/centerHud.js`, também usado pelo HUD de volume). Ícones próprios
  `icons/keep-awake{,-off}-symbolic.svg`. A sessão aninhada NÃO tem gnome-session: testar com
  `dev/test-apps/fake-session-manager.js` no barramento dela. Bloqueio REAL (`screenShield.lock`) no
  aninhado trava o Eval (pede senha): usar `pushMode('unlock-dialog')` dentro de UM Eval assíncrono
  (a devtools é desativada no bloqueio e o Eval para de responder até o fim).
- **HUD único no centro (2026-11-15, pedido do usuário: "tudo padronizado")**: `lib/osdHud.js`
  (`OsdHud`, substitui o `volumeHud.js`) mostra TODOS os avisos no mesmo HUD/tamanho (caixa
  fixa, conteúdo centralizado): volume (mixer), brilho da tela e luz do teclado (o GNOME 51 chama
  `osdWindowManager.show` em QUALQUER mudança de brilho — teclas e o controle das Configurações
  Rápidas, `brightnessManager._sync` → `_showOSD`), Caps Lock (keymap `state-changed`; sem
  barra/porcentagem — pedido do usuário), Manter Tela Ligada e qualquer outro OSD (kind 'other'
  no `osdOverride.js`, inclusive sem nível). Os alertas de NÍVEL saíram do relógio
  (`AlertPresenter.showLevel` removido; Caps Lock saiu do `systemAlerts.js`). Chave
  `osd-show-percentage` removida; `volume-hud-show-percentage` vale para volume e brilho.
  Ícones próprios `icons/caps-lock{,-on}-symbolic.svg`. Preferências › Alertas › "Centro da Tela".
- **Botões das Configurações Rápidas no HUD (2026-11-15)**: `lib/quickSettingsHud.js` vigia a
  grade `Main.panel.statusArea.quickSettings.menu._grid` (`child-added/removed`) e todo
  `QuickToggle`/`QuickMenuToggle` (inclusive de outras extensões, ex.: Mosaic). Só mostra mudança
  ARMADA por uso (`clicked` ou `menu 'activate'`, 3 s): toggle_mode inverte `checked` ANTES do
  `clicked`, por isso a conferência é adiada 120 ms. Estado = subtítulo novo (QuickMenuToggle,
  ex.: Modo de energia → "Desempenho") ou "Ativado"/"Desativado". Teclado: nível do submenu
  (`_sliderItem`/`_discreteItem` `notify::value`, só com o submenu aberto). Formato único do HUD:
  ícone + nome (negrito) + estado (`detail`); Caps Lock também. Chave `alert-quick-settings`
  (substitui `alert-keep-awake`). **St não aceita margem negativa**: `margin-top: -12px` num
  StLabel deu altura preferida 2³² (a caixa "estourou").
  CUIDADO nos testes: Wi-Fi, Bluetooth e Modo de energia usam o barramento de SISTEMA real
  (desconectaria a rede do usuário) — testar com um `QuickMenuToggle` falso
  (`Object.getPrototypeOf(PowerProfilesToggle)`) adicionado com `menu.addItem()`.
- **Centro de controle no estilo do macOS (2026-11-16)**: `lib/controlCenter/` (chave
  `macos-control-center`). Troca SÓ o layout da grade `quickSettings.menu._grid` por uma
  SUBCLASSE do `QuickSettingsLayout` do GNOME (classe pega em tempo de execução por
  `grid.layout_manager.constructor`, registrada 1×; herda espaçamento e o `column-span`). Os botões
  continuam filhos diretos da grade: o submenu é preso por `BindConstraint` à posição do botão
  RELATIVA AO PAI — reparentar quebraria os submenus. Com submenu aberto, o que está abaixo desce
  a altura do overlay (por coluna). Ao trocar o layout, as metas (column-span) se perdem: copiar
  do antigo para o novo e de volta no revert. Fundos dos blocos/títulos/"Tocando agora" são filhos
  da grade com `_aeroCcRole`; fundos mantidos por baixo (`set_child_below_sibling(bg, null)`) a
  cada `child-added`. **Fundo dos botões em estilo EM LINHA**: o tema/St deu prioridade a regras
  do tema mesmo contra nossas regras com `!important` (só 4 classes + !important venceu num teste);
  inline sempre vence (aceita `inherit` e `-st-accent-color`). **`St.DrawingArea` (a barra do
  slider) NÃO desenha filhos**: ícone "dentro" da barra = caixa `BinLayout` [barra + camada
  `BoxLayout` com o botão à esquerda] no lugar da barra dentro do `sliderBin`; o `x_align` de
  filho no BinLayout foi ignorado. MPRIS próprio (`media.js`): o `MprisSource` do Shell não tem
  destroy. Testes: `dev/test-apps/mpris-test.js` (player falso). CSS da barra:
  `-barlevel-height`, `-barlevel-(active-)background-color`, `-slider-handle-radius`, `color`.
- **Largura FIXA do centro de controle (2026-11-16)**: `CONTROL_CENTER_WIDTH = 416` (px lógicos ×
  `scale_factor`) em `lib/controlCenter/layout.js`. Antes a largura era a maior largura NATURAL
  dos itens — a natural de um St.Label é a do texto inteiro (as reticências só agem quando falta
  espaço) → título longo no "Tocando agora" alargava o painel. Submenus herdam a largura (overlay
  preso à grade). Teste: `mpris-test.js [nome] [--longo]` (dois players = dois nomes).
- **Pílula "Caps Lock ativada" (2026-11-16)**: NÃO é do GNOME — vem do **OpenLogi** (pacote
  `openlogi`, app Logitech HID++; `openlogi-overlay`, textos embutidos no binário Rust, por isso
  não aparecem em .mo). Desligada na origem: `~/.config/openlogi/config.toml`
  `[app_settings] lock_key_notifications = false` (cópia em `config.toml.antes-caps-lock`;
  serviço `systemctl --user restart openlogi-agent`). O Shell 51 não tem aviso próprio de Caps
  Lock (só chama `osdWindowManager.show*` para volume, brilho, janela e `ShowOSD` do D-Bus).
  `gresource list /usr/lib64/gnome-shell/libshell-51.so` FUNCIONA (no `/usr/bin/gnome-shell` não).
- **Ícones nos itens dos menus (2026-11-16)**: nó com `iconName` (ou `icon` = Gio.Icon). 
  `lib/menuIcons.js` resolve: `icons/menu/<nome>-symbolic.svg` próprio → simbólico do tema
  (`St.IconTheme().lookup_icon`) → nenhum; cache limpo no `disable()`. `COMMAND_ICONS` = ícone de
  cada comando dos menus padrão (`_cmd` usa). Alinhamento POR GRUPO no `fillMenu` (lib/popup.js):
  grupo = trecho entre separadores/títulos; se algum item tem ícone, os sem ícone ganham um
  espaçador (`.aerotask-menu-item-icon-space`, 16 px). Ícones próprios gerados por
  `scripts/make-menu-icons.py` (35, contorno 1,5 px). **St recolore -symbolic.svg SÓ pelo FILL**
  (`rect,path,ellipse,circle,polygon { fill: … !important }` embutido no libst): traço vira forma
  preenchida (cápsulas; anéis com `fill-rule="evenodd"`); arcos das pontas com sweep-flag 0
  (com 1 a ponta curva para dentro e "come" segmentos curtos). Vitral-icons NÃO tem simbólicos
  (herda do Adwaita: traço ~2 px, vários preenchidos → destoam; por isso a família própria).
  Renderizar SVG para conferir: GJS `GdkPixbuf.Pixbuf.new_from_file_at_size` (não há rsvg-convert).
- **Página Clima + bateria com número (2026-11-17)**: `pages/weatherPage.js` (aba "Clima" em
  `farol-pages`, depois do Calendário; some com `weather-enabled` desligado; clicar no resumo do
  tempo no topo do pop-up abre a página). Chaves `weather-show-hourly`, `weather-show-days`,
  `weather-forecast-days` (2–9). `GWeather.Info.get_forecast_list()` (MET Norway): de hora em hora
  nos ~3 primeiros dias, depois de 6 em 6 h até ~10 dias, começando na hora atual;
  `get_value_temp_min/max` devolvem **false** → mín./máx. calculadas juntando as previsões do dia
  (`readForecast` em `services/weather.js`; vai junto no `weather-cache`). `%A` do GLib em pt-BR dá
  "quarta" (sem "-feira"). Bateria: corpo maciço (parte vazia a 38%) com o número VAZADO
  (`Cairo.Operator.CLEAR` + `PangoCairo.layout_path`, fonte do tema em negrito, `tnum`); "100"+raio
  encolhe para caber. `battery-show-percentage` agora = número dentro (padrão true).
- **Teste aninhado e dados**: o aninhado usa o MESMO `$HOME` → uma extensão nova com migração de
  pasta de dados (`storage.js`) MOVE a pasta real na hora do teste, enquanto a versão antiga
  ainda roda na sessão real e recria a pasta antiga. Na troca para AeroTask: juntar depois do
  `install.sh` (o `clipboard.json` mais novo estava na pasta antiga).
- **Espaço igual entre os ícones de status (2026-11-17)**: o gnome-mosaic cria o ícone do
  indicador VAZIO e visível (só o esconde no 1º `set_active`) → largura 0, mas margens (4+4 px)
  + `spacing` da caixa = buraco de ~12 px. `lib/indicatorSpacing.js` esconde todo `St.Icon`
  visível sem `gicon`/`icon_name` nas caixas `panel-status-indicators-box` de
  `quickSettings._indicators` e mostra de novo quando ganha imagem. A CAIXA do indicador volta a
  aparecer depois do login sem passar pelo `_syncIndicatorsVisible` (provável `show-on-set-parent`
  numa reordenação): por isso vigiamos também o `notify::visible` da caixa. Tema padrão:
  `#panel .panel-button .system-status-icon { margin: 0 4px }` → bateria com `padding: 0 4px`.
  Medido: 12 px entre todos os ícones.
- **Ícones de status no estilo do macOS (2026-11-17)**: `lib/statusBar/` (chaves
  `status-control-center-button`, `status-wifi-bluetooth-menus`, `status-show-volume` = false;
  `status-classic-layout` = false desliga as três de uma vez — "layout antigo" pedido pelo usuário;
  no prefs as três ficam cinza e guardam o valor). O espaçamento de 12 px vale nos dois layouts.
  Ordem na `_rightBox`: [quickSettings][Bluetooth][Wi-Fi][centro de controle][relógio]
  (`_insertIndex`: logo depois do `quickSettings.container`). **Centro de controle**: botão sem menu
  que faz `qs.menu.toggle()`; `qs.menu.sourceActor`/`focusActor` apontam para ele (o
  `PopupMenu.open` posiciona o BoxPointer pelo `sourceActor` e o `_findMenuForSource` do
  menuManager troca de menu ao passar o mouse pelo `sourceActor`) e voltam no destroy; o
  PanelMenu.Button acende o `qs` (`:active`) → apagar lá no `open-state-changed`. **Wi-Fi**: lista =
  `wirelessToggle._createDeviceMenuItem(device)` (NMWirelessDeviceItem do GNOME, cópia nossa:
  conecta, pede senha, ordena), `single_device_mode` com 1 placa; ícone/visível ligados ao
  `NMWirelessToggle`; alternar = `toggle.activate()`; busca `request_scan_async` (promisificado
  pelo network.js) a cada 15 s só com o pop-up aberto, fim = `last_scan` mudou. **Bluetooth**:
  `qs._bluetooth._client` (BtClient: `getDevices()`, `toggleDevice()`, `toggleActive()`, sinais
  `devices-changed`/`device-removed`); o indicador do GNOME só aparece com aparelho conectado → o
  nosso segue o BOTÃO do GNOME (visível = adaptador existe). Na sessão aninhada o rfkill não existe
  (`available` null): forçar `visible` para testar. NUNCA clicar em rede/aparelho/interruptor nos
  testes (NetworkManager e BlueZ são os REAIS). Ícones do GNOME escondidos por `VisibilityGuard`
  (re-esconde no `notify::visible`; ao soltar, `_syncIndicatorsVisible()`/`network._updateIcon()`
  recalculam). Espaçamento: classe `aerotask-status-button` (qs, nossos botões, bandeja):
  `-natural-hpadding: 2px` + ícone `margin: 0 4px` → 12 px entre ícones, no mesmo botão ou não.
  Conteúdo dos pop-ups montado no construtor: montado na 1ª abertura, o Blur my Shell media o
  desfoque menor que o menu (ele refaz no `notify::size` num later IDLE, mas a 1ª medida saía
  errada). `PopupSwitchMenuItem.activate` fecha o menu → `SwitchHeaderItem` sem `super.activate`.
- **Pop-up da bateria (2026-11-18)**: `lib/statusBar/batteryButton.js` (chave `status-battery-menu`,
  desligada pelo layout clássico). O ÍCONE continua sendo o `BatteryIndicator` (`lib/farol/batteryIcon.js`):
  `setContainer(botão)` o move para o botão próprio (1º da ordem: bateria, Bluetooth, Wi-Fi…) e
  `setContainer(null)` o devolve ao menu de status. Terminar a animação (`finishTransition`) antes de
  mudar o ator de pai (senão "Timelines with detached actors"). Na tomada = `OnBattery` do objeto raiz
  do UPower (XML escrito no código; o Shell não traz): com limite de carga a bateria fica `State 2`
  (descarregando ~0,2 W) e o `TimeToEmpty` vira "321 h". Modos: `PowerService.profiles/activeProfile/
  setProfile` (nomes do macOS: Pouca Energia/Automático/Alto Desempenho). "Apps Usando Muita Energia" =
  CPU por app pelo `/proc/<pid>/stat` (utime+stime, 100 tiques/s) somando os FILHOS
  (`lib/statusBar/energyUsage.js`); fotos só com o pop-up aberto (+1 ao passar o ponteiro); processo novo
  entre fotos conta inteiro. Teste: app GTK que cria filho com `DO_NOT_REAP_CHILD` (sem essa flag o
  `GLib.spawn_async` faz duplo fork e o filho vira filho do systemd).
- **Sombra do centro de controle**: vinha do TEMA (Brisa: `.popup-menu-content { box-shadow }`);
  neutralizada só em `.popup-menu-content.quick-settings`.
- **Bateria sumindo no login (causa)**: `_setupIndicators` (panel.js:336) cria `qs._system` e só
  o põe na barra na linha 377; no meio insere outros indicadores → nosso `child-added` via
  `_system` sem pai → `box is null` e o sinal já desconectado (nunca mais tentava). Agora espera
  `_system.get_parent()`. Ícone fixo com estado neutro; só some se UPower diz "sem bateria" E o
  chassi (hostnamed `Chassis`, aqui "laptop") não é portátil; proxy do UPower com nova tentativa
  (2 s → 30 s) e `notify::g-name-owner`.
- **Aninhado sem quadros**: se a janela do mutter-devkit fica escondida, NENHUMA animação avança
  (transição "tocando" com elapsed 0, inclusive `Main.panel.ease`). Para capturas, desligar
  `org.gnome.desktop.interface enable-animations` DENTRO do aninhado (banco isolado).
- **Estilo da barra (2026-11-23)**: `lib/panelLook.js` (`PanelLook`), chave `panel-style` = `gnome`
  (padrão, pedido do usuário) | `black` (#000 opaco) | `glass` (+ `glass-blur-radius`, `glass-opacity`);
  substituiu `black-bar`/`black-bar-opacity` (removidas sem migração: 1.0.0 não publicado). `BarLook`
  usa `panelTint()`. Em black/glass o `BmsGuard` neutraliza o Blur my Shell SEM tocar no schema dele:
  esconde o GRUPO `bms-panel-backgroundgroup` (o BMS só mostra/esconde o filho `background`, então não
  há briga), tira as classes `transparent/light/dark/contrasted/gradient-panel(-reverse)` da barra e
  `panel-light-text` do panelBox a cada `notify::style-class` e devolve tudo no destroy (testado: volta
  `dark-panel` e o grupo). Fundo nosso = `background-color: rgba(…)` em linha (vence as classes);
  texto branco por `#panel.aerotask-panel-{black,glass} .panel-button`. Vidro = cópia do papel de
  parede do monitor (BackgroundManager) + `Shell.BlurEffect` (GNOME 51: só `radius`/`brightness`/`mode`)
  + `Clutter.DesaturateEffect` 0,2, `set_clip` no retângulo da barra (receita do BMS estático), dentro
  de um ator 0×0 no índice 0 do panelBox. O widget nasce ESCONDIDO: sem recorte ele cobriria a tela
  toda (o panelBox só recorta com a barra flutuante). Posicionar: later BEFORE_REDRAW; se a barra
  ainda espera layout, esperar o `after-paint` do palco (um later criado dentro de outro roda na MESMA
  rodada, antes do layout; e o `notify::allocation` não vem se o tamanho final não muda). Na sessão
  aninhada sem quadros o 1º posicionamento só acontece quando algo é desenhado.
- **Vidro = material da Orla Dock (2026-11-23, pedido do usuário)**: `lib/glass.js` (constantes `GLASS_*` no topo +
  `GlassEffect`: `Shell.BlurEffect` modo ACTOR cujo resultado vai para um `Clutter.LayerNode` com
  `Cogl.Pipeline` + GLSL — refração/dispersão, adaptação ao brilho, saturação 1,2, cor `#16202a` em modo
  "cor", reflexo, granulado; receita copiada da Orla do usuário: `orla-dock@viniciusbispo19/lib/blur.js` e
  `glassMath.js`, valores do dconf dele: blur 8, tom 0,2, adapt 0,6, vibrancy 1,2, tint 0,10, refraction 1,
  dispersion 0,7, sheen 0,5, grain 0,2; brilho do blur 1,0; raio SEM multiplicar pela escala, como na Orla).
  Montagem igual ao vidro estático da Orla: painel do tamanho da barra (`clip_to_allocation`, efeito nele) com o
  papel de parede do monitor inteiro dentro, deslocado. Fundo da barra no Vidro = `rgba(0,0,0,0)` em linha (nada
  de camada escura) + `box-shadow: inset 0 -1px 0 rgba(255,255,255,.14)` (borda clara SÓ embaixo; inset não muda
  o tamanho da barra). Sem o relevo de borda (glow) do shader: numa barra ele acenderia em cima e nas laterais.
  Texto: `text-shadow`/`icon-shadow` 0 1px 2px preto 35% no `#panel.aerotask-panel-glass .panel-button`.
  `glass-blur-radius` 2–60 (padrão 8), `glass-opacity` 0–60 (padrão 10; agora = força da COR, não escurece).
  Os valores 15/15 que o usuário tinha foram resetados (pedido: mesmos valores da Orla).
  **Captura no aninhado logo após subir** (palco 0×0) derruba o Shell aninhado com SIGSEGV em
  `write_screenshot_thread` (bug do GNOME, não nosso): esperar `global.stage.width > 0` antes de capturar.
- **Estilo Transparente = PADRÃO (2026-11-24, pedido do usuário)**: `panel-style` `'transparent'` (1º da lista):
  `background-color: rgba(0,0,0,0)` em linha + `BmsGuard` (absoluto, como Preto/Vidro). Texto branco com
  `text-shadow`/`icon-shadow` 0 1px 3px preto 50%; sobre papel de parede CLARO o texto fica ESCURO como no macOS:
  `lib/wallpaperTone.js` (`WallpaperTone`: imagem de `picture-uri`/`-dark` reduzida a 128 px de largura pelo
  `GdkPixbuf.Pixbuf.new_from_stream_at_scale_async`, brilho Rec. 709 da faixa de cima = 8% da altura, limite 0,6;
  `picture-options 'none'` → cor primária/média do degradê; `.xml` → branco) → classe `aerotask-panel-on-light`
  (CSS: preto 85% + brilho claro sutil). Bateria e bandeja seguem a cor do texto. Testado: fundo `#f2f2f4` → escuro;
  `curvaturingster-l.jxl` → branco. A escolha do usuário continua `glass` (definida explicitamente).
- **Cor do texto da barra = BRANCO FIXO (2026-12-06, pedido explícito do usuário: sem cor automática/adaptativa)**: causa do
  texto preto = a detecção automática do estilo Transparente (`wallpaperTone.js`, REMOVIDO) achou "claro" o papel de parede novo
  (`~/.config/background`, céu claro + montanhas escuras, média 0,63 > 0,6). Nenhuma outra extensão interfere
  (`scripts/panel-color-test.sh` confere TODO rótulo/ícone simbólico da barra, desligando cada extensão e recarregando o tema).
  Agora: `PANEL_FOREGROUND = '#ffffff'` em `lib/panelLook.js` = ÚNICO lugar do valor, em linha no `Main.panel` (declaração no
  `panelStyle`, devolvida pelo `watchPanelStyle` se o GNOME apagar) em TODOS os estilos, inclusive gnome; classe
  `aerotask-panel-fg` (devolvida 1× em `notify::style-class` se alguém tirar) + CSS `#panel.aerotask-panel-fg .panel-button
  {color: inherit !important}` (estados, `.system-status-icon`, `.clock`). Chave `panel-text-color` removida. Limite conhecido:
  `color:` em linha posto por outra extensão no PRÓPRIO botão dela vence (ex.: indicadores coloridos de propósito).
  Sessão do usuário só pega mudanças após logout/login (Wayland): conferir `ps -o lstart= -C gnome-shell` × hora do install.
- **Estilos da barra (2026-12-07, pedido do usuário)**: `panel-style` = transparent | gnome | glass | liquid | blur
  (Preto absoluto REMOVIDO; `migratePanelStyle` em `lib/panelLook.js`, chamada no `enable()`: o GSettings já descarta
  "black" ao ler — `get_user_value` vem null, testado — então sem escolha válida faz `reset`; escolha válida intacta).
  `BlurBackground` (antes GlassBackground) serve os 3 com `BACKDROPS`: glass = `GlassEffect(GLASS_MATERIAL)`, liquid =
  `GlassEffect(LIQUID_MATERIAL)` (saturação 1,5, adapt 0,3, sheen 1, dispersão 1; `LIQUID_BORDER` = brilho inset no topo),
  blur = `Shell.BlurEffect` puro + fundo em linha rgba(28,28,30, blur-opacity). Chaves `liquid-blur-radius` (24),
  `liquid-tint` (8), `blur-radius` (20), `blur-opacity` (35). Desfoque estático do papel de parede (só redesenha ao
  mudar a barra). Prefs: linhas de cada estilo visíveis só nele. **Aero Blur: a barra é SEMPRE do AeroTask** —
  `aero-blur-skip` no `Main.panel` em TODOS os estilos (devolvido se alguém tirar); acabou o "Vidro cede ao Aero Blur".
  Teste de convivência do Aero Blur (`tests/shell/…/siblings.js`) confere os 5 estilos.
- **Troca de mês fluida no calendário (2026-11-26)**: `lib/farol/pages/calendarMotion.js` (`CalendarMotion`). O
  `Calendar` do GNOME 51 (`ui/calendar.js`) troca o mês em `_rebuildCalendar()`, que DESTRÓI os filhos a partir de
  `_firstDayIndex` (42 dias; SEMPRE 6 semanas → altura fixa, conferido em 24 meses: 313 px) e cria outros. Enquanto
  emprestado, trocamos `_rebuildCalendar` SÓ na instância (`delete` ao devolver volta ao protótipo): antes do
  original, os dias antigos vão para um grupo FANTASMA (camada `St.Widget` com classe `calendar` + estilo neutro em
  linha — o tema usa `.calendar .calendar-day` / `.calendar .calendar-month-header .calendar-month-label`) na posição
  da propriedade `allocation` (NÃO `has_allocation()`/`get_allocation_box()`: o GNOME troca o texto do título ANTES
  de recriar os dias e o calendário fica "esperando layout"). Uma animação só no grupo (sai para o lado oposto à
  seta, fade) + dias novos entrando (`translation_x`/`opacity`, 280 ms, EASE_OUT_CUBIC); título em crossfade.
  Dia fantasma: `reactive=false` + tirar `:insensitive`. Palco `aerotask-farol-calendar-stage` (BinLayout,
  `clip_to_allocation`). Recriação do MESMO mês no meio (agenda avisa "changed" na hora) continua do ponto atual
  (estado por TEMPO, não por sinal `stopped`). Cliques rápidos: 1 fantasma por vez (testado 9 cliques). Painel
  lateral: crossfade 70+80 ms; recarga de eventos durante o fade-out espera. Não existe `paint_to_content` no
  Clutter 51 (nada de "foto" do ator). `St.Settings.get().enable_animations` falso → troca seca.
- `nested-test.sh`: o item da barra flutuante agora compara com a chave `floating-panel` (o usuário a desligou
  em 2026-11-26; antes o teste exigia a máscara sempre).
- No `nested-test.sh` o JS vai por `nested-eval.sh` e as barras invertidas se perdem (`\(` virou `(`):
  evitar regex com barra invertida ali (usar `includes`).
- **Missão 5 (2026-11-15)**: ícones de bandeja nativos. `lib/tray/watcher.js`
  (`org.kde.StatusNotifierWatcher` em `/StatusNotifierWatcher`; registro por NOME → caminho
  `/StatusNotifierItem`, ou por CAMINHO → nome = quem chamou (libayatana); `bus_watch_name`
  tira o ícone quando o programa sai) vive na EXTENSÃO (sobrevive ao bloqueio: ao desbloquear os
  ícones voltam sem re-registro). `lib/tray/trayButton.js` (PanelMenu.Button + AeroTaskMenu; menu =
  `DBusMenuSource.getRootNodes()`; ícone: `-symbolic` do tema via `new St.IconTheme().
  lookup_icon(nome, 16, 0)` = "template"; senão `Clutter.DesaturateEffect` (estilo
  monochrome); IconPixmap ARGB32 big-endian → `St.ImageContent` (é um Gio.Icon) com
  `Cogl.PixelFormat.ARGB_8888`; `ClickGesture.get_button()` diferencia botões; Scroll via
  `Clutter.ScrollController`). `lib/tray/trayIcons.js` põe os botões ANTES do quickSettings.
  Conflito: extensão `appindicatorsupport@rgcjonas.gmail.com` ativa ou ACTIVATING → não
  criamos o watcher (o GNOME muda para ACTIVATING ANTES de chamar o enable() dela: cedemos a
  tempo; `extension-state-changed`). Hoje ela NÃO está instalada no sistema do usuário.
  Teste: `dev/test-apps/sni-test.js` (GJS: SNI + DBusMenu; `--pixmap` para ícone em pixels).
  Na resposta de método com `wrapJSObject`, devolver valores comuns (só os "v" como Variant).
  Limitação do GNOME: a caixa da direita da barra fica limitada a METADE da largura
  (`Panel.vfunc_allocate`); com muitos ícones numa tela estreita, os itens se espremem.
- **Ícones de bandeja monocromáticos de verdade (2026-11-17)**: `DesaturateEffect` deixava ícones
  coloridos escuros ("apagados": Deezer = coração roxo em `IconThemePath`
  `/run/user/1000/app/dev.aunetx.deezer/…/status_icon_0.png`; AB Download Manager = só
  `IconPixmap` 16…128 px). Agora: `lib/tray/templateEffect.js` (ShaderEffect: alfa × cor do texto,
  alfa pré-multiplicado) + `lib/tray/iconShape.js` (JS puro): FORMA (cobertura < 80%) → template;
  LADRILHO de fundo de uma cor (todos os ícones de app do tema **Vitral** têm cobertura 0,85 e fundo
  degradê escuro 32→45) → fundo removido (moda da faixa de fora + amostras a < 0,12 dela), bordinha
  descartada, detalhes de outra cor viram furo, desenho recortado/centralizado → `St.ImageContent`
  branco + template; fundo de várias cores → tons de cinza. Arquivo analisado assíncrono (cache por
  botão). Simular na CPU: GJS importa `file:///…/iconShape.js` (caminho absoluto sem `file://` falha).
- **Movimento das formas de vidro (2026-11-28)**: `lib/farol/motion.js` (`Motion`: canais x/width/height/openness,
  fórmula exata da mola, `Clutter.Timeline` FINITO com a duração calculada na partida; presets `LIVELY`/`CALM`).
  `lib/farol/pageUtils.js`: `showListOr`, `setPseudoClass`. Regra de origem: nada copiado de outros projetos (nem trechos
  curtos); boilerplate de API/XML D-Bus é inevitável.
- **Tamanho único do pop-up do relógio (2026-11-30, pedido do usuário)**: `lib/farol/popupSize.js` (`POPUP_WIDTH` 752 ×
  `POPUP_HEIGHT` 456 = caixa visível; × escala × `text-scaling-factor`, limitado à área de trabalho − 12 px). NENHUMA aba define
  largura/altura própria. `set_size` no conteúdo (a caixa do menu tem o estilo reescrito pelo BMS). Páginas num
  `St.ScrollView` + `St.Viewport` (BinLayout; `St.Widget` puro não é StScrollable), `x/y_expand`; listas com `y_expand` rolam
  sozinhas; a rolagem de fora só se a página não couber. Margens: 10 (content; a direita fica no header/page, para a barra de
  rolagem) + 6 da caixa. Dias do calendário 42 px só em `.aerotask-farol-calendar-stage`. `alignToEdge` usa `allocation` (com
  `has_allocation()` o pop-up abria 3 px fora). `actor.width` sem alocação inclui a margem do CSS. Troca de aba: 200 ms, 24 px.
  `nested-eval.sh` com `--timeout 120` (25 s estourava com a máquina carregada); o item "desativar fecha a bandeja" é intermitente.
- **Monitor do Sistema (2026-12-05, pedido do usuário; código 100% próprio, NÃO copiar o Vitals)**: `lib/sysmon/sampler.js`
  (`SystemSampler`: `discover()` 1× ~15 ms — cpufreq, coretemp/k10temp ou thermal_zone x86_pkg_temp, GPUs em
  /sys/class/drm/cardN, discos e placas com `device`, baterias type=Battery e scope≠Device (mouse hidpp é Device), hwmon
  restantes = Sensores (NVMe só "Composite"); `sample()` assíncrono via Gio, taxas por diferença de contadores, null =
  "—") + `lib/sysmon/monitorButton.js` (`StatusMenuButton`, 1º ícone do `StatusBar`, papel `aerotask-system-monitor`;
  linhas criadas 1× e só o texto muda; largura fixa 300 px + `tnum`; timer SÓ com o pop-up aberto, próxima leitura só
  depois da anterior; fechar = `timers.clear()` + cancelar). IP local pelo `NM.Client` do próprio menu de rede do GNOME
  (`quickSettings._network._client`). Chaves `sysmon-enabled` (true), `sysmon-sections`, `sysmon-interval` (1–10 s),
  `sysmon-temperature-unit`. Item marcável "Monitor do Sistema" no menu do logo (`systemMenu.js`, `checked`) = mesma chave
  das preferências (Geral › Monitor do Sistema). Hardware do usuário: Intel Iris Xe só expõe FREQUÊNCIA (sem uso/temp),
  sem ventoinhas no hwmon; bateria BAT0 com `power_now` 0 na tomada. Ícone próprio `icons/system-monitor-symbolic.svg`.
  `iconsDir` dos botões é um `Gio.File` (não string: virava "[object …]" e o ícone saía cinza).
- **Movimento dos pop-ups (2026-12-09, 2ª versão)**: `lib/popupMotion.js` = ÚNICO lugar (abre 240 ms: escala/deslize
  EASE_OUT_CUBIC + opacidade EASE_OUT_QUAD; fecha 170 ms: EASE_IN_QUAD + opacidade EASE_IN_CUBIC; escala 0,96; deslize 10 px ×
  `scale_factor`) — números iguais aos do card da **Wavebar**, que tem animação PRÓPRIA no balão (`bp.open = … _openBoxPointer`):
  NÃO sobrescrever. `softenBoxPointer(bp)` troca só na instância (pivô no ponto do botão, recalculado no `notify::allocation`
  da 1ª abertura; reabrir no meio do fechamento continua do ponto atual; restauração só apaga o que ainda é nosso).
  `PanelPopupMotion` (no `_createUi`) aplica o mesmo a TODO menu do `Main.panel.menuManager` (inclusive de outras extensões e
  as Configurações Rápidas), pulando balões com `open`/`close` próprios; troca `addMenu` só na instância. HUD: `popIn/popOut`
  (cresce do centro). "Reduzir movimento" = só fade. Ao desativar uma extensão, o GNOME desativa e reativa as ativadas DEPOIS
  dela (Wavebar, OneShot): os menus delas são recriados. Aero Blur 0.10 (instalado): 1 desfoque por abertura, escala e
  deslize reaproveitam (`lastPath` 'dynamic-kept'); reabrir na mesma tela = 0 desfoques. Mosaico do vidro = Aero Blur: reduz
  de uma vez (até 16×) com 1 shader de 4 amostras (`DOWNSCALE_CODE`), ampliado pela lente do Liquid Glass. `rebindMenu`
  (popup.js) e cache de Prateleira/Clima evitam reconstruir no clique. Monitor do Sistema: estilo só se mudou e 1ª leitura
  depois da animação. Medição: `St.Settings.get().slow_down_factor` no Eval (capturas levam ~1 s cada: ler os valores do
  balão em vez de confiar nelas).
- **Botão "Programas Abertos" (2026-12-11, pedido do usuário; PADRÃO)**: os ícones de TODOS os programas (StatusNotifierItem)
  ficam num botão só (chave `tray-group-icons`, true; desligada = ícones soltos como antes). `lib/tray/trayItem.js` (`TrayItem`:
  D-Bus, ícone, estado, menu, cliques; sinais `changed`/`menu-changed`) é o modelo; as visões são `trayButton.js` (botão solto) e
  `trayOverflow.js` (`TrayRow` = linha ícone + nome, menu do programa em cascata ao lado; `TrayOverflowButton`, papel
  `aerotask-tray-programs`, some sem programas, seta com ponto = algum programa pede atenção). Extensões (OneShot, Wavebar) NÃO são
  programas: continuam na barra. Nome da linha: `friendlyName()` limpa ids ("discord_status_icon_1" → "Discord"). Teste:
  `sni-test.js` com `--no-menu` e `--attention`; `nested-test.sh` conta botões soltos + linhas.
- **Monitor do Sistema COMPACTO (2026-12-14, pedido do usuário)**: uma linha por item (`_addBlock`: nome, complemento, valor, seta
  e barrinha) — Processador, Memória, Armazenamento, Rede, Bateria; o resto são DETALHES (`_addDetail`) que abrem no clique, um item
  por vez; o pop-up sempre abre compacto (290 px de lista; 219 px de altura aqui). GPU sem % de uso, sensores e sistema não têm linha
  própria: ficam nos detalhes do processador e só são lidos com eles abertos (`_sectionsToRead`). GPU com uso (ex.: AMD) ganha linha.
- **Centro de controle: Som e linha do sistema (2026-12-21, pedido do usuário)**: a seta da 1ª barra do Som (`_menuButton` do
  QuickSlider, ligado a `menu-enabled`) fica ESCONDIDA e uma seta nossa no título do bloco ("Som ›", `title(…, withArrow)`) faz
  `item.menu.open()` → a barra do Som tem a largura da barra da Tela. Barra do microfone: seta do GNOME sem o círculo do tema. A
  linha do sistema (`SystemItem`, tem `powerToggle`) vira bloco (`_decorateSystem`, estilo em linha): fundo e raio 18 dos blocos,
  bateria como botão (ícone no círculo), captura/configurações/bloquear/desligar em círculos de 32 px.
- **Destaque dos botões da barra (2026-12-23, pedido do usuário)**: o tema padrão desenha o hover/menu aberto como PÍLULA (borda
  transparente 3 px + `border-radius: 999px`; a cor é `box-shadow: inset`, pintada DENTRO da borda). Regra única
  `#panel.aerotask-panel-fg .panel-button` (vale para botões de outras extensões): bordas de cima/baixo 5 px (retângulo de 22 px
  numa barra de 32; largura e altura dos botões não mudam) e raio 6 px (8 px desde 2026-12-24). **St só aceita UM valor em `border-width`** (com "5px 3px"
  a regra é ignorada): usar `border-top-width` etc.
- **Tamanho padrão dos ícones da barra (2026-12-23, pedido do usuário)**: `#panel.aerotask-panel-fg .panel-button` com
  `-natural/-minimum-hpadding: 2px` e `.system-status-icon` com `icon-size: 16px; padding: 0; margin: 0 4px` → TODO botão de um
  ícone (GNOME, nosso ou de outra extensão) mede 28 px e o destaque é um quadrado de 22 × 22. Antes: Miragem 60 px, OneShot 40,
  "en" 50. Títulos dos menus têm hpadding EM LINHA (preferência "Espaçamento") e o relógio ganhou seletor com
  `.aerotask-panel-fg` (senão a regra geral venceria por vir depois). Medir: script que percorre `_leftBox/_centerBox/_rightBox`.
- **Forma do destaque (2026-12-24, pedido do usuário)**: `lib/panelHighlight.js` (`PanelHighlight`) vigia todo `.panel-button` das
  3 caixas da barra (até 4 níveis; `child-added`), mede a área do destaque (alocação − bordas do tema) num later BEFORE_REDRAW
  depois de `notify::allocation`/`mapped`/`style-changed` e, se ela é quadrada (±2 px), põe `aerotask-panel-button-round`
  (CSS `border-radius: 999px` → círculo; o St limita o raio à metade do lado). Os mais largos: raio 8 px. Medido: 1 ícone (28 px) e
  "en" (30 px) redondos; bateria, compartilhamento de tela, menus e relógio com retângulo.
  **Forma própria (Wavebar)**: filho visível (até 3 níveis, altura ≥ 14 px) com fundo (`get_background_color().alpha > 0`) e
  raio ≥ metade do lado menor → `aerotask-panel-button-pill` + bordas EM LINHA = distância da forma a cada lado do botão
  (destaque exatamente sobre a pílula; Wavebar: 5/5/5/5 → 31×22). Funciona porque o `PanelMenu.ButtonBox` posiciona o filho só
  pela `-natural-hpadding` e IGNORA a borda (borda não move nada). Só a nossa parte do `style` é trocada/tirada; a forma é vigiada
  (`notify::allocation`). Pílula da Wavebar: botão → pilha (BinLayout) → `.wavebar-music-panel-pill` (22 px, margem 3 com anel).
- Maximizar uma janela NO MEIO da animação de abertura dela pode deixá-la com opacidade 0
  (visto no app de preferências na sessão aninhada) — esperar a janela assentar nos testes.
- **ShaderEffect + desfoque estático do BMS**: o fundo do BMS no panelBox é o papel de parede do
  MONITOR inteiro (recortado só ao desenhar) → a textura do efeito fica do tamanho da tela e a
  máscara some com tudo. `panelBox.clip_to_allocation = true` enquanto a máscara existe resolve.
  Uniforms `vec4` também foram trocados por floats soltos (padrão que funciona no projeto).
- **St: widget com `reactive: false` fica `:insensitive`** (a propriedade é `pseudo_class`, não
  `style_pseudo_class`); o Blur my Shell pinta `.popup-menu-item:insensitive` com branco 50% e o
  GNOME põe `popup-inactive-menu-item` em item sem `activate`. Item informativo: `reactive: true,
  activate: false, hover: false` + `track_hover = false` + tirar `popup-inactive-menu-item`.
- `Main.messageTray.visible` só é true com um BANNER na tela (`_updateState`); `notify::visible`
  avisa. Os alertas esperam o banner (mesmo canto); o nível vai para o OSD do GNOME.
- Tema WhiteSur: `.slider` (barra do centro de controle), `.button`, `.icon-button` existem soltas;
  `.popup-menu-item { color: #afafaf }`; no BMS escuro os itens ficam `rgba(255,255,255,.9)`.
- `prefs.js` pode importar `pgettext` de `extensions/prefs.js` (contexto para "Automática" vs
  "Automático").
- **Cliques/teclas na sessão aninhada**: no Eval, `global.stage.context.get_backend()
  .get_default_seat().create_virtual_device(0)` (ponteiro; `1` = teclado) com
  `notify_absolute_motion`, `notify_button(t, 1, 1/0)`, `notify_discrete_scroll(t, 1=baixo, 1)`,
  `notify_keyval`. Os primeiros eventos de um dispositivo recém-criado se perdem. A escala é
  4/3: palco 1200×750, captura 1600×1000 → coordenada do palco = pixel da captura × 0,75.
  Maximizar a janela das preferências deixa as abas no topo (posição previsível).
- **Fase 2c concluída (2026-11-11)**: Foco (`services/focus.js` FocusTimer: guarda a HORA do
  fim e agenda UM timeout; Não Perturbe só no foco rodando e só desliga o que ligou; som
  `get_sound_player().play_from_theme('complete')`), Lembretes (`services/reminders.js` +
  `services/storage.js`: JSON atômico em `~/.local/share/aerotask/`), lembrete de eventos
  (`services/eventReminders.js`: `Calendar.DBusEventSource` PRÓPRIA — tem `destroy()` — e
  ECal sob demanda via `await import('gi://ECal?version=2.0')`; id do CalendarServer =
  `agenda\nevento\nrecorrência`; testado em execução: conecta na agenda e devolve "objeto não
  localizado" para id falso), alertas do sistema (`services/systemAlerts.js`). FocusTimer e
  ReminderStore vivem na EXTENSÃO (sobrevivem ao bloqueio; testado).
- Gio NÃO tem `make_directory_with_parents_async` (só síncrona): usar `make_directory_async`
  recursivo.
- `has_allocation()` fica falso enquanto o ator espera novo layout (ex.: o relógio mudou de
  largura): para "nunca foi alocado" usar `get_allocation_box().get_width() <= 0`.
- St NÃO herda `text-decoration` do botão para o rótulo: aplicar no `StLabel`.
- Teste via Eval: `\n` dentro do JS vira quebra de linha real no caminho (SyntaxError
  silencioso se a saída for descartada): usar `String.fromCharCode(10)`.
- Atividade no relógio: rótulos com `ellipsize NONE` (com pouco espaço viravam "…").
- GNOME marca a notificação como vista (`acknowledged`) quando o banner aparece: só as que
  chegam sem banner (Não Perturbe) ficam "não vistas".
- `msgmerge` cria traduções "fuzzy" erradas ("Clear" → "Limpar Menu"): sempre revisar
  `msgattrib --only-fuzzy` depois do `update-po.sh`.
- `PopupMenu.close()` emite `menu-closed` só DEPOIS da animação (útil se voltar a usar menu).
- `Main.layoutManager.addChrome(actor, params)` no GNOME 51 aceita só `trackFullscreen` e
  `affectsStruts` (`affectsInputRegion` NÃO existe mais → erro "Unrecognized parameter").
- `St.ButtonMask.ONE/TWO/THREE` estão obsoletos: usar `PRIMARY/MIDDLE/SECONDARY`.
- Fonte do tema pode ser absoluta (WhiteSur: "Inter Medium 13.333px") →
  `font.get_size_is_absolute()` decide px ou pt.
- Calendário do Farol EMPRESTA `dateMenu._calendar` e `dateMenu._clocksItem` e usa
  `dateMenu._eventSource` (o `Calendar.Calendar` do Shell nunca desconecta o GSettings:
  criar outro vazaria). Devolver antes de destruir o Farol (feito também no 'destroy').
- CalendarServer só entrega id/título/início/fim (sem descrição/local): link de reunião
  exige `gi://ECal` (decidido: sob demanda, assíncrono).
- `Source` emite `notification-added` antes de `notification-request-banner`; o MessageTray
  ignora notificações com `acknowledged = true` (assumir banners sem remendar o tray).
- Brilho no GNOME 51: `Main.brightnessManager` (sinais `changed`/`user-update`);
  `org.gnome.SettingsDaemon.Power.Screen` NÃO existe (gsd-power só tem `Power.Keyboard`).
- Volume: `getMixerControl()` de `ui/status/volume.js`. OSD: `Main.osdWindowManager.show/
  showAll/showOne`. Bateria: `Main.panel.statusArea.quickSettings._system` (criado async).
- Clima: GWeather-4.0 e Geoclue-2.0 disponíveis; `org.gnome.shell.weather` tem Salvador.
  A `WeatherClient` do Shell não tem destroy() → fazer cliente próprio com `GWeather.Info`.
- PowerProfiles via tuned-ppd (`net.hadess.PowerProfiles` e `org.freedesktop.UPower.PowerProfiles`).
- Ator de chrome com animação rodando: parar antes de `removeChrome` (senão: "Timelines
  with detached actors") — vale para a caixinha de alertas.
- Extensões do usuário que tocam no relógio/música: `hiragana-clock` (esconde
  `dateMenu.container`) e `wavebar-music` (dele, GPL-3.0-or-later; MPRIS + LRCLIB).

### Ícones
- **Logo padrão = AeroTask (2026-11-23, pedido do usuário)**: `system-icon` padrão `'aerotask'`, 1º do
  `SYSTEM_ICONS` (`lib/icons.js`); valor desconhecido também cai nele. Simbólico = `icons/aerotask-symbolic.svg`;
  colorido = `icons/aerotask.svg` (MESMO desenho 16×16 do simbólico com as cores do mark — o
  `aerotask-mark.svg` de 256 px ficava pequeno e fino na barra). Na sessão real do usuário `system-icon` não
  estava definido → passa a mostrar o AeroTask. O usuário escolheu o estilo Vidro (desfoque 15, tonalidade 15).
- Fedora: Simple Icons 16.37.0 (`path` copiado por script, nunca à mão). O Simple Icons
  marca a licença do logo como **custom** (regras de marca do Fedora), não CC0 — ver
  `icons/CREDITS.md`. Repetir essa checagem (campo `license` em `data/simple-icons.json`)
  para cada logo da Fase 8.

### Extensões do usuário
- Caffeine DESINSTALADA em 2026-11-15 (pedido do usuário): substituída por "Manter Tela Ligada".
- Ativas (lista antiga): blur-my-shell, appindicatorsupport, compiz-windows-effect,
  just-perfection, slider-percentages, gnome-mosaic, copyous, user-theme,
  launchpad-search, dynamic-calendar-and-clocks-icons-reborn, luma-dock,
  hiragana-clock.
- Astra Monitor **não está instalada** neste momento.
- **Aero Blur** (`aero-blur@bispov19`, do mesmo autor): contrato **v2** (2026-12-05, `INTEGRATION.md` dele;
  nosso lado: `docs/COEXISTENCIA-AERO-BLUR.md`). Com ele ATIVO ele é o único vidro: `lib/aeroBlur.js`
  (`AeroBlurLink` ao vivo via `extension-state-changed`; `surfaceClasses(kind)` para pop-ups que não são
  PopupMenu: HUD = `osd`, dica da bateria = `panel-menus`). `farol-menus` fica desligado (BarLook.menusEnabled;
  recria a UI só se a opção estiver ligada); barra Vidro cede SÓ se o Aero Blur puser `aero-blur-glass` na
  barra (o elemento "Barra superior" dele está DESLIGADO na config do usuário); Transparente/Preto seguem com
  `aero-blur-skip`. Legibilidade: regras `.aero-blur-glass …` no fim do stylesheet (cinzas → branco; dias do
  calendário do tema Adwaita têm fundo #36363a = cor do pop-up). O painel do relógio é `:insensitive`
  (reactive false): a regra de item desativado não pode valer para ele. Teste: `scripts/test-siblings.sh`
  no repo do Aero Blur (29 itens).
- `globalmenu@ShiroOSL.github.io` (Global Menu for GNOME v26) instalada e **desativada**.
  Ela só implementa a camada D (menus fixos + teclado virtual do Clutter); não lê menus
  reais dos apps; usa `Gio.DBusProxy.new_for_bus_sync` (síncrono) no painel de informações.

### Ferramentas
- Presentes: git, gh (logado como bispov19; remoto https `github.com/bispov19/aerotask`, o OFICIAL desde 2026-11-22 — `viniciusbispo19` é a conta antiga; UUID e IDs de app já migrados em 2026-11-23), glib-compile-schemas,
  gettext (msgfmt/xgettext/msginit/msgmerge), gnome-extensions, gdbus, busctl,
  dbus-monitor.
- **node/npm NÃO estão instalados (conferido 2026-11-22)**: `sudo dnf install nodejs` antes do lint.
- ESLint **não existe no dnf** do Fedora 45 → `npm install` (eslint 10.14.0 fixo no
  package.json). Rodar com `npm run lint`. Config em `eslint.config.js` (estilo GNOME).
- Build/instalação: `scripts/build.sh` (`gnome-extensions pack`, compila po/ → .mo),
  `scripts/install.sh` (pack + install; NUNCA symlink — `install --force` apagaria o
  projeto), `scripts/update-po.sh` (xgettext + msgmerge).
- Instalados: `d-spy` 50.0 (explorador D-Bus), `gnome-extensions-app`, `libdbusmenu-tools`.
  Atenção: o `libdbusmenu-tools` do Fedora **não** traz o `dbusmenu-dumper`; traz
  `/usr/libexec/dbusmenu-testapp` (publica um DBusMenu a partir de um JSON, ex.:
  `/usr/share/libdbusmenu/json/test-gtk-label.json`) — útil para testar a camada B.
- Disponível no dnf (não instalado): `appmenu-qt5` (só Qt5; Qt6 já traz suporte a DBusMenu embutido).
- `appmenu-gtk-module` (appmenu-gtk3-module) **não está nos repositórios** do Fedora 45.

---

# Especificação original

## 1. Seu papel

Você é um desenvolvedor sênior de extensões do GNOME Shell (GJS, ES Modules, St, Clutter, Meta, Gio/DBus, libadwaita) e também meu professor. Eu sou estudante de desenvolvimento e quero **aprender a fazer sozinho**, então:

- Explique o **porquê** de cada decisão, cada arquivo e cada trecho importante de código, em português do Brasil.
- Coloque **comandos de terminal sempre em blocos de código separados** das explicações, para eu copiar e colar sem risco.
- Meu sistema é Fedora: use `dnf` para pacotes (nunca `apt`).
- Quando entregar uma etapa de instalação/configuração, entregue **todos os passos de uma vez, completos**.
- Não invente APIs. Antes de usar qualquer método do GNOME Shell/Mutter, **confira se ele existe no GNOME 51** (código-fonte do gnome-shell/mutter da versão 51 ou o `gjs-docs`). Se algo não for possível, me diga claramente e proponha a melhor alternativa.

## 2. Objetivo

Criar do zero a extensão **AeroTask** (UUID `aerotask@bispov19`, schema `org.gnome.shell.extensions.aerotask`, licença LicenseRef-MIT-Attribution), que transforma o lado esquerdo do painel superior do GNOME em uma **barra de menus global praticamente idêntica à do macOS**, com:

1. Um **ícone de sistema Linux** no lugar da maçã (logo do Fedora por padrão, configurável).
2. O **nome do app ativo em negrito**, com o menu do aplicativo.
3. Os menus **Arquivo, Editar, Visualizar, Janela e Ajuda** (e os menus reais do app quando ele os exportar).
4. **Toda a interface em português do Brasil**, traduzível via gettext.

## 3. Meu ambiente

- Fedora 45, GNOME Shell **51.1**, sessão **Wayland**.
- Notebook Lenovo Yoga Slim 6i, tela 14" de alta resolução (escala fracionária possível — a barra tem que ficar nítida em qualquer escala).
- Tema GTK + Shell: **WhiteSur-Dark** (via extensão User Themes).
- Extensões que precisam continuar funcionando junto: **Luma Dock**, Blur my Shell, Just Perfection, AppIndicator and KStatusNotifierItem Support, Caffeine, Astra Monitor.
- Tenho a extensão **Global Menu for GNOME** instalada: o AeroTask vai substituí-la. No início, me mostre como desativá-la para não haver conflito.

## 4. Realidade técnica (leia antes de projetar)

No macOS todo app entrega seu menu ao sistema. No Linux/Wayland não existe um padrão único, então a extensão deve usar **camadas de fonte de menu**, da melhor para a mais genérica, e escolher automaticamente para cada janela:

| Camada | Fonte | Apps típicos | Como obter |
|---|---|---|---|
| A | **GMenuModel exportado via D-Bus (`org.gtk.Menus`)** + ações (`org.gtk.Actions`) | Apps GTK3/GTK4 que usam `GtkApplication` com menubar ou app menu | Pelo `Meta.Window`: `get_gtk_unique_bus_name()`, `get_gtk_menubar_object_path()`, `get_gtk_app_menu_object_path()`, `get_gtk_application_object_path()`, `get_gtk_window_object_path()` (verifique os nomes no Mutter 51) |
| B | **DBusMenu (`com.canonical.dbusmenu`)** registrado em `com.canonical.AppMenu.Registrar` | Apps Qt/KDE, Electron/Chromium, Firefox, LibreOffice, apps GTK3 com `appmenu-gtk-module` — **principalmente via XWayland** | A própria extensão implementa o serviço `com.canonical.AppMenu.Registrar` no barramento de sessão e associa o ID de janela X11 (`Meta.Window.get_xwindow()` ou equivalente) à janela ativa |
| C | **Ações GAction do app sem menubar** | Apps GNOME/libadwaita modernos (menu hambúrguer) | Ler `org.gtk.Actions` no caminho da aplicação e da janela; mapear ações conhecidas: `app.about`, `app.preferences`, `app.quit`, `app.new-window`, `win.show-help-overlay`, `app.shortcuts`, `win.close`, etc. |
| D | **Menu padrão macOS (fallback)** | Qualquer janela | Itens executados por: (1) GAction, se existir; (2) API do Mutter (`minimize`, `maximize`, `make_fullscreen`, `delete`, `change_workspace`…); (3) atalho de teclado sintetizado via dispositivo virtual do Clutter (ex.: Ctrl+C), como último recurso |

Requisitos sobre isso:
- Documente no README o que funciona em Wayland nativo vs XWayland, sem promessas falsas.
- Itens cujo efeito não dá para garantir devem ficar **desabilitados (cinza)**, como no macOS, em vez de não fazer nada.
- Estude como referência (sem copiar código sem respeitar a licença): o antigo projeto **Fildem** e a extensão **Global Menu for GNOME** que já tenho instalada. Me explique o que cada um fazia certo e errado.

## 5. Especificação visual

- A barra global ocupa o **lado esquerdo do painel superior**; o botão "Atividades"/indicador de áreas de trabalho é ocultado (com opção de manter).
- O relógio e o menu de status do GNOME ficam à direita, como no macOS. Opção de mover o relógio para a direita.
- Tipografia: fonte do sistema, nome do app em **negrito**, demais menus em peso normal, espaçamento horizontal parecido com o do macOS (~10–14 px entre títulos).
- Menus suspensos: cantos arredondados (~10 px), fundo translúcido escuro compatível com Blur my Shell e WhiteSur-Dark, separadores finos, destaque azul no item sob o mouse, **atalho alinhado à direita** em cinza, setas `›` para submenus, marca `✓` para itens marcáveis.
- Todo o estilo em `stylesheet.css`, com variáveis/classes bem nomeadas, respeitando tema claro e escuro.
- Animação curta de abertura (fade + leve deslocamento, ~120 ms), respeitando a opção "Reduzir animação" do GNOME.

## 6. Comportamento (igual ao macOS)

- Clicar abre o menu; com um menu aberto, **passar o mouse** sobre outro título troca de menu sem clicar.
- Navegação por teclado: **F10** foca a barra (configurável), setas navegam, Enter ativa, Esc fecha, letras sublinhadas/mnemônicos opcionais.
- A barra **acompanha a janela em foco** imediatamente (sinais `notify::focus-window` do `global.display`), inclusive ao trocar de área de trabalho e de monitor.
- Sem janela em foco (área de trabalho vazia): mostra o menu do **Arquivos (Nautilus)**, como o Finder no macOS.
- Em multimonitor: opção de mostrar a barra só no monitor principal ou em todos.
- Nada de vazamento: desconectar **todos** os sinais, proxies D-Bus e timers no `disable()`.

## 7. Menus — conteúdo completo

Os atalhos abaixo são os do Linux/GNOME. Ofereça nas preferências a opção de exibir no estilo texto (`Ctrl+C`, padrão) ou com símbolos estilo Mac (`⌃C`, `⇧`, `⌥`, `❖` para Super).

### 7.1 Menu do sistema (ícone Linux, no lugar da )
- **Sobre Este Computador** — janela própria estilo "Sobre Este Mac": logo da distro, nome e versão (`/etc/os-release`), modelo do computador, processador, memória, placa de vídeo, disco, versão do GNOME e do kernel, botão "Mais Informações…" que abre Configurações › Sistema › Sobre.
- separador
- **Configurações do Sistema…**
- **Central de Programas…** (GNOME Software)
- separador
- **Itens Recentes ›** — Aplicativos recentes e Documentos recentes (ler `~/.local/share/recently-used.xbel`), + "Limpar Menu"
- separador
- **Forçar Encerramento…** — `Ctrl+Alt+Esc`: janela própria que lista os apps abertos, igual à do macOS, com botão "Forçar Encerramento"
- separador
- **Suspender**
- **Reiniciar…**
- **Desligar…**
- separador
- **Bloquear Tela** — `Super+L`
- **Encerrar Sessão de "<nome do usuário>"…** — `Ctrl+Alt+Del`

(Use as APIs do próprio GNOME Shell/logind para suspender, reiniciar, desligar e bloquear, mantendo os diálogos de confirmação nativos.)

### 7.2 Menu do aplicativo (nome do app em negrito)
- **Sobre o <App>**
- separador
- **Configurações…** — `Ctrl+,`
- separador
- **Ocultar <App>** — `Super+H` (minimiza todas as janelas do app)
- **Ocultar Outros** — minimiza as janelas dos demais apps
- **Mostrar Tudo**
- separador
- **Sair do <App>** — `Ctrl+Q`

### 7.3 Arquivo
- Nova Janela — `Ctrl+N`
- Nova Aba — `Ctrl+T`
- Abrir… — `Ctrl+O`
- Abrir Recentes ›
- separador
- Fechar Janela — `Ctrl+W`
- Fechar Todas — `Ctrl+Shift+W`
- Salvar — `Ctrl+S`
- Salvar Como… — `Ctrl+Shift+S`
- separador
- Imprimir… — `Ctrl+P`

### 7.4 Editar
- Desfazer — `Ctrl+Z`
- Refazer — `Ctrl+Shift+Z`
- separador
- Recortar — `Ctrl+X`
- Copiar — `Ctrl+C`
- Colar — `Ctrl+V`
- Colar sem Formatação — `Ctrl+Shift+V`
- Apagar
- Selecionar Tudo — `Ctrl+A`
- separador
- Buscar › (Buscar… `Ctrl+F`, Buscar Próximo `Ctrl+G`, Buscar Anterior `Ctrl+Shift+G`, Buscar e Substituir… `Ctrl+H`)
- separador
- Emoji e Símbolos — `Ctrl+.` / abre o seletor de emoji ou o app Caracteres

### 7.5 Visualizar
- Mostrar/Ocultar Barra Lateral — `F9`
- separador
- Ampliar — `Ctrl++`
- Reduzir — `Ctrl+-`
- Tamanho Real — `Ctrl+0`
- separador
- Entrar em Tela Cheia / Sair da Tela Cheia — `F11` (texto muda conforme o estado)

### 7.6 Janela
- Minimizar — `Super+H`
- Zoom (Maximizar/Restaurar)
- separador
- Mover para a Metade Esquerda da Tela — `Super+←`
- Mover para a Metade Direita da Tela — `Super+→`
- Mover para o Próximo Monitor (só se houver mais de um)
- Mover para Área de Trabalho › (lista das áreas de trabalho)
- Sempre no Topo (marcável ✓)
- separador
- Trazer Tudo para a Frente
- separador
- Lista das janelas abertas do app, com `✓` na janela ativa (clicar foca a janela)

### 7.7 Ajuda
- **Campo de busca no topo**, como no macOS: ao digitar, pesquisa em **todos os itens de menu do app atual** (todas as camadas) e mostra os resultados com o caminho (ex.: `Editar › Buscar › Buscar…`); Enter executa o item.
- Ajuda do <App> — `F1` (abre o Yelp quando houver ajuda instalada)
- Atalhos de Teclado — `Ctrl+?` (GAction `win.show-help-overlay`/`app.shortcuts` quando existir)

### 7.8 Menus reais do app
Quando o app exportar menus próprios (camadas A/B), **eles substituem Arquivo…Ajuda**, mantendo sempre o menu do sistema, o menu do app em negrito (mesclando "Sobre", "Configurações" e "Sair" se o app tiver esses itens) e o campo de busca no menu Ajuda. Traduza só os rótulos que vierem do fallback; os rótulos do app vêm traduzidos pelo próprio app.

## 8. Ícones do sistema (no lugar da maçã)

- Opções no seletor das preferências, com prévia: **Fedora** (padrão), **Tux**, **GNOME**, **Ubuntu**, **Debian**, **Arch Linux**, **openSUSE**, **Linux Mint**, **Pop!_OS**, **Manjaro**, **NixOS**, **Zorin OS**, **elementary OS**, **Automático** (detecta a distro pelo `ID` do `/etc/os-release` e usa o ícone `distributor-logo`/`fedora-logo-icon` do sistema quando existir) e **Personalizado** (escolher um arquivo SVG/PNG).
- Ícones em SVG **simbólico** (monocromático, recolorido pelo tema) dentro de `icons/`, com opção "colorido".
- Para os logos, use fontes com licença compatível (ex.: Simple Icons, CC0) e registre a origem e a licença de cada arquivo em `icons/CREDITS.md`, lembrando que marcas registradas continuam pertencendo aos donos.
- Tamanho ajustável (14–22 px), alinhado verticalmente com o texto da barra.

## 9. Preferências (`prefs.js` com libadwaita)

Páginas organizadas, tudo em pt-BR:
- **Geral**: ativar/desativar menus padrão (fallback), mostrar em todos os monitores, ocultar botão Atividades, posição do relógio, atalho para focar a barra.
- **Aparência**: ícone do sistema (com prévia), tamanho do ícone, simbólico/colorido, estilo dos atalhos (texto ou símbolos ⌃⇧⌥), negrito no nome do app, espaçamento, opacidade/arredondamento dos menus.
- **Menus**: ligar/desligar cada menu (Arquivo, Editar, Visualizar, Janela, Ajuda), busca no menu Ajuda, itens do menu do sistema.
- **Compatibilidade**: ativar o Registrar DBusMenu (camada B), lista de apps ignorados (por `app_id`/`WM_CLASS`), modo de depuração com logs.
- **Sobre**: versão, autor, link do GitHub (`github.com/bispov19`), licença.

Todas as opções salvas em GSettings (`schemas/org.gnome.shell.extensions.aerotask.gschema.xml`) e aplicadas **ao vivo**, sem precisar reiniciar a sessão.

## 10. Tradução

- Todas as strings visíveis com `gettext` (`_()`), domínio `aerotask`.
- Arquivo `po/pt_BR.po` completo + `po/aerotask.pot`.
- Script para compilar as traduções e empacotar com `gnome-extensions pack`.

## 11. Estrutura de arquivos esperada

```
aerotask/
├── metadata.json            # shell-version: ["51"] (e "50" se for compatível de verdade)
├── extension.js             # enable()/disable(), monta a barra
├── prefs.js                 # janela de preferências (Adw)
├── stylesheet.css
├── lib/
│   ├── menuBar.js           # barra e lógica de abrir/trocar menus
│   ├── systemMenu.js        # menu do ícone Linux
│   ├── appMenu.js           # menu do app em negrito
│   ├── fallbackMenus.js     # Arquivo/Editar/Visualizar/Janela/Ajuda padrão
│   ├── sources/
│   │   ├── gtkMenuSource.js     # camada A (org.gtk.Menus/Actions)
│   │   ├── dbusMenuSource.js    # camada B (com.canonical.dbusmenu)
│   │   ├── registrar.js         # serviço com.canonical.AppMenu.Registrar
│   │   └── actionSource.js      # camada C (GActions conhecidas)
│   ├── windowTracker.js     # janela/app em foco
│   ├── actions.js           # executar ações (GAction, Mutter, teclado virtual)
│   ├── menuSearch.js        # busca do menu Ajuda
│   ├── aboutDialog.js       # "Sobre Este Computador"
│   └── forceQuitDialog.js   # "Forçar Encerramento"
├── icons/                   # logos SVG + CREDITS.md
├── schemas/
├── po/
├── scripts/                 # build, install, pack, compile-translations
├── README.md                # em pt-BR, com limitações explicadas
└── LICENSE                  # MIT com atribuição
```

## 12. Qualidade e compatibilidade

- Seguir as **regras de revisão do extensions.gnome.org** (nada criado fora do `enable()`, tudo destruído no `disable()`, sem `Main` modificado sem restaurar, sem código síncrono pesado no thread principal).
- Chamadas D-Bus **assíncronas** e com tratamento de erro (app fechou, menu sumiu, bus caiu) — a barra nunca pode travar o Shell.
- Cache de menus por janela, atualizado pelos sinais de mudança (`Changed`, `LayoutUpdated`, `ItemsPropertiesUpdated`).
- Não quebrar Luma Dock, Blur my Shell e Just Perfection; testar com todas ativas.
- Código comentado em português, explicando o porquê.
- ESLint configurado com o estilo do GNOME Shell.

## 13. Como trabalhar comigo (fases)

Trabalhe em fases. Ao final de cada fase: me diga o que foi feito, como testar, o que aprender ali, e **espere eu confirmar** que funcionou antes de seguir.

1. **Fase 0 — Preparação**: pacotes necessários (via `dnf`), como desativar a Global Menu for GNOME, criação do projeto e do repositório Git/GitHub, como testar a extensão numa sessão aninhada no GNOME 51 (modo devkit) sem derrubar minha sessão, e como ver os logs (`journalctl`).
2. **Fase 1 — Esqueleto**: `metadata.json`, `extension.js` mínimo, barra vazia no painel, ícone do Fedora.
3. **Fase 2 — Menu do sistema** completo, incluindo "Sobre Este Computador" e "Forçar Encerramento".
4. **Fase 3 — Rastreamento de janela** + menu do app em negrito.
5. **Fase 4 — Menus padrão (camada D)** com todas as ações.
6. **Fase 5 — Camadas A e C** (GTK/GActions).
7. **Fase 6 — Camada B** (Registrar + DBusMenu para XWayland).
8. **Fase 7 — Busca no menu Ajuda**.
9. **Fase 8 — Preferências** completas.
10. **Fase 9 — Tradução pt-BR**, empacotamento, README e checklist para publicar no extensions.gnome.org.

## 14. Critérios de aceite

- Com Nautilus, Editor de Texto, Terminal (Ptyxis), Firefox, VS Code, LibreOffice e um app Qt abertos, a barra troca corretamente a cada foco, sem atraso perceptível.
- Nenhum erro no `journalctl` ao ativar, desativar e reativar a extensão 10 vezes seguidas.
- Bloquear tela e voltar não duplica a barra nem perde menus.
- Todos os textos visíveis estão em português do Brasil.
- O README explica com honestidade o que funciona em cada tipo de app.
