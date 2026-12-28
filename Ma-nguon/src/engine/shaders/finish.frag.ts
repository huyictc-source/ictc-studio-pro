/**
 * The last pass: sharpening, the blur mix, vignette, grain and dithering.
 *
 * These are bundled into one pass because none of them needs more than a single
 * texel neighbourhood, and every extra full-screen pass costs a full read and
 * write of the image.
 */
export const FINISH_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_image;
/** The blurred copy; bound to the image itself when the blur slider is at zero. */
uniform sampler2D u_blurred;
uniform vec2 u_texel;
uniform vec2 u_resolution;

uniform float u_texture;   // -1..1
uniform float u_clarity;   // -1..1
uniform float u_sharpness; // 0..1
uniform float u_blur;      // 0..1
uniform float u_glow;      // 0..1
uniform float u_halation;  // 0..1
uniform float u_vignette;  // -1..1
uniform float u_grain;     // 0..1
uniform float u_skinSmooth;     // 0..1
uniform float u_skinEven;       // 0..1
uniform float u_skinUniformity; // 0..1 (Capture One-style skin hue/sat uniformity)
uniform float u_skinBrighten;   // -0.5..1
uniform float u_skinRosy;     // -0.5..1
uniform float u_skinDeshine;  // 0..1
uniform float u_dodgeBurn;    // 0..1
uniform float u_clipping;     // 1.0 highlights blown whites (red) and crushed blacks (blue)
/** Render size over full export size, so grain keeps a sane cell at any zoom. */
uniform float u_pixelScale;

/** Luminance weights of the working space; the primaries decide them. */
uniform vec3 u_luma;
#define LUMA u_luma

/** 3×3 Gaussian, the reference blur for the unsharp mask. */
vec3 softened(vec2 uv) {
  vec3 sum =
      texture(u_image, uv + vec2(-u_texel.x, -u_texel.y)).rgb * 1.0
    + texture(u_image, uv + vec2(0.0, -u_texel.y)).rgb * 2.0
    + texture(u_image, uv + vec2(u_texel.x, -u_texel.y)).rgb * 1.0
    + texture(u_image, uv + vec2(-u_texel.x, 0.0)).rgb * 2.0
    + texture(u_image, uv).rgb * 4.0
    + texture(u_image, uv + vec2(u_texel.x, 0.0)).rgb * 2.0
    + texture(u_image, uv + vec2(-u_texel.x, u_texel.y)).rgb * 1.0
    + texture(u_image, uv + vec2(0.0, u_texel.y)).rgb * 2.0
    + texture(u_image, uv + vec2(u_texel.x, u_texel.y)).rgb * 1.0;
  return sum / 16.0;
}

/**
 * Hash noise, uniform on 0..1.
 *
 * Not the usual sin-dot-fract one-liner. Measured on a flat field the two are
 * equivalent, so this is not a bug fix — it is about portability. The precision
 * of sin() is driver-dependent, and a grain pattern that changes character
 * between GPUs is a grain pattern you cannot judge.
 */
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

/**
 * Smooth YCbCr skin-tone probability matte (0..1).
 * Covers fair, Asian, olive and deep warm skin tones while excluding foliage,
 * blue skies and neutral grey/white studio backdrops.
 */
float skinMask(vec3 c) {
  float cb = -0.168736 * c.r - 0.331264 * c.g + 0.5 * c.b + 0.5;
  float cr =  0.5 * c.r - 0.418688 * c.g - 0.081312 * c.b + 0.5;
  float cbBand = smoothstep(0.28, 0.34, cb) * (1.0 - smoothstep(0.49, 0.54, cb));
  float crBand = smoothstep(0.515, 0.555, cr) * (1.0 - smoothstep(0.69, 0.75, cr));
  float chroma = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  float satOk = smoothstep(0.04, 0.14, chroma) * (1.0 - smoothstep(0.62, 0.78, chroma));
  float warmOk = smoothstep(-0.02, 0.05, c.r - c.g);
  return cbBand * crBand * satOk * warmOk;
}

