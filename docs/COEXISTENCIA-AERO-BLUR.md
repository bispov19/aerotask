# Convivência: AeroTask e Aero Blur

Contrato versão 1 do Aero Blur (`aero-blur@bispov19`, outra extensão do mesmo autor). O lado
do Aero Blur está em `docs/COMPATIBILITY.md` no repositório dele.

## Quem desenha o vidro

| Superfície | Vidro |
|---|---|
| Barra nos estilos Transparente, Preto e Vidro | Do AeroTask (`aero-blur-skip` na `Main.panel`) |
| Barra no estilo GNOME | Do Aero Blur, se o elemento "Barra superior" dele estiver ligado |
| Menus com o visual Farol (`farol-menus`) | Do AeroTask (`aero-blur-skip` na caixa do menu principal) |
| Menus comuns, painel do relógio, alertas, central de controle | Do Aero Blur |

## Como funciona

- **`aero-blur-skip`**: classe CSS que pede ao Aero Blur para não pôr vidro naquele widget. Ele
  observa `notify::style-class`, então a classe pode entrar e sair a qualquer hora, em qualquer
  ordem, com o Aero Blur ligado ou não. Sem o Aero Blur, a classe não faz nada.
  `lib/panelLook.js` a põe na barra nos estilos absolutos (os mesmos em que o `BmsGuard` segura o
  Blur my Shell) e a tira no estilo GNOME e no `destroy()`. `lib/popup.js` (`_applyAppearance`) a
  põe na caixa do menu principal com o visual Farol e a tira nos outros casos.
- **`aero-blur-glass`**: classe que o Aero Blur põe no widget que está com o vidro dele.
  `_applyAppearance` não mexe no estilo dessas caixas (não pinta fundo por cima do vidro nem troca o
  raio), como já faz com `bms-popup-blurred` do Blur my Shell.
- O Aero Blur publica, só para leitura:
  `Main.extensionManager.lookup('aero-blur@bispov19')?.stateObj?.coexist` → `{version: 1,
  skipClass: 'aero-blur-skip', glassClass: 'aero-blur-glass'}`.

## Teste

No repositório do Aero Blur, `scripts/test-siblings.sh` sobe um GNOME Shell sem janela com o Aero
Blur, a Orla Dock e esta pasta do AeroTask e confere: um vidro só em cada superfície, os quatro
estilos da barra, menus com e sem o visual Farol, e ligar e desligar as três em várias ordens sem
sobrar nada.
