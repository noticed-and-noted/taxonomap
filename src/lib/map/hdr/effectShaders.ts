/** The WebGPU shaders of the dots' glow, each drawn over a whole picture. All light is linear, with 1 as white. */

/** A triangle that covers the picture, and where each pixel is in it from 0 to 1. */
const COVER = /* wgsl */ `
struct Pixel {
  @builtin(position) position: vec4f,
  @location(0) at: vec2f,
}

@vertex
fn cover(@builtin(vertex_index) index: u32) -> Pixel {
  let at = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
  return Pixel(vec4f(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, 0.0, 1.0), at);
}
@group(0) @binding(0) var smooth_sampler: sampler;
@group(0) @binding(1) var picture: texture_2d<f32>;
@group(0) @binding(2) var<uniform> amounts: vec4f;
`;

/** Halves a picture, each pixel the average of those around it: `amounts.x` is how bright light must be to spread. */
export const SHRINK_SHADER = /* wgsl */ `${COVER}
@fragment
fn shade(pixel: Pixel) -> @location(0) vec4f {
  let step = 1.0 / vec2f(textureDimensions(picture));
  var sum = textureSampleLevel(picture, smooth_sampler, pixel.at, 0.0).rgb * 4.0;
  sum += textureSampleLevel(picture, smooth_sampler, pixel.at + step * vec2f(-1.0, -1.0), 0.0).rgb;
  sum += textureSampleLevel(picture, smooth_sampler, pixel.at + step * vec2f(1.0, -1.0), 0.0).rgb;
  sum += textureSampleLevel(picture, smooth_sampler, pixel.at + step * vec2f(-1.0, 1.0), 0.0).rgb;
  sum += textureSampleLevel(picture, smooth_sampler, pixel.at + step * vec2f(1.0, 1.0), 0.0).rgb;
  let light = sum / 8.0;
  let brightest = max(light.r, max(light.g, light.b));
  // Keeps a little of dim light and most of bright, so that wide faint land doesn't fog over.
  return vec4f(light * brightest / max(brightest + amounts.x, 1e-6), 1.0);
}`;

/** Doubles a picture, smoothed, to add to the finer one: `amounts.x` is how much of it. */
export const GROW_SHADER = /* wgsl */ `${COVER}
@fragment
fn shade(pixel: Pixel) -> @location(0) vec4f {
  let step = 1.0 / vec2f(textureDimensions(picture));
  var sum = vec3f(0.0);
  for (var row = -1; row <= 1; row++) {
    for (var column = -1; column <= 1; column++) {
      let weight = f32((2 - abs(row)) * (2 - abs(column))) / 16.0;
      sum += textureSampleLevel(picture, smooth_sampler, pixel.at + step * vec2f(f32(column), f32(row)), 0.0).rgb * weight;
    }
  }
  return vec4f(sum * amounts.x, 1.0);
}`;

/**
 * Adds the light of the dots and their bloom to the map under them, for the screen. `amounts` holds how much of the bloom
 * to add, how bright the dots are against usual, and 1 where the screen goes past white.
 */
export const COMPOSE_SHADER = /* wgsl */ `${COVER}
@group(0) @binding(3) var bloom: texture_2d<f32>;
@group(0) @binding(4) var under: texture_2d<f32>;
// What shows round the globe, where the map is clear.
@group(0) @binding(5) var<uniform> space: vec4f;

// Light past here eases off, so that the busiest places keep their shape on a screen that can't show them in full.
const EASE_FROM = 6.0;

fn to_light(colour: vec3f) -> vec3f {
  return select(pow((colour + 0.055) / 1.055, vec3f(2.4)), colour / 12.92, colour <= vec3f(0.04045));
}

fn from_light(light: vec3f) -> vec3f {
  return select(1.055 * pow(light, vec3f(1.0 / 2.4)) - 0.055, light * 12.92, light <= vec3f(0.0031308));
}

fn past_white(light: vec3f) -> vec3f {
  let strongest = max(light.r, max(light.g, light.b));
  if (strongest <= EASE_FROM) { return light; }
  return light * (EASE_FROM * (2.0 - exp(1.0 - strongest / EASE_FROM)) / strongest);
}

// On other screens, bright light eases towards white, and turns paler the brighter it would have been.
fn up_to_white(light: vec3f) -> vec3f {
  let strongest = max(light.r, max(light.g, light.b));
  if (strongest <= 0.7) { return light; }
  let eased = 0.7 + 0.3 * (1.0 - exp(-(strongest - 0.7) / 1.6));
  let whiteness = pow(clamp((strongest - 1.0) / 7.0, 0.0, 1.0), 0.6) * 0.85;
  return mix(light * eased / strongest, vec3f(eased), whiteness);
}

@fragment
fn shade(pixel: Pixel) -> @location(0) vec4f {
  let map = textureSampleLevel(under, smooth_sampler, pixel.at, 0.0);
  let dots = textureSampleLevel(picture, smooth_sampler, pixel.at, 0.0).rgb;
  let glow = textureSampleLevel(bloom, smooth_sampler, pixel.at, 0.0).rgb * amounts.x;
  let light = to_light(map.rgb + space.rgb * (1.0 - map.a)) + (dots + glow) * amounts.y;
  return vec4f(from_light(select(up_to_white(light), past_white(light), amounts.z > 0.5)), 1.0);
}`;
