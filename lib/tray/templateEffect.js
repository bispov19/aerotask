// SPDX-License-Identifier: LicenseRef-MIT-Attribution
// AeroTask
// Copyright (c) 2026 Vinícius de Souza Bispo
// Licensed under the MIT License with Attribution Requirement - see LICENSE file
// Ícone "template", como no macOS: só a FORMA do ícone, pintada na cor do
// texto da barra.
//
// Por que não tons de cinza? Um ícone colorido em tons de cinza fica com a
// luminosidade da cor original: um coração roxo, por exemplo, vira um cinza
// escuro e parece "apagado" (desabilitado) na barra preta. O template ignora
// a cor e usa só a transparência (alfa) de cada pixel: onde o ícone existe, a
// cor do texto; onde é transparente, nada — igual aos ícones simbólicos.
//
// Como funciona um Clutter.ShaderEffect: o Clutter desenha o ator numa
// textura fora da tela e depois a desenha na tela passando cada pixel pelo
// nosso código (GLSL). As "uniforms" são a cor que mandamos do JavaScript.

import Cogl from 'gi://Cogl';
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';

const CHANNELS = ['red', 'green', 'blue'];
const uniformOf = channel => `ink_${channel}`;
const DECLARATIONS = CHANNELS.map(c => `uniform float ${uniformOf(c)};`).join('\n');

// Roda DEPOIS da cor normal do pixel (cogl_color_out) ser calculada. As
// cores do Clutter têm alfa PRÉ-MULTIPLICADO: a cor nova também é
// multiplicada pelo alfa (senão a borda suavizada ficaria "dura").
const CODE = `
cogl_color_out.rgb = vec3(${CHANNELS.map(uniformOf).join(', ')}) * cogl_color_out.a;
`;

export const TemplateEffect = GObject.registerClass(
class AeroTaskTemplateEffect extends Clutter.ShaderEffect {
    vfunc_get_static_snippet() {
        return Cogl.Snippet.new(Cogl.SnippetHook.FRAGMENT, DECLARATIONS, CODE);
    }

    /** @param {Cogl.Color} color - a cor do texto da barra (0–255) */
    setColor(color) {
        for (const channel of CHANNELS)
            this.set_uniform_float(uniformOf(channel), 1, [color[channel] / 255]);
        this.queue_repaint();
    }
});
