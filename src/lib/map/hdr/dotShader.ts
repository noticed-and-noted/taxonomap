/**
 * The WebGPU shader of the HDR mode's dots and star flares. MapLibre hands our layers its projection as WebGL code, so the
 * part that places a point of a tile is written again here, with the same names as in MapLibre's
 * `_projection_globe.vertex.glsl`, to land each dot exactly where MapLibre would. Like MapLibre's, it measures from a point
 * of the tile when close in, where distances from the middle of the Earth are too coarse for 32-bit numbers.
 */
export const DOT_SHADER = /* wgsl */ `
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
  // The records, as a power of two, that have the table's last light.
  log_peak: f32,
}
@group(0) @binding(0) var<uniform> draw: Draw;

struct Frame {
  seconds: f32,
  twinkle: f32,
  flare_radius: f32,
  // The light of flares, against how much of their picture is added in the end.
  flare_light: f32,
  // The light of a dot by its records, from one to the most.
  lights: array<vec4f, 256>,
}
@group(1) @binding(0) var<uniform> frame: Frame;

struct Corner {
  @builtin(position) position: vec4f,
  @location(0) offset: vec2f,
  @location(1) @interpolate(flat) light: vec3f,
}

const PI = 3.141592653589793;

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

const CORNERS = array(
  vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0),
  vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0),
);

fn light_of(a_dot: vec3f) -> vec3f {
  let light = frame.lights[u32(clamp(a_dot.z / draw.log_peak, 0.0, 1.0) * 255.0)].rgb;
  // Each dot shimmers in its own time.
  let seed = fract(sin(dot(a_dot.xy, vec2f(12.9898, 78.233))) * 43758.5453);
  return light * (1.0 + frame.twinkle * sin(frame.seconds * (0.8 + seed * 1.6) + seed * PI * 2.0));
}

fn corner_at(index: u32, a_dot: vec3f, radius: f32) -> Corner {
  var corners = CORNERS;
  var corner: Corner;
  corner.offset = corners[index] * radius;
  corner.light = light_of(a_dot);
  corner.position = project_tile(a_dot.xy);
  corner.position.x += corner.offset.x * 2.0 / draw.screen.x * corner.position.w;
  corner.position.y += corner.offset.y * 2.0 / draw.screen.y * corner.position.w;
  return corner;
}

@vertex
fn place_dot(@builtin(vertex_index) index: u32, @location(0) a_dot: vec3f) -> Corner {
  // A pixel more, to smooth the edge in.
  return corner_at(index, a_dot, draw.dot_radius + 1.0);
}

@fragment
fn shade_dot(corner: Corner) -> @location(0) vec4f {
  return vec4f(corner.light * clamp(draw.dot_radius + 0.5 - length(corner.offset), 0.0, 1.0), 1.0);
}

@vertex
fn place_flare(@builtin(vertex_index) index: u32, @location(0) a_dot: vec3f) -> Corner {
  return corner_at(index, a_dot, frame.flare_radius);
}

@fragment
fn shade_flare(corner: Corner) -> @location(0) vec4f {
  // Four thin rays, along and across, each fading outwards.
  let far = abs(corner.offset) / frame.flare_radius;
  let ray_width = 0.02 * frame.flare_radius;
  let near = abs(corner.offset) / ray_width;
  let along = exp(-near.y * near.y) * (1.0 - far.x) * (1.0 - far.x);
  let across = exp(-near.x * near.x) * (1.0 - far.y) * (1.0 - far.y);
  return vec4f(corner.light * frame.flare_light * max(along, across), 1.0);
}
`;
