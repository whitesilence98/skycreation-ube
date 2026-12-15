'use client';

import { useEffect, useRef, useState } from 'react';
import { Effect } from 'postprocessing';
import { Uniform, Texture } from 'three';
import { getCachedTexture } from '@/lib/threeCache';
import { wrapEffect } from '@react-three/postprocessing';
import { useCharacter } from '@/lib/store';

const fragmentShader = /* glsl */ `
uniform sampler2D paletteTex;
uniform float hasPalette;
uniform float enbMix;
uniform float sssWarmth;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec4 col = inputColor;

    // 1. Subtle ENB Subsurface Warmth Diffusion
    if (sssWarmth > 0.001) {
        float lum = dot(col.rgb, vec3(0.299, 0.587, 0.114));
        float sssBand = smoothstep(0.18, 0.45, lum) * (1.0 - smoothstep(0.45, 0.82, lum));
        vec3 sssColor = vec3(1.0, 0.48, 0.28) * col.rgb;
        col.rgb += sssBand * sssColor * (0.06 * sssWarmth);
    }

    // 2. ENB Palette 2D Lookup (enbeffect.fx / enbpalette.bmp)
    if (enbMix > 0.001 && hasPalette > 0.5) {
        vec3 cur = clamp(col.rgb, 0.0, 1.0);
        float lum = dot(cur, vec3(0.299, 0.587, 0.114));
        float b = clamp(lum / (lum + 0.85), 0.02, 0.98);

        vec3 pal;
        pal.r = texture2D(paletteTex, vec2(cur.r, b)).r;
        pal.g = texture2D(paletteTex, vec2(cur.g, b)).g;
        pal.b = texture2D(paletteTex, vec2(cur.b, b)).b;

        col.rgb = mix(col.rgb, pal, enbMix);
    }

    outputColor = col;
}
`;

export class EnbEffectImpl extends Effect {
  constructor() {
    super('EnbEffect', fragmentShader, {
      uniforms: new Map<string, Uniform>([
        ['paletteTex', new Uniform(null)],
        ['hasPalette', new Uniform(0.0)],
        ['enbMix', new Uniform(0.0)],
        ['sssWarmth', new Uniform(0.35)],
      ]),
    });
  }

  updateUniforms(palette: Texture | null, enbMix: number, sssWarmth: number) {
    const pTex = this.uniforms.get('paletteTex');
    if (pTex && palette) pTex.value = palette;
    const hP = this.uniforms.get('hasPalette');
    if (hP) hP.value = palette ? 1.0 : 0.0;
    const eM = this.uniforms.get('enbMix');
    if (eM) eM.value = enbMix;
    const sM = this.uniforms.get('sssWarmth');
    if (sM) sM.value = sssWarmth;
  }
}

const WrappedEnbEffect = wrapEffect(EnbEffectImpl);

export function EnbEffect() {
  const [palette, setPalette] = useState<Texture | null>(null);
  const effectRef = useRef<EnbEffectImpl | null>(null);
  const enbParams = useCharacter((s) => s.enbParams);

  useEffect(() => {
    let cancelled = false;
    getCachedTexture(
      '/assets/enb/enbpalette.png',
      undefined,
      (tex) => {
        if (!cancelled) setPalette(tex);
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    effectRef.current?.updateUniforms(palette, enbParams.enbMix, enbParams.sssWarmth);
  }, [palette, enbParams.enbMix, enbParams.sssWarmth]);

  return <WrappedEnbEffect ref={effectRef} />;
}
