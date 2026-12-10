'use client';

import { useEffect, useRef } from 'react';
import { Effect } from 'postprocessing';
import { Color, Uniform, Vector3 } from 'three';
import { wrapEffect } from '@react-three/postprocessing';
import { useCharacter } from '@/lib/store';
import type { ReShadeSettings } from '@/lib/reshadePresets';

const fragmentShader = /* glsl */ `
uniform float uLevelsOn;
uniform float uBlackPoint;
uniform float uWhitePoint;
uniform float uGamma;

uniform float uDpxOn;
uniform float uDpxStrength;
uniform float uDpxContrast;
uniform float uDpxColorfulness;

uniform float uMatrixOn;
uniform float uMatrixStrength;

uniform float uSmhOn;
uniform vec3  uShadowCol;
uniform float uShadowStr;
uniform vec3  uMidCol;
uniform float uMidStr;
uniform vec3  uHighCol;
uniform float uHighStr;

uniform float uVibranceOn;
uniform float uVibrance;

uniform float uSharpenOn;
uniform float uSharpenStr;
uniform float uSharpenClamp;

const vec3 RS_LUMA = vec3(0.2126, 0.7152, 0.0722);

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec3 c = inputColor.rgb;

    // 1. Levels / ContrastStretch.fx
    if (uLevelsOn > 0.5) {
        float denom = max(0.001, uWhitePoint - uBlackPoint);
        c = clamp((c - vec3(uBlackPoint)) / denom, 0.0, 1.0);
        c = pow(max(c, vec3(0.0)), vec3(1.0 / max(0.1, uGamma)));
    }

    // 2. DPX.fx
    if (uDpxOn > 0.5 && uDpxStrength > 0.001) {
        float luma = dot(c, RS_LUMA);
        vec3 satCol = mix(vec3(luma), c, 1.0 + uDpxColorfulness);
        vec3 dpx = (satCol - 0.5) * (1.0 + uDpxContrast) + 0.5;
        c = mix(c, max(dpx, vec3(0.0)), uDpxStrength);
    }

    // 3. ColorMatrix.fx
    if (uMatrixOn > 0.5 && uMatrixStrength > 0.001) {
        mat3 cMat = mat3(
            0.962, 0.010, 0.019,
            0.000, 1.000, 0.096,
            0.000, 0.000, 1.000
        );
        c = mix(c, max(cMat * c, vec3(0.0)), uMatrixStrength);
    }

    // 4. PD80_03_Shadows_Midtones_Highlights.fx
    if (uSmhOn > 0.5) {
        float L = dot(c, RS_LUMA);
        float sW = smoothstep(0.42, 0.02, L);
        float mW = 1.0 - smoothstep(0.0, 0.38, abs(L - 0.45));
        float hW = smoothstep(0.48, 0.90, L);
        c += sW * (uShadowCol - 0.5) * (uShadowStr * 0.25);
        c += mW * (uMidCol - 0.5) * (uMidStr * 0.25);
        c += hW * (uHighCol - 0.5) * (uHighStr * 0.25);
        c = max(c, vec3(0.0));
    }

    // 5. Vibrance.fx
    if (uVibranceOn > 0.5 && abs(uVibrance) > 0.001) {
        float luma = dot(c, RS_LUMA);
        float maxC = max(c.r, max(c.g, c.b));
        float minC = min(c.r, min(c.g, c.b));
        float sat = maxC - minC;
        float boost = uVibrance * (1.0 - sat);
        c = mix(vec3(luma), c, 1.0 + boost);
    }

    // 6. DELC_Sharpen (qUINT_sharp.fx - local micro-contrast lift)
    if (uSharpenOn > 0.5 && uSharpenStr > 0.001) {
        float luma = dot(c, RS_LUMA);
        vec3 detail = (c - vec3(luma)) * (uSharpenStr * 0.35);
        c = clamp(c + clamp(detail, vec3(-uSharpenClamp), vec3(uSharpenClamp)), 0.0, 1.0);
    }

    outputColor = vec4(clamp(c, 0.0, 1.0), inputColor.a);
}
`;

