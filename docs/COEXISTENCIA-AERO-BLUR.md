# Convivência: AeroTask e Aero Blur

Contrato **versão 2** do Aero Blur (`aero-blur@bispov19`, outra extensão do mesmo autor), descrito em
`INTEGRATION.md` no repositório dele. Regra geral: **com o Aero Blur ativo, ele é a única fonte do
vidro**. O AeroTask não desenha vidro por cima: só marca os widgets, e o Aero Blur aplica o vidro com
as configurações escolhidas nele, ao vivo. Sem o Aero Blur, o AeroTask usa o visual próprio.

## Quem desenha o quê

| Superfície | Com o Aero Blur ativo | Sem o Aero Blur |
|---|---|---|
| Menus, pop-up do relógio, alertas, Wi-Fi/Bluetooth/bateria, bandeja, diálogos | Vidro do Aero Blur (são `PopupMenu`/`ModalDialog`: ele os acha sozinho) | Fundo do AeroTask |
| HUD do centro (volume, brilho, luz do teclado, Caps Lock, Manter Tela Ligada, Configurações Rápidas) | Vidro de OSD do Aero Blur (`aero-blur-surface aero-blur-kind-osd`) | `.aerotask-hud` |
| Dica da bateria | Vidro de menus da barra (`aero-blur-kind-panel-menus`) | `.aerotask-battery-tooltip` |
| Menus no estilo Farol (`farol-menus`) | Desligados (a opção fica guardada): vidro do Aero Blur | Forma de vidro fumê do AeroTask |
| **Barra superior, em qualquer estilo** (Transparente, Padrão GNOME, Vidro, Liquid Glass, Blur padrão) | **Do AeroTask** (`aero-blur-skip` sempre): o Aero Blur não põe vidro nela | Do AeroTask |

## Como funciona

- `lib/aeroBlur.js` é o ponto único. `AeroBlurLink` diz se o Aero Blur está ativo (estado ACTIVE +
  `coexist.version >= 2`) e avisa no sinal `changed` (vem do `extension-state-changed` do GNOME:
  qualquer ordem de ligar/desligar, sem reiniciar). `surfaceClasses(kind)` dá as classes de um pop-up.
- **Pop-ups futuros**: um `PopupMenu` ou `ModalDialog` não precisa de nada. Qualquer outra caixa nova
  ganha `surfaceClasses('<tipo>')` na `style_class` e mantém o próprio fundo no CSS (é o visual sem o
  Aero Blur). O Aero Blur procura em `Main.uiGroup` (inclusive `addChrome`/`addTopChrome`).
- O Aero Blur põe `aero-blur-glass` no widget com o vidro dele e esconde ali o fundo, a borda e a
  sombra (estilo em linha, devolvido ao sair). `AeroTaskMenu._applyAppearance` não mexe nessas caixas.
- **Legibilidade**: os cinzas fixos do AeroTask foram pensados para o fundo escuro dele. Com
  `aero-blur-glass`, o `stylesheet.css` (fim do arquivo) usa branco e branco translúcido, e o
  calendário emprestado do GNOME perde o fundo #36363a dos dias (virava um círculo escuro sobre o vidro).
- **Regra da barra (2026-12-07, pedido do usuário):** a barra é sempre do AeroTask. `lib/panelLook.js`
  põe `aero-blur-skip` no `Main.panel` em todos os estilos (e devolve a classe se alguém a tirar); o
  elemento "Barra superior" do Aero Blur respeita a classe (`lib/glassHost.js` dele: o vidro pausa e o
  estilo da barra volta ao original). Antes, o estilo Vidro cedia a barra ao Aero Blur e o Padrão GNOME
  não pedia nada: com a "Barra superior" dele ligada, a barra ganhava o vidro dele — no Padrão GNOME
  por cima do tema/Blur my Shell, e no Vidro trocando o material escolhido no AeroTask.
- Os menus são montados com o visual decidido na criação: se `farol-menus` estiver ligado, ligar ou
  desligar o Aero Blur recria a barra (só nesse caso).

## Teste

No repositório do Aero Blur, `scripts/test-siblings.sh` sobe um GNOME Shell sem janela com o Aero
Blur, a Orla Dock e esta pasta do AeroTask e confere um vidro só em cada superfície, os estilos da
barra, os menus com e sem o visual Farol e ligar/desligar as três em várias ordens.