void main() {
  vec4 source = texture(u_image, v_uv);
  vec3 c = source.rgb;
  vec3 blurred = texture(u_blurred, v_uv).rgb;

  // --- texture (micro-contrast / edge-preserving skin smooth when negative) -
  if (abs(u_texture) > 1e-5) {
    vec3 soft = softened(v_uv);
    vec3 detail = c - soft;
    if (u_texture > 0.0) {
      c += clamp(detail, -0.18, 0.18) * u_texture * 1.15;
    } else {
      // Negative texture acts like frequency-separation skin smoothing:
      // suppresses fine blemishes while keeping strong facial/hair edges intact.
      float edge = smoothstep(0.03, 0.18, length(detail));
      c = mix(c, soft, (-u_texture) * 0.78 * (1.0 - edge));
    }
  }

  // --- clarity (midtone local contrast) -----------------------------------
  if (abs(u_clarity) > 1e-5) {
    float lum = dot(clamp(c, 0.0, 1.0), LUMA);
    float midWeight = 4.0 * lum * (1.0 - lum);
    vec3 localDiff = clamp(c - blurred, -0.35, 0.35);
    c += localDiff * u_clarity * 0.65 * (0.25 + 0.75 * midWeight);
  }

  // --- Portrait Studio (Evoto / Kumoo / Capture One GPU retouch) ----------
  if (
    u_skinSmooth > 0.0 ||
    u_skinEven > 0.0 ||
    u_skinUniformity > 0.0 ||
    abs(u_skinBrighten) > 1e-5 ||
    abs(u_skinRosy) > 1e-5 ||
    u_skinDeshine > 0.0
  ) {
    float mask = skinMask(clamp(c, 0.0, 1.0));
    if (mask > 0.005) {
      // 1. Frequency-separation skin smooth (v4.0): smooth low-frequency blotches
      //    while re-injecting 62% of fine pore micro-texture & tightly guarding edges.
      if (u_skinSmooth > 0.0) {
        vec3 micro = c - softened(v_uv);
        float edgeGuard = 1.0 - smoothstep(0.024, 0.115, length(c - blurred));
        vec3 smoothSkin = blurred + micro * 0.62;
        c = mix(c, smoothSkin, mask * u_skinSmooth * 0.68 * edgeGuard);
      }

      // 2. Skin tone evenness: pulls red/sallow blotches smoothly toward the
      //    local low-frequency skin chroma while keeping exact pixel luminance.
      if (u_skinEven > 0.0) {
        float lumC = dot(c, LUMA);
        float lumB = max(dot(blurred, LUMA), 1e-4);
        vec3 evenTarget = clamp(blurred * (lumC / lumB), 0.0, 1.0);
        c = mix(c, evenTarget, mask * u_skinEven * 0.52);
      }

      // 2b. Per-person Skin Tone Uniformity (v4.0): harmonises local redness &
      //     sallow blotches purely toward each subject's own local low-frequency
      //     skin chroma — never forcing different people toward a single fixed
      //     Cb/Cr hue, and preserving exact luminance & pores.
      if (u_skinUniformity > 0.0) {
        float lumC = dot(c, LUMA);
        float cb = -0.168736 * c.r - 0.331264 * c.g + 0.5 * c.b;
        float cr =  0.5 * c.r - 0.418688 * c.g - 0.081312 * c.b;
        float cbB = -0.168736 * blurred.r - 0.331264 * blurred.g + 0.5 * blurred.b;
        float crB =  0.5 * blurred.r - 0.418688 * blurred.g - 0.081312 * blurred.b;
        float edgeGuard = 1.0 - smoothstep(0.03, 0.14, length(c - blurred));
        float uAmt = mask * u_skinUniformity * 0.62 * edgeGuard;
        float nCb = mix(cb, cbB, uAmt);
        float nCr = mix(cr, crB, uAmt);
        vec3 uniformRgb = vec3(
          lumC + 1.402 * nCr,
          lumC - 0.344136 * nCb - 0.714136 * nCr,
          lumC + 1.772 * nCb
        );
        c = clamp(uniformRgb, 0.0, 1.0);
      }

      // 3. Skin brighten & de-yellow: lifts skin cleanly and gently neutralises
      //    dull yellow-green casts common under indoor/Asian lighting.
      if (abs(u_skinBrighten) > 1e-5) {
        float amt = u_skinBrighten * mask;
        vec3 brightened = amt > 0.0
          ? c + (1.0 - c) * amt * 0.24 + vec3(0.012, 0.004, 0.018) * amt
          : c * (1.0 + amt * 0.35);
        c = clamp(brightened, 0.0, 1.0);
      }

      // 3b. Rosy / porcelain skin tone balance (adds delicate peach-rose glow without shifting backdrop)
      if (abs(u_skinRosy) > 1e-5) {
        float rAmt = u_skinRosy * mask;
        c = clamp(c + vec3(0.048, -0.012, 0.014) * rAmt, 0.0, 1.0);
      }

      // 4. De-shine: compresses oily specular hotspots on forehead/nose/cheeks.
      if (u_skinDeshine > 0.0) {
        float lumC = dot(c, LUMA);
        float hot = smoothstep(0.64, 0.94, lumC);
        vec3 matteTarget = min(c, blurred * 0.94 + vec3(0.02, 0.015, 0.01));
        c = mix(c, matteTarget, mask * hot * u_skinDeshine * 0.75);
      }
    }
  }

  // --- Neutral-Gray Dodge & Burn (Evoto-style dimensional light sculpt) ---
  if (u_dodgeBurn > 0.0) {
    float lumC = dot(clamp(c, 0.0, 1.0), LUMA);
    float lumB = dot(clamp(blurred, 0.0, 1.0), LUMA);
    // Positive difference = highlight planes (dodge); negative = shadow planes (burn)
    float sculpt = clamp((lumC - lumB) * 2.4, -0.32, 0.32);
    float midWeight = 0.3 + 0.7 * (4.0 * lumC * (1.0 - lumC));
    c = clamp(c + c * sculpt * u_dodgeBurn * 0.55 * midWeight, 0.0, 1.0);
  }

  // --- sharpening ---------------------------------------------------------
  if (u_sharpness > 0.0) {
    vec3 detail = c - softened(v_uv);
    // Capping the detail before it is amplified is what keeps a hard edge from
    // growing a white halo along its bright side.
    detail = clamp(detail, -0.25, 0.25);
    c += detail * u_sharpness * 1.5;
  }

  // --- creative blur ------------------------------------------------------
  if (u_blur > 0.0) {
    c = mix(c, blurred, u_blur);
  }

  // --- Orton / Dreamy Mystical Glow (highlight-only so midtones stay razor sharp) ---
  if (u_glow > 0.0) {
    float bLum = dot(blurred, LUMA);
    float highlightMask = smoothstep(0.58, 0.98, bLum);
    vec3 bloom = blurred * highlightMask;
    vec3 screened = 1.0 - (1.0 - clamp(c, 0.0, 1.0)) * (1.0 - bloom * 0.52);
    c = mix(c, screened, u_glow * 0.42);
  }

  // --- Analog Film Halation (warm red-amber scatter around brights) -------
  if (u_halation > 0.0) {
    float bLum = dot(blurred, LUMA);
    float hot = smoothstep(0.64, 1.0, bLum);
    vec3 haloColor = vec3(1.0, 0.28, 0.08) * hot * (0.4 + 0.6 * blurred.r);
    c = clamp(c + haloColor * u_halation * 0.45, 0.0, 1.0);
  }

  // --- vignette -----------------------------------------------------------
  if (abs(u_vignette) > 0.0) {
    // Measured on a square so the falloff stays circular on a wide crop.
    float aspect = u_resolution.x / max(u_resolution.y, 1.0);
    vec2 centred = (v_uv - 0.5) * vec2(max(aspect, 1.0), max(1.0 / aspect, 1.0));
    float radial = length(centred) / length(vec2(max(aspect, 1.0), max(1.0 / aspect, 1.0)) * 0.5);
    float falloff = smoothstep(0.35, 1.05, radial);

    c = u_vignette > 0.0
      ? c * (1.0 - u_vignette * falloff * 0.85)
      : c + (-u_vignette) * falloff * 0.35 * (1.0 - c);
  }

  // --- grain --------------------------------------------------------------
  if (u_grain > 0.0) {
    // A grain cell is 1.6 source pixels. In a zoomed-out preview that is less
    // than one rendered pixel, so it is clamped to avoid aliasing — and the
    // amplitude is scaled by the same factor, because shrinking an image
    // averages its grain down by exactly that much. Without the second half the
    // preview shows far heavier grain than the exported file has.
    float cellInRender = 1.6 * u_pixelScale;
    float cell = max(1.0, cellInRender);
    float shrinkage = min(1.0, cellInRender);
    float noise = (hash(floor(gl_FragCoord.xy / cell)) - 0.5) * shrinkage;
    // Film grain is strongest in the mid-tones and all but vanishes at either end.
    float luminance = dot(clamp(c, 0.0, 1.0), LUMA);
    float weight = 1.0 - smoothstep(0.0, 1.0, abs(luminance - 0.45) * 2.0);
    c += noise * u_grain * 0.16 * weight;
  }

  c = clamp(c, 0.0, 1.0);
  // Breaks up the banding that 8-bit output would otherwise show in smooth skies.
  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  c = clamp(c, 0.0, 1.0);

  if (u_clipping > 0.5) {
    if (c.r >= 0.992 && c.g >= 0.992 && c.b >= 0.992) {
      c = vec3(1.0, 0.14, 0.14);
    } else if (c.r <= 0.008 && c.g <= 0.008 && c.b <= 0.008) {
      c = vec3(0.14, 0.45, 1.0);
    }
  }

  fragColor = vec4(c, source.a);
}
`