const _tmpColor = new Color();

function hexToVec3(hex: string, target: Vector3) {
  _tmpColor.set(hex);
  target.set(_tmpColor.r, _tmpColor.g, _tmpColor.b);
}

export class ReShadeEffectImpl extends Effect {
  constructor() {
    super('ReShadeEffect', fragmentShader, {
      uniforms: new Map<string, Uniform>([
        ['uLevelsOn', new Uniform(0)],
        ['uBlackPoint', new Uniform(0)],
        ['uWhitePoint', new Uniform(1)],
        ['uGamma', new Uniform(1)],
        ['uDpxOn', new Uniform(0)],
        ['uDpxStrength', new Uniform(0.85)],
        ['uDpxContrast', new Uniform(0.08)],
        ['uDpxColorfulness', new Uniform(0.18)],
        ['uMatrixOn', new Uniform(0)],
        ['uMatrixStrength', new Uniform(0.75)],
        ['uSmhOn', new Uniform(0)],
        ['uShadowCol', new Uniform(new Vector3(0.2, 0.35, 0.65))],
        ['uShadowStr', new Uniform(0)],
        ['uMidCol', new Uniform(new Vector3(0.9, 0.65, 0.35))],
        ['uMidStr', new Uniform(0)],
        ['uHighCol', new Uniform(new Vector3(1, 0.96, 0.9))],
        ['uHighStr', new Uniform(0)],
        ['uVibranceOn', new Uniform(0)],
        ['uVibrance', new Uniform(0)],
        ['uSharpenOn', new Uniform(0)],
        ['uSharpenStr', new Uniform(0.35)],
        ['uSharpenClamp', new Uniform(0.12)],
      ]),
    });
  }

  sync(r: ReShadeSettings) {
    const u = this.uniforms;
    u.get('uLevelsOn')!.value = r.levels.enabled ? 1 : 0;
    u.get('uBlackPoint')!.value = r.levels.blackPoint;
    u.get('uWhitePoint')!.value = r.levels.whitePoint;
    u.get('uGamma')!.value = r.levels.gamma;

    u.get('uDpxOn')!.value = r.dpx.enabled ? 1 : 0;
    u.get('uDpxStrength')!.value = r.dpx.strength;
    u.get('uDpxContrast')!.value = r.dpx.contrast;
    u.get('uDpxColorfulness')!.value = r.dpx.colorfulness;

    u.get('uMatrixOn')!.value = r.colorMatrix.enabled ? 1 : 0;
    u.get('uMatrixStrength')!.value = r.colorMatrix.strength;

    u.get('uSmhOn')!.value = r.smh.enabled ? 1 : 0;
    hexToVec3(r.smh.shadowColor, u.get('uShadowCol')!.value as Vector3);
    u.get('uShadowStr')!.value = r.smh.shadowStrength;
    hexToVec3(r.smh.midtoneColor, u.get('uMidCol')!.value as Vector3);
    u.get('uMidStr')!.value = r.smh.midtoneStrength;
    hexToVec3(r.smh.highlightColor, u.get('uHighCol')!.value as Vector3);
    u.get('uHighStr')!.value = r.smh.highlightStrength;

    u.get('uVibranceOn')!.value = r.vibrance.enabled ? 1 : 0;
    u.get('uVibrance')!.value = r.vibrance.amount;

    u.get('uSharpenOn')!.value = r.sharpen.enabled ? 1 : 0;
    u.get('uSharpenStr')!.value = r.sharpen.strength;
    u.get('uSharpenClamp')!.value = r.sharpen.clamp;
  }
}

const WrappedReShadeEffect = wrapEffect(ReShadeEffectImpl);

export function ReShadeEffect() {
  const ref = useRef<ReShadeEffectImpl | null>(null);
  const reshade = useCharacter((s) => s.reshade);

  useEffect(() => {
    ref.current?.sync(reshade);
  }, [reshade]);

  return <WrappedReShadeEffect ref={ref} />;
}
