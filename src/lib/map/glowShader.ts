/**
 * The glow's WebGPU shader. MapLibre hands our layers its projection as WebGL code, so the part that places a point of a
 * tile is written again here, with the same names as in MapLibre's `_projection_globe.vertex.glsl`, to land each glow
 * exactly on its dot. Like MapLibre's, it measures from a point of the tile when close in, where distances from the middle
 * of the Earth are too coarse for 32-bit numbers.
 */
export const GLOW_SHADER = /* wgsl */ `
struct Draw {
  projection_matrix: mat4x4f,
  fallback_matrix: mat4x4f,
  tile_mercator_coords: vec4f,
  clipping_plane: vec4f,
  tile_origin: vec4f,
  tile_origin_position: vec2f,
  transition: f32,
  is_globe: f32,
  screen: vec2f,
  dot_radius: f32,
  glow_radius: f32,
  tints: array<vec4f, 3>,
}
@group(0) @binding(0) var<uniform> draw: Draw;

struct Corner {
  @builtin(position) position: vec4f,
  @location(0) offset: vec2f,
  @location(1) @interpolate(flat) tint: vec3f,
}

const PI = 3.141592653589793;
// How solid the glow is where it meets its dot.
const GLOW_STRENGTH = 0.15;

fn sin_small(angle: f32) -> f32 {
  let square = angle * angle;
  return angle * (1.0 - square / 6.0 * (1.0 - square / 20.0 * (1.0 - square / 42.0 * (1.0 - square / 72.0 *
    (1.0 - square / 110.0 * (1.0 - square / 156.0))))));
}

fn expm1_small(power: f32) -> f32 {
  if (abs(power) >= 0.5) { return exp(power) - 1.0; }
  return power * (1.0 + power / 2.0 * (1.0 + power / 3.0 * (1.0 + power / 4.0 * (1.0 + power / 5.0 *
    (1.0 + power / 6.0 * (1.0 + power / 7.0 * (1.0 + power / 8.0)))))));
}

fn tile_origin() -> vec3f {
  if (draw.tile_origin.w < 0.5) { return vec3f(0.0); }
  let stretch = draw.tile_origin.z;
  let denominator = stretch * stretch + 1.0;
  let cos_lat = 2.0 * stretch / denominator;
  return vec3f(draw.tile_origin.x * cos_lat, (stretch * stretch - 1.0) / denominator, draw.tile_origin.y * cos_lat);
}

fn sphere_from_centre(place: vec2f) -> vec3f {
  let mercator = draw.tile_mercator_coords.xy + draw.tile_mercator_coords.zw * place;
  let lng = mercator.x * PI * 2.0 + PI;
  let stretch = exp(PI - mercator.y * PI * 2.0);
  let denominator = stretch * stretch + 1.0;
  let cos_lat = 2.0 * stretch / denominator;
  return vec3f(sin(lng) * cos_lat, (stretch * stretch - 1.0) / denominator, cos(lng) * cos_lat);
}

fn sphere_from_origin(delta: vec2f) -> vec3f {
  let sin_lng = draw.tile_origin.x;
  let cos_lng = draw.tile_origin.y;
  let first = draw.tile_origin.z;
  let square = first * first;
  let growth = expm1_small(-delta.y);
  let stretch = first + first * growth;
  let denominator = (stretch * stretch + 1.0) * (square + 1.0);
  let sin_lat_change = 2.0 * square * growth * (2.0 + growth) / denominator;
  let cos_lat_change = 2.0 * first * growth * (1.0 - stretch * first) / denominator;
  let cos_lat = 2.0 * first / (square + 1.0) + cos_lat_change;
  let sin_delta = sin_small(delta.x);
  let half_sin = sin_small(delta.x * 0.5);
  let cos_delta_less_one = -2.0 * half_sin * half_sin;
  let sin_lng_change = sin_lng * cos_delta_less_one + cos_lng * sin_delta;
  let cos_lng_change = cos_lng * cos_delta_less_one - sin_lng * sin_delta;
  return vec3f(
    sin_lng * cos_lat_change + sin_lng_change * cos_lat,
    sin_lat_change,
    cos_lng * cos_lat_change + cos_lng_change * cos_lat,
  );
}

fn sphere_offset(place: vec2f) -> vec3f {
  let delta = draw.tile_mercator_coords.zw * (place - draw.tile_origin_position) * (PI * 2.0);
  if (draw.tile_origin.w < 0.5 || any(abs(delta) > vec2f(PI * 0.5))) {
    return sphere_from_centre(place) - tile_origin();
  }
  return sphere_from_origin(delta);
}

fn project_tile(place: vec2f) -> vec4f {
  if (draw.is_globe < 0.5) {
    let flat_position = draw.projection_matrix * vec4f(place, 0.0, 1.0);
    return vec4f(flat_position.xy, 0.0, flat_position.w);
  }
  let sphere = sphere_offset(place);
  let globe = draw.projection_matrix * vec4f(sphere, 1.0);
  // Past the horizon this is over 1, which cuts the dot off.
  let depth = (1.0 - min(dot(sphere, draw.clipping_plane.xyz) + draw.clipping_plane.w, 0.5)) * globe.w;
  if (draw.transition > 0.999) { return vec4f(globe.xy, depth, globe.w); }
  let fallback = draw.fallback_matrix * vec4f(place, 0.0, 1.0);
  let mixed = mix(fallback, globe, draw.transition);
  return vec4f(mixed.xy, depth * clamp((draw.transition - 0.2) / 0.8, 0.0, 1.0), mixed.w);
}

@vertex
fn place_corner(@builtin(vertex_index) index: u32, @location(0) busy_dot: vec3f) -> Corner {
  let corners = array(
    vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0),
    vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0),
  );
  var corner: Corner;
  corner.offset = corners[index] * draw.glow_radius;
  corner.tint = draw.tints[u32(busy_dot.z)].rgb;
  corner.position = project_tile(busy_dot.xy);
  corner.position.x += corner.offset.x * 2.0 / draw.screen.x * corner.position.w;
  corner.position.y += corner.offset.y * 2.0 / draw.screen.y * corner.position.w;
  return corner;
}

@fragment
fn shade(corner: Corner) -> @location(0) vec4f {
  let reach = length(corner.offset);
  let solid = clamp(draw.dot_radius + 0.5 - reach, 0.0, 1.0);
  let fade = clamp(1.0 - reach / draw.glow_radius, 0.0, 1.0);
  let alpha = max(solid, GLOW_STRENGTH * fade * fade);
  return vec4f(corner.tint * alpha, alpha);
}
`;
