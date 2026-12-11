/* eslint-disable */
// Delivered by Originkit · stack: nextjs
"use client"

/**
 * GlyphMeadow: a meadow at dusk drawn entirely in glowing glyphs.
 *
 * Thousands of grass blades lean in a travelling wind. Each one becomes a
 * stroke glyph (| / \ ‖ ⫽) along its own lean, so gusts roll across the field
 * as waves of brighter, tipping strokes. Flowers are ramp glyphs (⊚ ● ◎ ꝏ),
 * fireflies drift as hot dots, a glyph moon hangs over a dusk band of dashes,
 * and stars twinkle in the empty sky.
 *
 * Hover brushes the grass aside under the cursor; it springs back behind you.
 * Tap rolls a gust ring out across the field and lifts glyph seeds into the sky.
 *
 * Pipeline: the scene (blades, flowers, sprites, ground) renders into a small
 * MRT at twice the glyph-grid resolution (colour + coverage, stroke grain,
 * depth, part id). One fragment per cell then picks the glyph and its colour,
 * the cells are blurred at cell resolution for the glow, and one full-
 * resolution pass looks glyphs up in a canvas-drawn atlas.
 */
import { useEffect, useRef } from "react"
import type { CSSProperties } from "react"

/* ------------------------------------------------------------ constants */

const REF_W = 1200
const REF_H = 800
const REF_ASPECT = REF_W / REF_H

/** Eye height above the ground, metres. */
const CAM_H = 0.72
/** The blade field runs out to here; past it the ground plane carries on. */
const FIELD_FAR = 42
const GROUND_FAR = 600
/** Brightness the scene is stored at, so 8-bit buffers keep head-room. */
const SCENE_GAIN = 0.6
/** Brush trail stamps (slot 0 is the live cursor) and tap gust rings. */
const TRAIL = 8
const RINGS = 4
/** Gust ring speed, m/s, and how long a ring lives. */
const RING_SPEED = 6.5
const RING_LIFE = 3.2
/** Seeds lifted by taps. */
const MAX_SEEDS = 160
const SEEDS_PER_TAP = 26
const SEED_LIFE = 6.5
const MAX_FLIES = 60
const MAX_BLADES = 60000
/** Moon: a world-fixed disc far over the meadow. */
const MOON_DIST = 340
const MOON_R = 13
/** Glyph atlas size (index 0 is blank). */
const GLYPHS = 22
/** Pixel budget for the one full-resolution pass. */
const PIXEL_BUDGET = 4.2e6

/* ------------------------------------------------------------ types */

export interface ColorsOptions {
    grass: string
    tips: string
    flowers: string
    fireflies: string
    sky: string
}

export interface FieldOptions {
    /** 0 sparse tufts → 10 a dense sward. */
    blades: number
    /** Blade height, 0–10. */
    height: number
    /** Share of blades crowned with a flower, 0–10. */
    flowers: number
    /** How many fireflies drift over the grass, 0–10. */
    fireflies: number
}

export interface LookOptions {
    glow: number
    shimmer: number
    stars: number
}

export interface PlacementOptions {
    x: number
    y: number
    angle: number
    tilt: number
}

export interface EntranceOptions {
    animate: boolean
    delay: number
    duration: number
}

export interface InteractionOptions {
    /** Hovering brushes the grass aside. */
    brush: boolean
    /** Brush radius, 0–10. */
    reach: number
    /** Tap rolls a gust ring and lifts seeds. */
    tap: boolean
}

export interface AdvancedOptions {
    elevation: number
    lens: number
    windAngle: number
    gusts: number
    glyphAspect: number
    seed: number
    maxDpr: number
}

export interface GlyphMeadowProps {
    colors?: Partial<ColorsOptions>
    background?: string
    field?: Partial<FieldOptions>
    glyphSize?: number
    scale?: number
    look?: Partial<LookOptions>
    placement?: Partial<PlacementOptions>
    entrance?: Partial<EntranceOptions>
    interaction?: Partial<InteractionOptions>
    wind?: number
    advanced?: Partial<AdvancedOptions>
    style?: CSSProperties
}

/* ------------------------------------------------------------ defaults */

const DEFAULT_COLORS: ColorsOptions = {
    grass: "#4FC28A",
    tips: "#F2D27A",
    flowers: "#F07BB4",
    fireflies: "#D9FF6E",
    sky: "#8FB4FF",
}
const DEFAULT_BACKGROUND = "#05070A"
const DEFAULT_FIELD: FieldOptions = { blades: 5, height: 5, flowers: 4, fireflies: 5 }
const DEFAULT_GLYPH_SIZE = 11
const DEFAULT_SCALE = 100
const DEFAULT_LOOK: LookOptions = { glow: 5, shimmer: 4, stars: 5 }
const DEFAULT_PLACEMENT: PlacementOptions = { x: 0, y: 0, angle: 0, tilt: 0 }
const DEFAULT_ENTRANCE: EntranceOptions = { animate: true, delay: 0.2, duration: 3 }
const DEFAULT_INTERACTION: InteractionOptions = { brush: true, reach: 5, tap: true }
const DEFAULT_WIND = 5
const DEFAULT_ADVANCED: AdvancedOptions = {
    elevation: 4,
    lens: 40,
    windAngle: 70,
    gusts: 5,
    glyphAspect: 0.66,
    seed: 7,
    maxDpr: 2,
}

/* ------------------------------------------------------------ helpers */

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const num = (v: unknown, d: number) => (typeof v === "number" && isFinite(v) ? v : d)

const rgbCache = new Map<string, [number, number, number]>()
/** #rgb(a), #rrggbb(aa), rgb() and rgba() → 0–1 RGB. */
function rgbOf(c: string | undefined, fb: [number, number, number] = [1, 1, 1]): [number, number, number] {
    if (!c) return fb
    const hit = rgbCache.get(c)
    if (hit) return hit
    let out = fb
    const s = c.trim()
    if (s[0] === "#") {
        let h = s.slice(1)
        if (h.length === 3 || h.length === 4) h = h.split("").map((ch) => ch + ch).join("")
        const n = parseInt(h.slice(0, 6), 16)
        if (h.length >= 6 && !isNaN(n)) out = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
    } else {
        const m = s.match(/rgba?\(([^)]+)\)/i)
        if (m) {
            const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat)
            if (p.length >= 3 && p.slice(0, 3).every((v) => !isNaN(v))) out = [p[0] / 255, p[1] / 255, p[2] / 255]
        }
    }
    rgbCache.set(c, out)
    return out
}

