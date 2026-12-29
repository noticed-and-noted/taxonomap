/** The WebGPU shaders of the HDR mode's effects, each drawn over a whole picture. All light is linear, with 1 as white. */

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

/** The last frame's dots, dimmed: `amounts.x` is how much of their light stays. */
export const TRAIL_SHADER = /* wgsl */ `${COVER}
@fragment
fn shade(pixel: Pixel) -> @location(0) vec4f {
  let light = textureSampleLevel(picture, smooth_sampler, pixel.at, 0.0).rgb;
  // A little less each time, so that a trail ends rather than lingering too dark to see.
  return vec4f(max(light * amounts.x - 0.001, vec3f(0.0)), 1.0);
}`;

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

/** Adds the light of the dots, their bloom and the globe's rim to the map under them, for the screen. */
export const COMPOSE_SHADER = /* wgsl */ `${COVER}
@group(0) @binding(3) var bloom: texture_2d<f32>;
@group(0) @binding(4) var under: texture_2d<f32>;

struct Rim {
  centre: vec2f,
  radius: f32,
  light: f32,
  // What shows round the globe, where the map is clear.
  space: vec4f,
}
@group(0) @binding(5) var<uniform> rim: Rim;

const AIR = vec3f(0.2, 0.55, 0.75);

fn to_light(colour: vec3f) -> vec3f {
  return select(pow((colour + 0.055) / 1.055, vec3f(2.4)), colour / 12.92, colour <= vec3f(0.04045));
}

fn from_light(light: vec3f) -> vec3f {
  return select(1.055 * pow(light, vec3f(1.0 / 2.4)) - 0.055, light * 12.92, light <= vec3f(0.0031308));
}

fn air_at(position: vec2f) -> vec3f {
  if (rim.light == 0.0) { return vec3f(0.0); }
  let out = distance(position, rim.centre) - rim.radius;
  let depth = clamp(rim.radius * 0.018, 4.0, 40.0);
  return AIR * rim.light * select(0.5 * exp(out / (depth * 0.7)), 0.5 * exp(-out / depth), out > 0.0);
}

@fragment
fn shade(pixel: Pixel) -> @location(0) vec4f {
  let map = textureSampleLevel(under, smooth_sampler, pixel.at, 0.0);
  var light = to_light(map.rgb + rim.space.rgb * (1.0 - map.a)) + textureSampleLevel(picture, smooth_sampler, pixel.at, 0.0).rgb;
  light += textureSampleLevel(bloom, smooth_sampler, pixel.at, 0.0).rgb * amounts.x;
  light += air_at(pixel.position.xy);
  return vec4f(from_light(light), 1.0);
}`;