function mulberry(seed: number) {
    let a = seed >>> 0
    return () => {
        a = (a + 0x6d2b79f5) >>> 0
        let t = a
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

/** Glyphs drawn as canvas strokes with a small halo baked in, one per cell. */
function drawAtlas(cv: HTMLCanvasElement, cw: number, ch: number) {
    cv.width = cw * GLYPHS
    cv.height = ch
    const c = cv.getContext("2d")
    if (!c) return
    c.fillStyle = "#000"
    c.fillRect(0, 0, cv.width, ch)
    c.strokeStyle = "#fff"
    c.fillStyle = "#fff"
    const lw = Math.max(1.2, cw * 0.24)
    c.lineWidth = lw
    c.shadowColor = "rgba(255,255,255,0.5)"
    c.shadowBlur = Math.max(1, cw * 0.18)
    c.lineCap = "butt"
    for (let i = 1; i < GLYPHS; i++) {
        const ox = i * cw
        const X = (f: number) => ox + f * cw
        const Y = (f: number) => f * ch
        const line = (x0: number, y0: number, x1: number, y1: number) => {
            c.beginPath()
            c.moveTo(X(x0), Y(y0))
            c.lineTo(X(x1), Y(y1))
            c.stroke()
        }
        const ring = (x: number, y: number, r: number) => {
            c.beginPath()
            c.arc(X(x), Y(y), r, 0, Math.PI * 2)
            c.stroke()
        }
        const dot = (x: number, y: number, r: number) => {
            c.beginPath()
            c.arc(X(x), Y(y), r, 0, Math.PI * 2)
            c.fill()
        }
        c.save()
        c.beginPath()
        c.rect(ox, 0, cw, ch)
        c.clip()
        switch (i) {
            case 1: // ·
                c.fillRect(Math.round(X(0.5) - lw / 2), Math.round(Y(0.56) - lw / 2), lw, lw)
                break
            case 2: // -
                line(0.3, 0.55, 0.7, 0.55)
                break
            case 3: // |
                line(0.5, 0.1, 0.5, 0.9)
                break
            case 4: // /
                line(0.15, 0.9, 0.85, 0.1)
                break
            case 5: // —
                line(0.04, 0.52, 0.96, 0.52)
                break
            case 6: // \
                line(0.15, 0.1, 0.85, 0.9)
                break
            case 7: // ‖
                line(0.33, 0.1, 0.33, 0.9)
                line(0.67, 0.1, 0.67, 0.9)
                break
            case 8: // ⫽
                line(0.02, 0.86, 0.5, 0.14)
                line(0.5, 0.86, 0.98, 0.14)
                break
            case 9: // =
                line(0.08, 0.4, 0.92, 0.4)
                line(0.08, 0.64, 0.92, 0.64)
                break
            case 10: // ⑊
                line(0.02, 0.14, 0.5, 0.86)
                line(0.5, 0.14, 0.98, 0.86)
                break
            case 11: // √ (a blade bending over)
                c.beginPath()
                c.moveTo(X(0.1), Y(0.56))
                c.lineTo(X(0.28), Y(0.5))
                c.lineTo(X(0.46), Y(0.84))
                c.lineTo(X(0.72), Y(0.16))
                c.lineTo(X(0.94), Y(0.16))
                c.stroke()
                break
            case 12: // ψ (a tuft)
                line(0.5, 0.2, 0.5, 0.9)
                c.beginPath()
                c.moveTo(X(0.16), Y(0.22))
                c.quadraticCurveTo(X(0.18), Y(0.62), X(0.5), Y(0.62))
                c.quadraticCurveTo(X(0.82), Y(0.62), X(0.84), Y(0.22))
                c.stroke()
                break
            case 13: // △
                c.beginPath()
                c.moveTo(X(0.5), Y(0.24))
                c.lineTo(X(0.88), Y(0.8))
                c.lineTo(X(0.12), Y(0.8))
                c.closePath()
                c.stroke()
                break
            case 14: // ×
                line(0.2, 0.32, 0.8, 0.8)
                line(0.8, 0.32, 0.2, 0.8)
                break
            case 15: // ꝏ
                ring(0.29, 0.6, Math.max(1, cw * 0.19))
                ring(0.71, 0.6, Math.max(1, cw * 0.19))
                break
            case 16: // ✿ (five petals)
                for (let k = 0; k < 5; k++) {
                    const a = (k / 5) * Math.PI * 2 - Math.PI / 2
                    dot(0.5 + Math.cos(a) * 0.26, 0.55 + Math.sin(a) * 0.2, Math.max(0.8, cw * 0.13))
                }
                break
            case 17: // ⊚
                ring(0.5, 0.55, Math.max(1.2, cw * 0.36))
                dot(0.5, 0.55, Math.max(0.8, cw * 0.17))
                break
            case 18: // ●
                dot(0.5, 0.55, Math.max(1, cw * 0.27))
                break
            case 19: // ◎
                ring(0.5, 0.55, Math.max(1.2, cw * 0.4))
                ring(0.5, 0.55, Math.max(0.8, cw * 0.18))
                break
            case 20: // * (a seed's parachute)
                line(0.5, 0.18, 0.5, 0.9)
                line(0.18, 0.36, 0.82, 0.72)
                line(0.82, 0.36, 0.18, 0.72)
                break
            case 21: // + (a star)
                line(0.5, 0.26, 0.5, 0.84)
                line(0.2, 0.55, 0.8, 0.55)
                break
        }
        c.restore()
    }
}

/* ------------------------------------------------------------ shaders */

/** Camera, noise, and the wind/brush/gust field every moving thing shares. */
const COMMON = `
uniform vec3 uEye;
uniform vec2 uPitch;  // cos, sin
uniform vec2 uF;
uniform vec2 uRoll;
uniform float uAspect;
uniform vec2 uOff;
uniform vec2 uGridS;
uniform vec2 uGridO;
uniform vec2 uDepth;
uniform vec2 uCells;
uniform float uTime;
uniform vec2 uWindDir;
uniform float uWindAmt;
uniform float uGustAmt;
uniform vec4 uTrail[${TRAIL}];
uniform vec4 uRing[${RINGS}];
uniform float uReach;

// World → clip: pitch the view down, perspective, roll about the frame centre
// in square pixels, the Placement offsets, then the mapping onto the glyph
// grid (which hangs from the top of the frame and may run past its edges).
vec4 proj(vec3 w) {
    vec3 p = w - uEye;
    vec3 v = vec3(p.x, uPitch.x * p.y - uPitch.y * p.z, uPitch.y * p.y + uPitch.x * p.z);
    float cw = -v.z;
    vec2 xy = vec2(v.x * uF.x, v.y * uF.y);
    xy.x *= uAspect;
    xy = vec2(uRoll.x * xy.x - uRoll.y * xy.y, uRoll.y * xy.x + uRoll.x * xy.y);
    xy.x /= uAspect;
    xy += uOff * cw;
    xy = xy * uGridS + uGridO * cw;
    return vec4(xy, uDepth.x * cw + uDepth.y, cw);
}
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
// Gust field: two octaves of noise blowing downwind, stretched across it.
float gust(vec2 xz) {
    vec2 a = vec2(uWindDir.y, -uWindDir.x);
    vec2 q = vec2(dot(xz, uWindDir) * 0.16, dot(xz, a) * 0.07) - vec2(uTime * 0.55, 0.0);
    float n = vnoise(q) * 0.65 + vnoise(q * 2.3 + 7.1) * 0.35;
    return smoothstep(0.25, 0.85, n);
}
// Horizontal push on a blade rooted at xz (lean, in blade lengths) and the
// extra light that wind and touch put on it.
vec3 forces(vec2 xz) {
    float g = gust(xz);
    vec2 push = uWindDir * uWindAmt * (0.06 + g * uGustAmt * 0.9);
    float light = g * g * min(uWindAmt * 2.0, 1.0);
    for (int i = 0; i < ${TRAIL}; i++) {
        vec4 T = uTrail[i];
        if (T.z == 0.0) continue;
        vec2 d = xz - T.xy;
        float k = T.z * exp(-dot(d, d) / (uReach * uReach));
        push += d * inversesqrt(dot(d, d) + 1e-3) * k * 1.6;
        light += abs(k) * 1.5;
    }
    for (int i = 0; i < ${RINGS}; i++) {
        vec4 R = uRing[i];
        if (R.w <= 0.0) continue;
        vec2 d = xz - R.xy;
        float r = length(d);
        float b = (r - R.z) / 1.2;
        float band = exp(-b * b);
        push += d / max(r, 1e-3) * band * R.w * 1.6;
        light += band * R.w * 2.0;
    }
    return vec3(push, light);
}
float logDepth(float w) { return clamp(log2(max(w, 1.0)) / 9.5, 0.0, 1.0); }
`

const BLADE_LIB = `
uniform float uHeightK;
uniform float uEnt;
float growOf(float start) {
    if (uEnt >= 1e3) return 1.0;
    float t = clamp((uEnt - start) / 0.9, 0.0, 1.0) - 1.0;
    return 1.0 + t * t * (2.2 * t + 1.2);
}
// A blade bends from its root; the tip falls as it leans so its length holds.
vec3 bladeAt(float t, vec2 base, float H, vec2 lean) {
    float L2 = dot(lean, lean);
    vec2 off = lean * H * pow(t, 1.7);
    float y = H * t * inversesqrt(1.0 + 0.55 * L2 * t);
    return vec3(base.x + off.x, y, base.y + off.y);
}
vec2 leanOf(vec3 F, vec4 iA, vec4 iB) {
    float a = iA.w * 6.2832;
    vec2 lean = F.xy + vec2(cos(a), sin(a)) * iB.w;
    float l = length(lean);
    return l > 1.5 ? lean * (1.5 / l) : lean;
}
`

const BLADE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aV;   // side (−1, 1), t (0 root → 1 tip)
layout(location = 1) in vec4 iA;   // x, z, height, seed
layout(location = 2) in vec4 iB;   // width, colour jitter, grow start, natural lean
${COMMON}
${BLADE_LIB}
uniform vec3 uGrass;
uniform vec3 uTips;
out vec3 vCol;
out vec2 vG;
out float vD;
void main() {
    vec2 base = iA.xy;
    float H = iA.z * uHeightK * growOf(iB.z);
    vec3 F = forces(base);
    vec2 lean = leanOf(F, iA, iB);
    float t = aV.y;
    vec3 c0 = bladeAt(t, base, H, lean);
    vec3 c1 = bladeAt(min(t + 0.1, 1.0), base, H, lean);
    vec3 c2 = bladeAt(max(t - 0.1, 0.0), base, H, lean);
    vec3 toC = uEye - c0;
    vec3 side = normalize(vec3(-toC.z, 0.0, toC.x));
    float w = iB.x * pow(1.0 - t, 0.7);
    vec4 c = proj(c0 + side * aV.x * w * 0.5);
    vec4 pa = proj(c1);
    vec4 pb = proj(c2);
    vec2 d = (pa.xy / pa.w - pb.xy / pb.w) * uCells;
    float an = atan(d.y, d.x + 1e-9);
    vG = vec2(cos(2.0 * an), sin(2.0 * an));
    // Dark at the root, the field colour up the blade, warm light on the tips;
    // gusts and touch brighten it, distance fades it into the dusk.
    vec3 col = mix(uGrass * 0.22, uGrass, smoothstep(0.0, 0.75, t));
    col = mix(col, uTips, smoothstep(0.6, 1.0, t) * (0.25 + 0.6 * clamp(F.z, 0.0, 1.0)));
    // Most blades sit in shade; a few catch the light, and gusts light whole bands.
    col *= (0.16 + 1.1 * F.z) * (0.2 + 1.25 * iB.y * iB.y);
    // Fade into the dusk with distance, and darken the grass right under the lens.
    float fade = (0.15 + 0.85 * exp(-c.w / 16.0)) * (0.45 + 0.55 * smoothstep(0.4, 2.2, c.w));
    vCol = col * fade;
    vD = logDepth(c.w);
    gl_Position = c;
}`

const SCENE_FS = `#version 300 es
precision highp float;
uniform float uGain;
uniform float uPart;
in vec3 vCol;
in vec2 vG;
in float vD;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
void main() {
    o0 = vec4(min(vCol * uGain, vec3(1.0)), 1.0);
    o1 = vec4(vG * 0.5 + 0.5, vD, uPart / 8.0);
}`

/** Ground under and beyond the blades, out to the horizon. */
const GROUND_VS = `#version 300 es
precision highp float;
${COMMON}
out vec3 vW;
const vec2 Q[6] = vec2[6](vec2(-1, -1), vec2(1, -1), vec2(1, 1), vec2(-1, -1), vec2(1, 1), vec2(-1, 1));
void main() {
    vec2 q = Q[gl_VertexID] * 0.5 + 0.5;
    vW = vec3(mix(-${GROUND_FAR}.0, ${GROUND_FAR}.0, q.x), 0.0, mix(0.5, -${GROUND_FAR}.0, q.y));
    gl_Position = proj(vW);
}`
const GROUND_FS = `#version 300 es
precision highp float;
${COMMON}
uniform vec3 uGrass;
uniform vec3 uTips;
uniform float uGain;
in vec3 vW;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
void main() {
    vec3 F = forces(vW.xz);
    float w = length(vW - uEye);
    vec3 col = uGrass * (0.07 + 0.16 * F.z) + uTips * 0.05 * F.z;
    // The far field fades out before the horizon, where the dusk band takes over.
    col *= exp(-w / 70.0) * (0.75 + 0.5 * vnoise(vW.xz * 1.7));
    o0 = vec4(min(col * uGain, vec3(1.0)), 1.0);
    // Grain runs up the screen: distant grass reads as upright strokes.
    o1 = vec4(0.0, 0.5, logDepth(w), 1.0 / 8.0);
}`

/** Flowers sit on their blade's tip, so they ride the same wind and brush. */
const FLOWER_VS = `#version 300 es
precision highp float;
layout(location = 1) in vec4 iA;
layout(location = 2) in vec4 iB;
${COMMON}
${BLADE_LIB}
uniform vec3 uFlower;
uniform float uMinPx;
out vec3 vCol;
out vec2 vQ;
out float vD;
const vec2 Q[6] = vec2[6](vec2(-1, -1), vec2(1, -1), vec2(1, 1), vec2(-1, -1), vec2(1, 1), vec2(-1, 1));
void main() {
    vec2 q = Q[gl_VertexID];
    vec2 base = iA.xy;
    float g = growOf(iB.z + 0.25);
    float H = iA.z * uHeightK * growOf(iB.z);
    vec3 F = forces(base);
    vec3 tip = bladeAt(1.0, base, H, leanOf(F, iA, iB));
    vec4 c = proj(tip);
    // Radius in clip units (world size, or a floor of a few scene pixels),
    // made round in pixels on the glyph grid.
    float rs = clamp(0.024 * g * uF.y * uGridS.y, uMinPx * c.w, uMinPx * 2.4 * c.w) * step(0.05, g);
    c.xy += q * vec2(rs / uAspect * uGridS.x / uGridS.y, rs);
    vQ = q;
    float fade = 0.25 + 0.75 * exp(-c.w / 20.0);
    vCol = uFlower * (0.7 + 0.6 * iB.y) * (0.75 + 0.5 * F.z) * fade;
    vD = logDepth(c.w) - 0.01;
    gl_Position = c;
}`
const DISC_FS = `#version 300 es
precision highp float;
uniform float uGain;
uniform float uPart;
in vec3 vCol;
in vec2 vQ;
in float vD;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
void main() {
    float r = length(vQ);
    if (r > 1.0) discard;
    o0 = vec4(min(vCol * (1.15 - 0.5 * r) * uGain, vec3(1.0)), 1.0);
    o1 = vec4(0.5, 0.5, vD, uPart / 8.0);
}`

/** Fireflies (kind 0, placed on the GPU), seeds (kind 1) and the moon (kind 2). */
const SPRITE_VS = `#version 300 es
precision highp float;
layout(location = 1) in vec4 iS;   // seeds: x, y, z, alpha
${COMMON}
uniform int uKind;
uniform vec3 uCol;
uniform float uMinPx;
uniform float uTanH;
uniform float uFlyAlpha;
uniform vec3 uMoon;
out vec3 vCol;
out vec2 vQ;
out float vD;
const vec2 Q[6] = vec2[6](vec2(-1, -1), vec2(1, -1), vec2(1, 1), vec2(-1, -1), vec2(1, 1), vec2(-1, 1));
void main() {
    vec2 q = Q[gl_VertexID];
    vec3 p;
    float size;
    float b = 1.0;
    if (uKind == 0) {
        float s = float(gl_InstanceID);
        float h1 = h21(vec2(s, 1.7)), h2 = h21(vec2(s, 9.1)), h3 = h21(vec2(s, 4.3));
        float z = 2.6 + h2 * h2 * 13.0;
        p = vec3((h1 - 0.5) * 2.0 * z * uTanH * 0.9, 0.12 + h3 * h3 * 0.75, -z);
        float t = uTime * (0.35 + 0.3 * h3) + h1 * 40.0;
        p += vec3(sin(t * 1.3) * 0.5 + sin(t * 0.47) * 0.3, sin(t * 0.9 + 1.0) * 0.18, cos(t * 1.1) * 0.4);
        // Fireflies drift away from the brush.
        for (int i = 0; i < ${TRAIL}; i++) {
            vec4 T = uTrail[i];
            if (T.z == 0.0) continue;
            vec2 d = p.xz - T.xy;
            p.xz += d * inversesqrt(dot(d, d) + 1e-3) * abs(T.z) * 0.7 * exp(-dot(d, d) / (uReach * uReach * 1.6));
        }
        b = smoothstep(0.15, 0.9, 0.5 + 0.5 * sin(uTime * (1.1 + h2) * 1.6 + h3 * 30.0)) * uFlyAlpha;
        size = 0.016;
    } else if (uKind == 1) {
        p = iS.xyz;
        b = iS.w;
        size = 0.022;
    } else {
        p = uMoon;
        size = ${MOON_R}.0;
    }
    vec4 c = proj(p);
    float rs = max(size * uF.y * uGridS.y, uMinPx * c.w);
    c.xy += q * vec2(rs / uAspect * uGridS.x / uGridS.y, rs);
    vQ = q;
    vCol = uCol * b;
    vD = logDepth(c.w) - 0.02;
    if (b <= 0.002) c = vec4(2.0, 2.0, 2.0, 1.0);
    gl_Position = c;
}`
const MOON_FS = `#version 300 es
precision highp float;
uniform float uGain;
uniform float uTime;
in vec3 vCol;
in vec2 vQ;
in float vD;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
void main() {
    float r = length(vQ);
    if (r > 1.0) discard;
    // Limb darkening and maria, so the disc reads as a glyph moon, not a dot.
    float limb = sqrt(1.0 - r * r);
    float maria = smoothstep(0.45, 0.75, vnoise(vQ * 2.6 + 3.0)) * 0.45 + smoothstep(0.6, 0.85, vnoise(vQ * 6.0)) * 0.2;
    float l = (0.35 + 0.65 * limb) * (1.0 - maria);
    o0 = vec4(min(vCol * l * 1.25 * uGain, vec3(1.0)), 1.0);
    o1 = vec4(0.5, 0.5, 1.0, 3.0 / 8.0);
}`

const QUAD_VS = `#version 300 es
void main() {
    vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`

// One fragment per glyph cell: which glyph, and in what colour.
// Parts: 1 grass/ground, 2 flower, 3 moon, 4 firefly, 5 seed.
const CELL_FS = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uS0;
uniform sampler2D uS1;
uniform sampler2D uHalo;
uniform ivec2 uGrid;
uniform float uTime;
uniform float uShim;
uniform float uStars;
uniform vec2 uHzP;      // a point on the horizon, in square screen units
uniform vec2 uHzN;      // the horizon's upward normal (follows Angle)
uniform vec2 uCellNdc;  // cell size in NDC
uniform float uAspect;
uniform float uRowsPerNdc;
uniform float uSkyIn;
uniform vec3 uSky;
uniform vec3 uTips;
uniform float uGain;
out vec4 o;
const float PI = 3.14159265;
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
int lineG(float a, bool dbl) {
    a = mod(a, PI);
    int k = int(floor(a / (PI * 0.25) + 0.5)) % 4;
    if (dbl) return k == 0 ? 9 : k == 1 ? 8 : k == 2 ? 7 : 10;
    return k == 0 ? 5 : k == 1 ? 4 : k == 2 ? 3 : 6;
}
void main() {
    ivec2 c = ivec2(gl_FragCoord.xy);
    ivec2 b = c * 2;
    ivec2 hi = uGrid * 2 - 1;
    float cv[16];
    for (int j = 0; j < 4; j++)
        for (int i = 0; i < 4; i++)
            cv[j * 4 + i] = texelFetch(uS0, clamp(b + ivec2(i - 1, j - 1), ivec2(0), hi), 0).a;
    float gx = 0.0, gy = 0.0;
    for (int k = 0; k < 4; k++) {
        float w = (k == 1 || k == 2) ? 2.0 : 1.0;
        gx += w * (cv[k * 4 + 2] + cv[k * 4 + 3] - cv[k * 4] - cv[k * 4 + 1]);
        gy += w * (cv[8 + k] + cv[12 + k] - cv[k] - cv[4 + k]);
    }
    float inner = (cv[5] + cv[6] + cv[9] + cv[10]) * 0.25;
    vec3 col = vec3(0.0);
    vec2 gr = vec2(0.0);
    float dmin = 1.0, dmax = 0.0, part = 0.0, ws = 0.0;
    vec3 top = vec3(0.0);
    for (int k = 0; k < 4; k++) {
        ivec2 p = b + ivec2(k & 1, k >> 1);
        vec4 a = texelFetch(uS0, p, 0);
        vec4 s = texelFetch(uS1, p, 0);
        if (a.a > 0.5) {
            float pt = floor(s.w * 8.0 + 0.5);
            col += a.rgb;
            gr += s.xy * 2.0 - 1.0;
            dmin = min(dmin, s.z);
            dmax = max(dmax, s.z);
            if (pt > part) { part = pt; top = a.rgb; }
            ws += 1.0;
        }
    }
    vec2 cf = vec2(c);
    float seed = h12(cf * 1.7 + 3.1);
    float tick = floor(uTime * uShim + seed * 13.0);
    float hs = h12(cf + tick * vec2(17.31, 9.13));
    float h2 = h12(cf * 1.31 + tick * vec2(5.17, 13.7) + 41.0);
    int g = 0;
    vec3 tint = vec3(0.0);
    if (ws < 0.5 || inner < 0.12) {
        // Sky: twinkling stars, a dusk band of dashes over the horizon, and
        // drifting dust in the glow around the moon and fireflies.
        // Height above the horizon in cell rows, measured across the rolled line.
        vec2 sp = vec2((cf.x + 0.5) * uCellNdc.x - 1.0, 1.0 - (float(uGrid.y) - cf.y - 0.5) * uCellNdc.y);
        sp.x *= uAspect;
        float up = dot(sp - uHzP, uHzN) * uRowsPerNdc;
        vec3 halo = texelFetch(uHalo, c, 0).rgb;
        float hl = max(halo.r, max(halo.g, halo.b));
        float band = exp(-max(up, 0.0) / 3.2) * step(-0.5, up);
        float hb = h12(cf * 0.91 + floor(uTime * 0.4 + seed * 5.0) * 3.7);
        if (band > 0.08 && hb < band * 0.55) {
            g = hb < band * 0.18 ? 5 : 2;
            tint = mix(uSky, uTips, 0.55) * (0.1 + 0.32 * band) * uSkyIn;
        } else if (up > 1.5) {
            float hst = h12(cf * 0.37 + 11.0);
            float pr = uStars * 0.007 * smoothstep(1.5, 9.0, up);
            if (hst < pr) {
                float tw = 0.45 + 0.55 * sin(uTime * (0.8 + seed * 2.0) + seed * 40.0);
                g = hst < pr * 0.1 ? 21 : (hst < pr * 0.16 ? 14 : 1);
                tint = uSky * (0.25 + 0.5 * tw) * (g == 1 ? 0.8 : 1.2) * uSkyIn;
            } else if (hl > 0.015) {
                float col0 = h12(vec2(cf.x, 7.0));
                vec2 q = vec2(cf.x, cf.y - floor(uTime * (1.2 + col0 * 1.4) + col0 * 9.0));
                float hq = h12(q * 1.13 + 0.5);
                if (hq < 0.05 * smoothstep(0.015, 0.2, hl)) {
                    g = hq < 0.008 ? 17 : 1;
                    tint = halo / max(hl, 1e-4) * (0.45 + 0.4 * h12(q + 9.0));
                }
            }
        }
        o = vec4(tint, float(g) / 255.0);
        return;
    }
    col /= ws * uGain;
    gr /= ws;
    float ga = 0.5 * atan(gr.y, gr.x + 1e-9);
    float mx = max(col.r, max(col.g, col.b));
    float L = 0.6 * mx + 0.4 * dot(col, vec3(0.3, 0.5, 0.2));
    vec3 hue = col / max(mx, 1e-3);
    float glen = length(vec2(gx, gy)) / 12.0;
    bool sil = inner < 0.9 && glen > 0.22;
    bool dedge = (dmax - dmin) > 0.07;
    float br = L;
    if (part > 4.5) {
        // seed
        hue = top / max(max(top.r, max(top.g, top.b)), 1e-3);
        g = h2 < 0.75 ? 20 : 14;
        br = L * 1.4 + 0.25;
    } else if (part > 3.5) {
        // firefly
        hue = top / max(max(top.r, max(top.g, top.b)), 1e-3);
        g = L > 0.35 ? 18 : 17;
        br = L * 1.6 + 0.3;
    } else if (part > 2.5) {
        // moon: a dense ramp, edged with rings
        float r = L * 1.35 + (hs - 0.5) * 0.25;
        if (sil) g = h2 < 0.5 ? 19 : 15;
        else if (r < 0.2) g = h2 < 0.5 ? 1 : 2;
        else if (r < 0.38) g = h2 < 0.5 ? 9 : 15;
        else if (r < 0.6) g = h2 < 0.5 ? 15 : 17;
        else g = h2 < 0.6 ? 18 : 17;
    } else if (part > 1.5) {
        // flower heads
        hue = top / max(max(top.r, max(top.g, top.b)), 1e-3);
        float r = L * 1.3 + (hs - 0.5) * 0.3;
        g = r < 0.3 ? 15 : (h2 < 0.45 ? 16 : (h2 < 0.75 ? 17 : 19));
        br = L * 1.1 + 0.08;
    } else if (sil) {
        // A blade against the sky (or the horizon line): stroke along the edge.
        g = lineG(atan(gy, gx) + PI * 0.5, inner > 0.6);
        br = L * 0.95 + 0.06;
    } else {
        // Grass: strokes along each blade's lean; denser where it is lit.
        float r = L * 1.35 + (hs - 0.5) * 0.4;
        if (r < 0.07) g = h2 < 0.3 ? 1 : 0;
        else if (r < 0.16) g = h2 < 0.45 ? 1 : lineG(ga, false);
        else if (r < 0.42) g = h2 < 0.06 ? 12 : lineG(ga, false);
        else if (r < 0.7) g = h2 < 0.08 ? 11 : lineG(ga, dedge || h2 < 0.5);
        else g = h2 < 0.15 ? 12 : lineG(ga, true);
    }
    // Neighbouring glyphs differ in brightness, so a lit field sparkles.
    br *= 0.55 + 0.9 * h12(cf * 2.11 + tick * 0.53 + 17.0);
    tint = mix(hue, vec3(1.0), smoothstep(0.85, 1.6, br) * 0.3) * (0.12 + 0.62 * br);
    o = vec4(tint, float(g) / 255.0);
}`

const BLUR_FS = `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uOut;
uniform vec2 uStep;
out vec4 o;
void main() {
    vec2 uv = gl_FragCoord.xy / uOut;
    vec3 s = texture(uSrc, uv).rgb * 0.2042;
    s += (texture(uSrc, uv + uStep).rgb + texture(uSrc, uv - uStep).rgb) * 0.1802;
    s += (texture(uSrc, uv + uStep * 2.0).rgb + texture(uSrc, uv - uStep * 2.0).rgb) * 0.1238;
    s += (texture(uSrc, uv + uStep * 3.0).rgb + texture(uSrc, uv - uStep * 3.0).rgb) * 0.0663;
    s += (texture(uSrc, uv + uStep * 4.0).rgb + texture(uSrc, uv - uStep * 4.0).rgb) * 0.0276;
    o = vec4(s, 1.0);
}`

const FINAL_FS = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uCellTex;
uniform sampler2D uAtlas;
uniform sampler2D uG1;
uniform sampler2D uG2;
uniform ivec2 uGrid;
uniform ivec2 uCell;
uniform vec2 uRes;
uniform vec2 uGridPx;
uniform float uGlowA;
uniform float uGlowB;
uniform int uSplit;
out vec4 o;
void main() {
    vec2 dp = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
    ivec2 ct = ivec2(dp) / uCell;
    ivec2 cc = ivec2(ct.x, uGrid.y - 1 - ct.y);
    vec4 B = texelFetch(uCellTex, cc, 0);
    int gi = int(B.a * 255.0 + 0.5);
    ivec2 lp = ivec2(dp) - ct * uCell;
    vec3 ink = vec3(0.0);
    if (gi > 0) {
        int x0 = gi * uCell.x;
        // A one-pixel colour split across each glyph, as through a cheap lens.
        ink.r = texelFetch(uAtlas, ivec2(x0 + clamp(lp.x - uSplit, 0, uCell.x - 1), lp.y), 0).r;
        ink.g = texelFetch(uAtlas, ivec2(x0 + lp.x, lp.y), 0).r;
        ink.b = texelFetch(uAtlas, ivec2(x0 + clamp(lp.x + uSplit, 0, uCell.x - 1), lp.y), 0).r;
    }
    vec2 tuv = vec2(dp.x, uGridPx.y - dp.y) / uGridPx;
    vec3 glow = texture(uG1, tuv).rgb * uGlowA + texture(uG2, tuv).rgb * uGlowB;
    float gy = dot(glow, vec3(0.3, 0.5, 0.2));
    glow = max(mix(vec3(gy), glow, 1.5), 0.0);
    // Stroke centres run hot toward white; the halo keeps the cell's colour.
    float lum = max(B.r, max(B.g, B.b));
    float core = ink.g * ink.g * ink.g;
    vec3 col = B.rgb * ink * 1.15 + vec3(lum) * core * 0.45 + glow;
    col = 1.0 - exp(-col * 1.15);
    float a = clamp(max(col.r, max(col.g, col.b)), 0.0, 1.0);
    o = vec4(col, a);
}`

/* ------------------------------------------------------------ component */

interface Target {
    tex: WebGLTexture
    fbo: WebGLFramebuffer
    w: number
    h: number
}
interface Prog {
    p: WebGLProgram
    u: Record<string, WebGLUniformLocation | null>
}

/**
 * @framerSupportedLayoutWidth any
 * @framerSupportedLayoutHeight any
 * @framerIntrinsicWidth 1200
 * @framerIntrinsicHeight 800
 */
export default function GlyphMeadow({
    colors,
    background = "#000000",
    field,
    glyphSize = 5,
    scale = 50,
    look,
    placement,
    entrance,
    interaction,
    wind = 5,
    advanced,
    style,
}: GlyphMeadowProps) {
    const rootRef = useRef<HTMLDivElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)

    const settings = {
        colors: { ...DEFAULT_COLORS, ...colors },
        field: { ...DEFAULT_FIELD, ...field },
        glyphSize: num(glyphSize, DEFAULT_GLYPH_SIZE),
        scale: num(scale, DEFAULT_SCALE),
        look: { ...DEFAULT_LOOK, ...look },
        placement: { ...DEFAULT_PLACEMENT, ...placement },
        entrance: { ...DEFAULT_ENTRANCE, ...entrance },
        interaction: { ...DEFAULT_INTERACTION, ...interaction },
        wind: num(wind, DEFAULT_WIND),
        advanced: { ...DEFAULT_ADVANCED, ...advanced },
    }
    const settingsRef = useRef(settings)
    settingsRef.current = settings
    const wakeRef = useRef<() => void>(() => {})

    useEffect(() => {
        wakeRef.current()
    })

    useEffect(() => {
        const root = rootRef.current
        const canvas = canvasRef.current
        if (!root || !canvas) return

        /* ---------------------------------------------- GL */
        let gl: WebGL2RenderingContext | null = null
        let half = false
        let bladeP: Prog | null = null
        let groundP: Prog | null = null
        let flowerP: Prog | null = null
        let spriteP: Prog | null = null
        let moonP: Prog | null = null
        let cellP: Prog | null = null
        let blurP: Prog | null = null
        let finalP: Prog | null = null
        let bladeVao: WebGLVertexArrayObject | null = null
        let flowerVao: WebGLVertexArrayObject | null = null
        let seedVao: WebGLVertexArrayObject | null = null
        let quadVao: WebGLVertexArrayObject | null = null
        let bladeBuf: WebGLBuffer | null = null
        let flowerBuf: WebGLBuffer | null = null
        let seedBuf: WebGLBuffer | null = null
        const glBufs: WebGLBuffer[] = []
        let sceneFbo: WebGLFramebuffer | null = null
        let sceneTex: WebGLTexture[] = []
        let sceneDepth: WebGLRenderbuffer | null = null
        let cells: Target | null = null
        let g1a: Target | null = null
        let g1b: Target | null = null
        let g2a: Target | null = null
        let g2b: Target | null = null
        let atlasTex: WebGLTexture | null = null
        let atlasKey = ""
        const atlasCv = document.createElement("canvas")
        let lost = false
        const BLADE_SEGS = 6
        let bladeVerts = 0

        const shader = (g: WebGL2RenderingContext, type: number, src: string) => {
            const s = g.createShader(type) as WebGLShader
            g.shaderSource(s, src)
            g.compileShader(s)
            if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) || "shader")
            return s
        }
        const program = (g: WebGL2RenderingContext, vs: string, fs: string): Prog => {
            const p = g.createProgram() as WebGLProgram
            g.attachShader(p, shader(g, g.VERTEX_SHADER, vs))
            g.attachShader(p, shader(g, g.FRAGMENT_SHADER, fs))
            g.linkProgram(p)
            if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p) || "link")
            const u: Record<string, WebGLUniformLocation | null> = {}
            const n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS) as number
            for (let i = 0; i < n; i++) {
                const a = g.getActiveUniform(p, i)
                if (a) u[a.name.replace(/\[0\]$/, "")] = g.getUniformLocation(p, a.name)
            }
            return { p, u }
        }
        const tex = (w: number, h: number, linear: boolean, float: boolean) => {
            const g = gl as WebGL2RenderingContext
            const t = g.createTexture() as WebGLTexture
            g.bindTexture(g.TEXTURE_2D, t)
            const f = linear ? g.LINEAR : g.NEAREST
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, f)
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, f)
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE)
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE)
            if (float) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, w, h, 0, g.RGBA, g.HALF_FLOAT, null)
            else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null)
            return t
        }
        const target = (w: number, h: number, linear: boolean, float: boolean): Target => {
            const g = gl as WebGL2RenderingContext
            const t = tex(w, h, linear, float)
            const fbo = g.createFramebuffer() as WebGLFramebuffer
            g.bindFramebuffer(g.FRAMEBUFFER, fbo)
            g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0)
            g.clearColor(0, 0, 0, 0)
            g.clear(g.COLOR_BUFFER_BIT)
            return { tex: t, fbo, w, h }
        }
        const dropTarget = (t: Target | null) => {
            if (!t || !gl) return
            gl.deleteTexture(t.tex)
            gl.deleteFramebuffer(t.fbo)
        }

        const initGL = () => {
            gl = canvas.getContext("webgl2", {
                antialias: false,
                alpha: true,
                premultipliedAlpha: true,
                depth: false,
                stencil: false,
                powerPreference: "low-power",
                preserveDrawingBuffer: false,
            })
            if (!gl) return false
            const g = gl
            try {
                half = !!g.getExtension("EXT_color_buffer_float")
                bladeP = program(g, BLADE_VS, SCENE_FS)
                groundP = program(g, GROUND_VS, GROUND_FS)
                flowerP = program(g, FLOWER_VS, DISC_FS)
                spriteP = program(g, SPRITE_VS, DISC_FS)
                moonP = program(g, SPRITE_VS, MOON_FS)
                cellP = program(g, QUAD_VS, CELL_FS)
                blurP = program(g, QUAD_VS, BLUR_FS)
                finalP = program(g, QUAD_VS, FINAL_FS)
            } catch (e) {
                console.warn("GlyphMeadow:", e)
                gl = null
                return false
            }
            glBufs.length = 0
            // Blade strip as triangles: (segments × 2) quads up the blade.
            const v: number[] = []
            for (let i = 0; i < BLADE_SEGS; i++) {
                const t0 = i / BLADE_SEGS
                const t1 = (i + 1) / BLADE_SEGS
                v.push(-1, t0, 1, t0, -1, t1, 1, t0, 1, t1, -1, t1)
            }
            bladeVerts = v.length / 2
            const mkInst = (vao: WebGLVertexArrayObject, buf: WebGLBuffer) => {
                g.bindVertexArray(vao)
                g.bindBuffer(g.ARRAY_BUFFER, buf)
                g.enableVertexAttribArray(1)
                g.vertexAttribPointer(1, 4, g.FLOAT, false, 32, 0)
                g.vertexAttribDivisor(1, 1)
                g.enableVertexAttribArray(2)
                g.vertexAttribPointer(2, 4, g.FLOAT, false, 32, 16)
                g.vertexAttribDivisor(2, 1)
            }
            bladeVao = g.createVertexArray() as WebGLVertexArrayObject
            g.bindVertexArray(bladeVao)
            const vb = g.createBuffer() as WebGLBuffer
            glBufs.push(vb)
            g.bindBuffer(g.ARRAY_BUFFER, vb)
            g.bufferData(g.ARRAY_BUFFER, new Float32Array(v), g.STATIC_DRAW)
            g.enableVertexAttribArray(0)
            g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0)
            bladeBuf = g.createBuffer() as WebGLBuffer
            glBufs.push(bladeBuf)
            mkInst(bladeVao, bladeBuf)
            flowerVao = g.createVertexArray() as WebGLVertexArrayObject
            flowerBuf = g.createBuffer() as WebGLBuffer
            glBufs.push(flowerBuf)
            mkInst(flowerVao, flowerBuf)
            seedVao = g.createVertexArray()
            g.bindVertexArray(seedVao)
            seedBuf = g.createBuffer() as WebGLBuffer
            glBufs.push(seedBuf)
            g.bindBuffer(g.ARRAY_BUFFER, seedBuf)
            g.bufferData(g.ARRAY_BUFFER, seedData.byteLength, g.DYNAMIC_DRAW)
            g.enableVertexAttribArray(1)
            g.vertexAttribPointer(1, 4, g.FLOAT, false, 16, 0)
            g.vertexAttribDivisor(1, 1)
            quadVao = g.createVertexArray()
            g.bindVertexArray(null)
            layoutKey = ""
            atlasKey = ""
            atlasTex = null
            sceneFbo = null
            sceneTex = []
            sceneDepth = null
            cells = g1a = g1b = g2a = g2b = null
            buffersDirty = true
            return true
        }

        /* ---------------------------------------------- state */
        let lw = 1 // layout size, CSS px
        let lh = 1
        let shown = 1
        let quality = 1
        let raiseLocked = false
        let lastRaise = -1e9
        let buffersDirty = true
        let Wd = 1 // device px
        let Hd = 1
        let D = 1
        let cw = 6
        let ch = 9
        let cols = 1
        let rows = 1
        let layoutKey = ""
        let bufKey = ""
        let bladeCount = 0
        let flowerCount = 0

        let clock = 0 // real seconds
        let life = 0 // wind clock, advances with Wind
        let entranceStart = -1
        let inView = false
        let visible = !document.hidden
        let reduced = false

        // Pointer as a 0–1 share of the frame.
        let ptrX = 0
        let ptrY = 0
        let ptrIn = false
        let ptrMoved = false
        let pu = 0.5
        let pv = 0.5
        let rect = { left: 0, top: 0, width: 1, height: 1 }
        let rectDirty = true
        let downX = 0
        let downY = 0
        let downT = 0
        let downId = -1

        // Brush: slot 0 follows the cursor; the rest are stamps it leaves behind.
        const trail = new Float32Array(TRAIL * 4)
        const stamps: { x: number; z: number; t0: number }[] = []
        let liveAmt = 0
        let liveX = 0
        let liveZ = 0
        let lastStampX = 1e9
        let lastStampZ = 1e9
        let lastStampT = -1e9
        const ringU = new Float32Array(RINGS * 4)
        const rings: { x: number; z: number; t0: number }[] = []
        // Seeds: x, y, z, alpha for the GPU; velocity and birth on the side.
        const seedData = new Float32Array(MAX_SEEDS * 4)
        const seedVel = new Float32Array(MAX_SEEDS * 3)
        const seedT0 = new Float32Array(MAX_SEEDS).fill(-1e9)
        let seedNext = 0
        let seedsAlive = 0

        // Camera, written by camera() and read by the pointer inversion.
        let pF0 = 1
        let pF1 = 1
        let pitchC = 1
        let pitchS = 0
        let rollC = 1
        let rollS = 0
        let offX = 0
        let offY = 0
        let aspect = REF_ASPECT
        let tanH = 1
        let tanV = 1
        const hit = { x: 0, z: 0 }

        let raf = 0
        let running = false
        let inFrame = false
        let again = false
        let lastRaf = 0
        let lastDraw = 0
        let tick = 0
        const gaps = new Float32Array(15)
        const gapSort = new Float32Array(15)
        let gapN = 0
        let gapI = 0
        const lags = new Float32Array(9)
        const lagSort = new Float32Array(9)
        let lagN = 0
        let lagI = 0
        let slowFrames = 0
        let quickTime = 0
        let dirty = true
        const median = (src: Float32Array, scratch: Float32Array, n: number) => {
            scratch.set(src)
            const view = scratch.subarray(0, n)
            view.sort()
            return view[n >> 1]
        }

        /* ---------------------------------------------- buffers */
        const buffers = () => {
            const g = gl
            if (!g) return
            const s = settingsRef.current
            const dpr = Math.min(clamp(num(s.advanced.maxDpr, 2), 0.5, 2), window.devicePixelRatio || 1)
            D = Math.max(0.5, dpr * shown * quality)
            if (lw * lh * D * D > PIXEL_BUDGET) D = Math.sqrt(PIXEL_BUDGET / Math.max(1, lw * lh))
            Wd = Math.max(1, Math.round(lw * D))
            Hd = Math.max(1, Math.round(lh * D))
            if (canvas.width !== Wd) canvas.width = Wd
            if (canvas.height !== Hd) canvas.height = Hd
            // Glyphs are sized at the reference frame and shrink with it, and
            // snap to whole device pixels so they never beat against the screen.
            const k = Math.min(lh, lw / REF_ASPECT) / REF_H
            const gs = clamp(num(s.glyphSize, DEFAULT_GLYPH_SIZE), 4, 40)
            ch = Math.max(4, Math.round(gs * k * D))
            cw = Math.max(3, Math.round(gs * clamp(num(s.advanced.glyphAspect, 0.66), 0.4, 1.2) * k * D))
            cols = Math.ceil(Wd / cw)
            rows = Math.ceil(Hd / ch)

            if (sceneFbo) g.deleteFramebuffer(sceneFbo)
            for (const t of sceneTex) g.deleteTexture(t)
            if (sceneDepth) g.deleteRenderbuffer(sceneDepth)
            const sw = cols * 2
            const sh = rows * 2
            sceneTex = [tex(sw, sh, false, false), tex(sw, sh, false, false)]
            sceneDepth = g.createRenderbuffer()
            g.bindRenderbuffer(g.RENDERBUFFER, sceneDepth)
            g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT16, sw, sh)
            sceneFbo = g.createFramebuffer()
            g.bindFramebuffer(g.FRAMEBUFFER, sceneFbo)
            g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, sceneTex[0], 0)
            g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT1, g.TEXTURE_2D, sceneTex[1], 0)
            g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, sceneDepth)

            dropTarget(cells)
            dropTarget(g1a)
            dropTarget(g1b)
            dropTarget(g2a)
            dropTarget(g2b)
            cells = target(cols, rows, false, false)
            g1a = target(cols, rows, true, half)
            g1b = target(cols, rows, true, half)
            const hw = Math.max(1, Math.ceil(cols / 2))
            const hh = Math.max(1, Math.ceil(rows / 2))
            g2a = target(hw, hh, true, half)
            g2b = target(hw, hh, true, half)
            if (half && g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) {
                half = false
                buffers()
                return
            }
            g.bindFramebuffer(g.FRAMEBUFFER, null)
            const key = `${cw}x${ch}`
            if (key !== atlasKey) {
                atlasKey = key
                drawAtlas(atlasCv, cw, ch)
                if (!atlasTex) atlasTex = tex(1, 1, false, false)
                g.bindTexture(g.TEXTURE_2D, atlasTex)
                g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false)
                g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, atlasCv)
            }
            buffersDirty = false
        }

        /* ---------------------------------------------- camera */
        const camera = () => {
            const s = settingsRef.current
            const A = s.advanced
            const P = s.placement
            aspect = lw / lh
            const lens = (clamp(num(A.lens, 40), 15, 80) * Math.PI) / 180
            const focal = 1 / Math.tan(lens / 2)
            // Contain: below the reference aspect the view widens vertically
            // (more sky and foreground) rather than losing the field's sides.
            // Scale below 100 % zooms out of the same world.
            const fit = Math.min(1, aspect / REF_ASPECT)
            const zoom = focal * fit * (clamp(num(s.scale, 100), 50, 100) / 100)
            pF0 = zoom / aspect
            pF1 = zoom
            tanH = 1 / pF0
            tanV = 1 / pF1
            const pitch = (clamp(num(A.elevation, 4) + num(P.tilt, 0), -10, 60) * Math.PI) / 180
            pitchC = Math.cos(pitch)
            pitchS = Math.sin(pitch)
            const ang = (num(P.angle, 0) * Math.PI) / 180
            rollC = Math.cos(ang)
            rollS = Math.sin(ang)
            offX = (2 * num(P.x, 0)) / 100
            offY = (-2 * num(P.y, 0)) / 100
            return pitch
        }

        /**
         * Where the cursor's ray meets the grass, through the live camera. The
         * ray is cut at mid-blade height, not the ground: at the cursor you see
         * the middle of blades rooted nearer the camera, so cutting at the
         * ground would part grass that shows up above the pointer.
         */
        const pointerOnGround = (u: number, v: number, out: { x: number; z: number }) => {
            const S = settingsRef.current
            const planeY = Math.min(CAM_H * 0.75, 0.24 * (0.25 + 0.15 * clamp(num(S.field.height, 5), 0, 10)))
            let x = 2 * u - 1 - offX
            let y = 1 - 2 * v - offY
            x *= aspect
            const rx = rollC * x + rollS * y
            const ry = -rollS * x + rollC * y
            const dx = rx / aspect / pF0
            const dy = ry / pF1
            const wy = pitchC * dy - pitchS
            const wz = -pitchS * dy - pitchC
            if (wy > -0.02) return false
            const t = (planeY - CAM_H) / wy
            if (t > FIELD_FAR * 1.5) return false
            out.x = dx * t
            out.z = wz * t
            return true
        }

        /* ---------------------------------------------- field layout */
        // Rows step back geometrically and blades space out with distance, so
        // the field has the same density on screen from the near grass to the
        // horizon, and only as wide as the view needs.
        const layout = (pitch: number) => {
            const s = settingsRef.current
            const F = s.field
            const P = s.placement
            const bottom = pitch + Math.atan(tanV * 1.25)
            const zStart = Math.max(0.3, Math.min(1.3, (0.55 * CAM_H) / Math.tan(Math.min(1.45, bottom))))
            const cover = (Math.abs(num(P.angle, 0)) > 0.5 ? Math.hypot(tanH, tanV) : tanH) * (1.18 + Math.abs(num(P.x, 0)) / 25)
            const sp = 0.075 - 0.0058 * clamp(num(F.blades, 5), 0, 10)
            // Flowers per screen area stay put when the grass thickens.
            const flowerShare = (clamp(num(F.flowers, 4), 0, 10) / 10) * 0.12 * Math.min(1, (sp / 0.046) ** 2)
            const seed = Math.round(num(s.advanced.seed, 7))
            const dur = Math.max(0.2, num(s.entrance.duration, 3))
            const key = [zStart.toFixed(2), cover.toFixed(2), sp.toFixed(4), flowerShare.toFixed(3), seed, dur.toFixed(2)].join("|")
            if (key === layoutKey) return
            layoutKey = key
            const rnd = mulberry(seed * 7919 + 13)
            const blades: number[] = []
            const flowers: number[] = []
            const lzF = Math.log(FIELD_FAR / zStart)
            for (let z = zStart; z < FIELD_FAR && blades.length / 8 < MAX_BLADES; z *= 1 + sp) {
                const hw = z * cover + 0.6
                const dx = sp * z
                const n = Math.ceil((2 * hw) / dx)
                for (let i = 0; i < n; i++) {
                    const x = -hw + (i + rnd()) * dx
                    const zz = z * (1 + sp * (rnd() - 0.5))
                    const h = 0.32 + 0.42 * rnd() * rnd() + 0.1 * rnd()
                    const sd = rnd()
                    // Blades widen with distance so far rows still cover the ground.
                    const w = 0.016 + 0.0026 * zz
                    const jit = rnd()
                    // The field grows in from the front, with a little scatter.
                    const start = (Math.log(zz / zStart) / lzF) * dur * 0.6 + rnd() * dur * 0.15
                    const lean0 = 0.12 + 0.36 * rnd()
                    blades.push(x, -zz, h, sd, w, jit, start, lean0)
                    if (rnd() < flowerShare && zz < 14) flowers.push(x, -zz, h * 1.08, sd, w, jit, start, lean0)
                }
            }
            bladeCount = blades.length / 8
            flowerCount = flowers.length / 8
            const g = gl
            if (!g) return
            g.bindBuffer(g.ARRAY_BUFFER, bladeBuf)
            g.bufferData(g.ARRAY_BUFFER, new Float32Array(blades), g.STATIC_DRAW)
            g.bindBuffer(g.ARRAY_BUFFER, flowerBuf)
            g.bufferData(g.ARRAY_BUFFER, new Float32Array(flowers.length ? flowers : [0, 0, 0, 0, 0, 0, 0, 0]), g.STATIC_DRAW)
        }

        /* ---------------------------------------------- observers */
        const ro = new ResizeObserver((entries) => {
            const e = entries[0]
            if (!e) return
            lw = Math.max(1, e.contentRect.width)
            lh = Math.max(1, e.contentRect.height)
            const r = root.getBoundingClientRect()
            shown = clamp(r.width / lw, 1, 2)
            rect = { left: r.left, top: r.top, width: r.width, height: r.height }
            buffersDirty = true
            wake()
        })
        ro.observe(root)
        const io = new IntersectionObserver(
            (entries) => {
                inView = entries[0]?.isIntersecting ?? false
                if (inView && entranceStart < 0) entranceStart = clock
                if (inView) wake()
            },
            { threshold: 0.01 }
        )
        io.observe(root)
        const onVis = () => {
            visible = !document.hidden
            if (visible) wake()
        }
        document.addEventListener("visibilitychange", onVis)
        const onScroll = () => {
            rectDirty = true
        }
        window.addEventListener("scroll", onScroll, true)
        const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
        reduced = mq.matches
        const onMq = () => {
            reduced = mq.matches
            wake()
        }
        mq.addEventListener?.("change", onMq)

        /* ---------------------------------------------- pointer */
        const onMove = (e: PointerEvent) => {
            ptrX = e.clientX
            ptrY = e.clientY
            ptrIn = true
            ptrMoved = true
            wake()
        }
        const onDown = (e: PointerEvent) => {
            ptrX = downX = e.clientX
            ptrY = downY = e.clientY
            downT = clock
            downId = e.pointerId
            ptrIn = true
            ptrMoved = true
            wake()
        }
        const onUp = (e: PointerEvent) => {
            if (e.pointerId === downId && clock - downT < 0.5 && Math.hypot(e.clientX - downX, e.clientY - downY) < 10) tapAt(e.clientX, e.clientY)
            downId = -1
            if (e.pointerType !== "mouse") ptrIn = false
            wake()
        }
        const onLeave = () => {
            ptrIn = false
            wake()
        }
        root.addEventListener("pointermove", onMove)
        root.addEventListener("pointerdown", onDown)
        root.addEventListener("pointerup", onUp)
        root.addEventListener("pointerleave", onLeave)
        root.addEventListener("pointercancel", onLeave)

        const tapAt = (x: number, y: number) => {
            const s = settingsRef.current
            if (!s.interaction.tap || reduced) return
            const r = root.getBoundingClientRect()
            const u = (x - r.left) / (r.width || 1)
            const v = (y - r.top) / (r.height || 1)
            const h = { x: 0, z: 0 }
            if (!pointerOnGround(u, v, h)) return
            if (rings.length >= RINGS) rings.shift()
            rings.push({ x: h.x, z: h.z, t0: clock })
            // Seeds lift off the grass around the tap and drift downwind.
            const rnd = mulberry(Math.floor(clock * 1000) + 17)
            const wa = (num(s.advanced.windAngle, 70) * Math.PI) / 180
            for (let i = 0; i < SEEDS_PER_TAP; i++) {
                const k = seedNext
                seedNext = (seedNext + 1) % MAX_SEEDS
                const a = rnd() * Math.PI * 2
                const rr = Math.sqrt(rnd()) * 1.1
                seedData[k * 4] = h.x + Math.cos(a) * rr
                seedData[k * 4 + 1] = 0.35 + rnd() * 0.35
                seedData[k * 4 + 2] = h.z + Math.sin(a) * rr
                seedData[k * 4 + 3] = 0
                seedVel[k * 3] = Math.cos(a) * 0.5 + Math.sin(wa) * 0.4
                seedVel[k * 3 + 1] = 0.7 + rnd() * 1.1
                seedVel[k * 3 + 2] = Math.sin(a) * 0.5 - Math.cos(wa) * 0.4
                seedT0[k] = clock + rnd() * 0.25
            }
            wake()
        }

        /* ---------------------------------------------- loop */
        const frame = (now: number) => {
            inFrame = true
            again = false
            raf = 0
            const gap = lastRaf ? now - lastRaf : 0
            lastRaf = now
            if (gap > 0 && gap < 100) {
                gaps[gapI] = gap
                gapI = (gapI + 1) % gaps.length
                gapN = Math.min(gapN + 1, gaps.length)
            }
            // Pace by vsync count: every frame at 60 Hz, every other at 120 Hz.
            const period = gapN >= 5 ? median(gaps, gapSort, gapN) : 16.7
            const every = Math.max(1, Math.floor(16.7 / period + 0.1))
            tick++
            if (tick % every !== 0 && !dirty) {
                inFrame = false
                raf = requestAnimationFrame(frame)
                return
            }
            const dtMs = lastDraw ? now - lastDraw : 16.7
            if (lastDraw && dtMs < 200) {
                lags[lagI] = dtMs / (every * period)
                lagI = (lagI + 1) % lags.length
                lagN = Math.min(lagN + 1, lags.length)
            }
            lastDraw = now
            const dt = clamp(dtMs / 1000, 0, 1 / 20)
            const moving = step(dt)
            // Nothing to draw until the frame has a size (avoids NaN layouts).
            if (lw > 1 && lh > 1) draw()
            dirty = false
            adapt(dt)
            inFrame = false
            if (moving || again) raf = requestAnimationFrame(frame)
            else {
                running = false
                lastRaf = 0
                lastDraw = 0
            }
        }

        /** Lowers resolution when frames run long, wins it back when quick. */
        const adapt = (dt: number) => {
            if (lagN < lags.length) return
            const lag = median(lags, lagSort, lagN)
            if (lag > 1.35) {
                slowFrames++
                quickTime = 0
                if (slowFrames > 20 && quality > 0.6) {
                    if (clock - lastRaise < 3) raiseLocked = true
                    quality = Math.max(0.6, quality - 0.1)
                    slowFrames = 0
                    lagN = 0
                    buffersDirty = true
                }
            } else {
                slowFrames = 0
                if (lag < 1.1) quickTime += dt
                if (quickTime > 4 && quality < 1 && !raiseLocked) {
                    quality = Math.min(1, quality + 0.1)
                    lastRaise = clock
                    quickTime = 0
                    lagN = 0
                    buffersDirty = true
                }
            }
        }

        const wake = () => {
            dirty = true
            if (inFrame) {
                again = true
                return
            }
            if (running || lost || !gl) return
            if (!inView || !visible) return
            running = true
            raf = requestAnimationFrame(frame)
        }
        wakeRef.current = wake

        const entT = () => {
            const s = settingsRef.current
            if (!s.entrance.animate || reduced) return 1e4
            if (entranceStart < 0) return -1
            return clock - entranceStart - Math.max(0, num(s.entrance.delay, 0))
        }

        /** Advances every clock; returns whether anything still moves. */
        const step = (dt: number) => {
            const s = settingsRef.current
            clock += dt
            let moving = false
            const rate = reduced ? 0 : clamp(s.wind, 0, 10) / 5
            if (rate > 0) {
                life += dt * rate
                moving = true
            }
            const e = entT()
            if (e < Math.max(0.2, num(s.entrance.duration, 3)) + 1.5) moving = true

            // The frame's on-screen box is re-read (once a frame) whenever the
            // pointer moved: hosts like Framer rescale or move the preview
            // ("shown at 47%") without a resize or scroll, which left a cached
            // rect mapping the cursor through the wrong scale.
            if (ptrMoved || rectDirty) {
                const r = root.getBoundingClientRect()
                rect = { left: r.left, top: r.top, width: r.width, height: r.height }
                rectDirty = false
                pu = (ptrX - rect.left) / (rect.width || 1)
                pv = (ptrY - rect.top) / (rect.height || 1)
                ptrMoved = false
            }

            // Brush: the live slot eases in under the cursor in ~100 ms, and
            // stamps left behind spring the grass back with a small overshoot.
            const I = s.interaction
            const onGround = I.brush && !reduced && ptrIn && pointerOnGround(pu, pv, hit)
            const target = onGround ? 1 : 0
            const k = 1 - Math.exp(-dt / 0.1)
            liveAmt += (target - liveAmt) * k
            if (onGround) {
                liveX = hit.x
                liveZ = hit.z
                const moved = Math.hypot(hit.x - lastStampX, hit.z - lastStampZ)
                if (moved > 0.35 || (moved > 0.08 && clock - lastStampT > 0.06)) {
                    if (stamps.length >= TRAIL - 1) stamps.shift()
                    stamps.push({ x: hit.x, z: hit.z, t0: clock })
                    lastStampX = hit.x
                    lastStampZ = hit.z
                    lastStampT = clock
                }
            }
            if (Math.abs(target - liveAmt) > 1e-3) moving = true
            else liveAmt = target
            trail.fill(0)
            trail[0] = liveX
            trail[1] = liveZ
            trail[2] = liveAmt
            for (let i = stamps.length - 1; i >= 0; i--) {
                if (clock - stamps[i].t0 > 2.4) stamps.splice(i, 1)
            }
            for (let i = 0; i < stamps.length; i++) {
                const age = clock - stamps[i].t0
                trail[(i + 1) * 4] = stamps[i].x
                trail[(i + 1) * 4 + 1] = stamps[i].z
                trail[(i + 1) * 4 + 2] = Math.exp(-age / 0.45) * Math.cos(age * 5.2) * 0.85
                moving = true
            }
            // Gust rings roll out from taps.
            ringU.fill(0)
            for (let i = rings.length - 1; i >= 0; i--) if (clock - rings[i].t0 > RING_LIFE) rings.splice(i, 1)
            for (let i = 0; i < rings.length; i++) {
                const age = clock - rings[i].t0
                ringU[i * 4] = rings[i].x
                ringU[i * 4 + 1] = rings[i].z
                ringU[i * 4 + 2] = age * RING_SPEED
                ringU[i * 4 + 3] = Math.exp(-age / 1.1) * Math.min(1, age * 8)
                moving = true
            }
            // Seeds: lift, drift downwind, wander, fade.
            seedsAlive = 0
            const wa = (num(s.advanced.windAngle, 70) * Math.PI) / 180
            const wx = Math.sin(wa) * (0.15 + 0.12 * rate)
            const wz = -Math.cos(wa) * (0.15 + 0.12 * rate)
            for (let i = 0; i < MAX_SEEDS; i++) {
                const age = clock - seedT0[i]
                if (age > SEED_LIFE || age < -1) {
                    seedData[i * 4 + 3] = 0
                    continue
                }
                seedsAlive++
                if (age < 0) continue
                const o = i * 4
                const v = i * 3
                seedVel[v] += (wx - seedVel[v]) * dt * 0.6
                seedVel[v + 1] += (0.22 - seedVel[v + 1]) * dt * 0.8
                seedVel[v + 2] += (wz - seedVel[v + 2]) * dt * 0.6
                const wob = Math.sin(clock * 2.1 + i * 1.7) * 0.25
                seedData[o] += (seedVel[v] + wob) * dt
                seedData[o + 1] += seedVel[v + 1] * dt
                seedData[o + 2] += (seedVel[v + 2] + Math.cos(clock * 1.7 + i) * 0.15) * dt
                seedData[o + 3] = Math.min(1, age * 3) * Math.min(1, (SEED_LIFE - age) / 1.5)
            }
            if (seedsAlive) moving = true
            return moving || dirty
        }

        /* ---------------------------------------------- draw */
        const DB2 = [0x8ce0, 0x8ce1] // COLOR_ATTACHMENT0, 1
        const DB1 = [0x8ce0]
        const ZERO4 = new Float32Array(4)

        const setCommon = (g: WebGL2RenderingContext, u: Record<string, WebGLUniformLocation | null>) => {
            const s = settingsRef.current
            g.uniform3f(u.uEye, 0, CAM_H, 0)
            g.uniform2f(u.uPitch, pitchC, pitchS)
            g.uniform2f(u.uF, pF0, pF1)
            g.uniform2f(u.uRoll, rollC, rollS)
            g.uniform1f(u.uAspect, aspect)
            g.uniform2f(u.uOff, offX, offY)
            const Gw = cols * cw
            const Gh = rows * ch
            g.uniform2f(u.uGridS, Wd / Gw, Hd / Gh)
            g.uniform2f(u.uGridO, Wd / Gw - 1, 1 - Hd / Gh)
            const n = 0.05
            const f = GROUND_FAR * 1.5
            g.uniform2f(u.uDepth, (f + n) / (f - n), (-2 * f * n) / (f - n))
            g.uniform2f(u.uCells, cols, rows)
            g.uniform1f(u.uTime, life)
            const wa = (num(s.advanced.windAngle, 70) * Math.PI) / 180
            g.uniform2f(u.uWindDir, Math.sin(wa), -Math.cos(wa))
            g.uniform1f(u.uWindAmt, reduced ? 0 : clamp(s.wind, 0, 10) / 10)
            g.uniform1f(u.uGustAmt, clamp(num(s.advanced.gusts, 5), 0, 10) / 5)
            g.uniform4fv(u.uTrail, trail)
            g.uniform4fv(u.uRing, ringU)
            g.uniform1f(u.uReach, 0.35 + 0.17 * clamp(num(s.interaction.reach, 5), 0, 10))
            g.uniform1f(u.uGain, SCENE_GAIN)
        }

        const blurPass = (bu: Record<string, WebGLUniformLocation | null>, src: Target, dst: Target, sx: number, sy: number) => {
            const g = gl as WebGL2RenderingContext
            g.bindFramebuffer(g.FRAMEBUFFER, dst.fbo)
            g.viewport(0, 0, dst.w, dst.h)
            g.bindTexture(g.TEXTURE_2D, src.tex)
            g.uniform2f(bu.uOut, dst.w, dst.h)
            g.uniform2f(bu.uStep, sx, sy)
            g.drawArrays(g.TRIANGLES, 0, 3)
        }

        const draw = () => {
            const g = gl
            if (!g || lost) return
            // Glyph size, aspect and pixel ratio size the buffers.
            const S0 = settingsRef.current
            const bk = `${S0.glyphSize}|${S0.advanced.glyphAspect}|${S0.advanced.maxDpr}`
            if (bk !== bufKey) {
                bufKey = bk
                buffersDirty = true
            }
            if (buffersDirty) buffers()
            const pitch = camera()
            layout(pitch)
            if (!bladeP || !groundP || !flowerP || !spriteP || !moonP || !cellP || !blurP || !finalP) return
            if (!sceneFbo || !cells || !g1a || !g1b || !g2a || !g2b || !atlasTex) return
            const s = settingsRef.current
            const C = s.colors
            const e = entT()
            const grassRGB = rgbOf(C.grass)
            const tipsRGB = rgbOf(C.tips)
            const skyIn = e >= 1e4 ? 1 : clamp((e - 0.2) / 1.2, 0, 1)
            const minPx = 1.6 / Math.max(1, rows) // sprites keep ≥ ~1.6 scene px

            /* scene */
            g.bindFramebuffer(g.FRAMEBUFFER, sceneFbo)
            g.drawBuffers(DB2)
            g.viewport(0, 0, cols * 2, rows * 2)
            g.clearBufferfv(g.COLOR, 0, ZERO4)
            g.clearBufferfv(g.COLOR, 1, ZERO4)
            g.clearDepth(1)
            g.clear(g.DEPTH_BUFFER_BIT)
            g.enable(g.DEPTH_TEST)
            g.depthFunc(g.LEQUAL)
            g.disable(g.BLEND)
            g.disable(g.CULL_FACE)

            // Moon first, pushed to the back of the depth range.
            g.useProgram(moonP.p)
            setCommon(g, moonP.u)
            g.uniform1i(moonP.u.uKind, 2)
            const sky = rgbOf(C.sky)
            const moonK = 0.55 + 0.45 * skyIn
            g.uniform3f(moonP.u.uCol, (0.55 + 0.45 * sky[0]) * moonK * skyIn, (0.55 + 0.45 * sky[1]) * moonK * skyIn, (0.55 + 0.45 * sky[2]) * moonK * skyIn)
            g.uniform1f(moonP.u.uMinPx, 0)
            // Fixed in the world, up over the far field, left of centre.
            g.uniform3f(moonP.u.uMoon, -0.27 * MOON_DIST, CAM_H + Math.tan((9 * Math.PI) / 180) * MOON_DIST, -MOON_DIST)
            g.bindVertexArray(quadVao)
            if (skyIn > 0) g.drawArrays(g.TRIANGLES, 0, 6)

            g.useProgram(groundP.p)
            setCommon(g, groundP.u)
            g.uniform3fv(groundP.u.uGrass, grassRGB)
            g.uniform3fv(groundP.u.uTips, tipsRGB)
            g.drawArrays(g.TRIANGLES, 0, 6)

            const heightK = 0.25 + 0.15 * clamp(num(s.field.height, 5), 0, 10)
            const ent = e >= 1e4 ? 1e3 : e
            g.useProgram(bladeP.p)
            setCommon(g, bladeP.u)
            g.uniform3fv(bladeP.u.uGrass, grassRGB)
            g.uniform3fv(bladeP.u.uTips, tipsRGB)
            g.uniform1f(bladeP.u.uHeightK, heightK)
            g.uniform1f(bladeP.u.uEnt, ent)
            g.uniform1f(bladeP.u.uPart, 1)
            g.bindVertexArray(bladeVao)
            if (bladeCount) g.drawArraysInstanced(g.TRIANGLES, 0, bladeVerts, bladeCount)

            if (flowerCount && s.field.flowers > 0) {
                g.useProgram(flowerP.p)
                setCommon(g, flowerP.u)
                g.uniform3fv(flowerP.u.uFlower, rgbOf(C.flowers))
                g.uniform1f(flowerP.u.uHeightK, heightK)
                g.uniform1f(flowerP.u.uEnt, ent)
                g.uniform1f(flowerP.u.uMinPx, minPx)
                g.uniform1f(flowerP.u.uPart, 2)
                g.bindVertexArray(flowerVao)
                g.drawArraysInstanced(g.TRIANGLES, 0, 6, flowerCount)
            }

            g.useProgram(spriteP.p)
            setCommon(g, spriteP.u)
            g.uniform1f(spriteP.u.uMinPx, minPx * 1.2)
            g.uniform1f(spriteP.u.uTanH, tanH)
            const flies = Math.round((clamp(num(s.field.fireflies, 5), 0, 10) / 10) * MAX_FLIES)
            if (flies > 0) {
                g.uniform1i(spriteP.u.uKind, 0)
                g.uniform3fv(spriteP.u.uCol, rgbOf(C.fireflies))
                g.uniform1f(spriteP.u.uFlyAlpha, clamp((e - 1) / 1.5, 0, 1))
                g.uniform1f(spriteP.u.uPart, 4)
                g.bindVertexArray(quadVao)
                g.drawArraysInstanced(g.TRIANGLES, 0, 6, flies)
            }
            if (seedsAlive) {
                g.uniform1i(spriteP.u.uKind, 1)
                g.uniform3f(spriteP.u.uCol, 0.85 + 0.15 * sky[0], 0.85 + 0.15 * sky[1], 0.85 + 0.15 * sky[2])
                g.uniform1f(spriteP.u.uPart, 5)
                g.bindVertexArray(seedVao)
                g.bindBuffer(g.ARRAY_BUFFER, seedBuf)
                g.bufferSubData(g.ARRAY_BUFFER, 0, seedData)
                g.drawArraysInstanced(g.TRIANGLES, 0, 6, MAX_SEEDS)
            }
            g.disable(g.DEPTH_TEST)
            g.bindVertexArray(quadVao)

            /* cells */
            // Horizon: the level line, rolled by Angle and moved by the offsets,
            // in square screen units (x × aspect) so the roll stays a rotation.
            const h0 = (pitchS / pitchC) * pF1
            g.bindFramebuffer(g.FRAMEBUFFER, cells.fbo)
            g.drawBuffers(DB1)
            g.viewport(0, 0, cols, rows)
            g.useProgram(cellP.p)
            const cu = cellP.u
            g.activeTexture(g.TEXTURE0)
            g.bindTexture(g.TEXTURE_2D, sceneTex[0])
            g.activeTexture(g.TEXTURE1)
            g.bindTexture(g.TEXTURE_2D, sceneTex[1])
            g.activeTexture(g.TEXTURE2)
            g.bindTexture(g.TEXTURE_2D, g1b.tex)
            g.uniform1i(cu.uS0, 0)
            g.uniform1i(cu.uS1, 1)
            g.uniform1i(cu.uHalo, 2)
            g.uniform2i(cu.uGrid, cols, rows)
            g.uniform1f(cu.uTime, life)
            const growing = e < 1e4 && e < Math.max(0.2, num(s.entrance.duration, 3)) + 0.8
            g.uniform1f(cu.uShim, (clamp(num(s.look.shimmer, 4), 0, 10) / 10) * 3.2 + (growing ? 6 : 0))
            g.uniform1f(cu.uStars, clamp(num(s.look.stars, 5), 0, 10))
            g.uniform2f(cu.uHzP, -rollS * h0 + offX * aspect, rollC * h0 + offY)
            g.uniform2f(cu.uHzN, -rollS, rollC)
            g.uniform2f(cu.uCellNdc, (2 * cw) / Wd, (2 * ch) / Hd)
            g.uniform1f(cu.uAspect, aspect)
            g.uniform1f(cu.uRowsPerNdc, Hd / (2 * ch))
            g.uniform1f(cu.uSkyIn, skyIn)
            g.uniform3fv(cu.uSky, sky)
            g.uniform3fv(cu.uTips, tipsRGB)
            g.uniform1f(cu.uGain, SCENE_GAIN)
            g.drawArrays(g.TRIANGLES, 0, 3)

            /* glow at cell resolution */
            g.useProgram(blurP.p)
            const bu = blurP.u
            g.activeTexture(g.TEXTURE0)
            g.uniform1i(bu.uSrc, 0)
            g.bindTexture(g.TEXTURE_2D, cells.tex)
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR)
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR)
            blurPass(bu, cells, g1a, 0.9 / cols, 0)
            blurPass(bu, g1a, g1b, 0, 0.9 / rows)
            blurPass(bu, g1b, g2a, 2.2 / cols, 0)
            blurPass(bu, g2a, g2b, 0, 2.2 / rows)
            g.bindTexture(g.TEXTURE_2D, cells.tex)
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST)
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST)

            /* final */
            g.bindFramebuffer(g.FRAMEBUFFER, null)
            g.viewport(0, 0, Wd, Hd)
            g.clearColor(0, 0, 0, 0)
            g.clear(g.COLOR_BUFFER_BIT)
            g.useProgram(finalP.p)
            const fu = finalP.u
            g.activeTexture(g.TEXTURE0)
            g.bindTexture(g.TEXTURE_2D, cells.tex)
            g.activeTexture(g.TEXTURE1)
            g.bindTexture(g.TEXTURE_2D, atlasTex)
            g.activeTexture(g.TEXTURE2)
            g.bindTexture(g.TEXTURE_2D, g1b.tex)
            g.activeTexture(g.TEXTURE3)
            g.bindTexture(g.TEXTURE_2D, g2b.tex)
            g.uniform1i(fu.uCellTex, 0)
            g.uniform1i(fu.uAtlas, 1)
            g.uniform1i(fu.uG1, 2)
            g.uniform1i(fu.uG2, 3)
            g.uniform2i(fu.uGrid, cols, rows)
            g.uniform2i(fu.uCell, cw, ch)
            g.uniform2f(fu.uRes, Wd, Hd)
            g.uniform2f(fu.uGridPx, cols * cw, rows * ch)
            const glow = clamp(num(s.look.glow, 5), 0, 10) / 5
            g.uniform1f(fu.uGlowA, 0.36 * glow)
            g.uniform1f(fu.uGlowB, 0.2 * glow)
            g.uniform1i(fu.uSplit, Math.max(1, Math.round(D * 0.7)))
            g.drawArrays(g.TRIANGLES, 0, 3)
            g.bindVertexArray(null)
            g.activeTexture(g.TEXTURE0)
        }

        /* ---------------------------------------------- context loss */
        const onLost = (ev: Event) => {
            ev.preventDefault()
            lost = true
            running = false
            if (raf) cancelAnimationFrame(raf)
            raf = 0
        }
        const onRestored = () => {
            lost = false
            if (initGL()) wake()
        }
        canvas.addEventListener("webglcontextlost", onLost)
        canvas.addEventListener("webglcontextrestored", onRestored)

        if (initGL()) wake()

        return () => {
            running = false
            if (raf) cancelAnimationFrame(raf)
            ro.disconnect()
            io.disconnect()
            document.removeEventListener("visibilitychange", onVis)
            window.removeEventListener("scroll", onScroll, true)
            mq.removeEventListener?.("change", onMq)
            root.removeEventListener("pointermove", onMove)
            root.removeEventListener("pointerdown", onDown)
            root.removeEventListener("pointerup", onUp)
            root.removeEventListener("pointerleave", onLeave)
            root.removeEventListener("pointercancel", onLeave)
            canvas.removeEventListener("webglcontextlost", onLost)
            canvas.removeEventListener("webglcontextrestored", onRestored)
            wakeRef.current = () => {}
            const g = gl
            if (g) {
                for (const b of glBufs) g.deleteBuffer(b)
                for (const v of [bladeVao, flowerVao, seedVao, quadVao]) g.deleteVertexArray(v)
                for (const p of [bladeP, groundP, flowerP, spriteP, moonP, cellP, blurP, finalP]) if (p) g.deleteProgram(p.p)
                if (sceneFbo) g.deleteFramebuffer(sceneFbo)
                for (const t of sceneTex) g.deleteTexture(t)
                if (sceneDepth) g.deleteRenderbuffer(sceneDepth)
                for (const t of [cells, g1a, g1b, g2a, g2b]) dropTarget(t)
                if (atlasTex) g.deleteTexture(atlasTex)
            }
        }
    }, [])

    const interactive = settings.interaction.brush || settings.interaction.tap
    return (
        <div
            ref={rootRef}
            style={{
                position: "relative",
                width: "100%",
                height: "100%",
                aspectRatio: `${REF_W} / ${REF_H}`,
                overflow: "hidden",
                background,
                touchAction: interactive ? "pan-y" : "auto",
                userSelect: "none",
                WebkitUserSelect: "none",
                ...style,
            }}
        >
            <canvas
                ref={canvasRef}
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }}
            />
        </div>
    )
}

/* ------------------------------------------------------------ controls */

// Control order arranged in the builder.
