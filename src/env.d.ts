/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly PUBLIC_GBIF_API_BASE?: string;
  readonly PUBLIC_GBIF_TILE_BASE?: string;
  readonly PUBLIC_GBIF_GRAPHQL_BASE?: string;
  readonly PUBLIC_INAT_API_BASE?: string;
  readonly PUBLIC_DOTS_BASE?: string;
  readonly PUBLIC_SITE_URL?: string;
  readonly PUBLIC_APP_VERSION?: string;
  readonly PUBLIC_BUILD_ID?: string;
  readonly PUBLIC_GEOCODER?: 'nominatim' | 'photon';
  readonly PUBLIC_GEOCODER_URL?: string;
  readonly PUBLIC_BASEMAP_PLAIN_DARK?: string;
  readonly PUBLIC_BASEMAP_PLAIN_LIGHT?: string;
  readonly PUBLIC_BASEMAP_SATELLITE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** WebGPU's flags, which TypeScript's own types leave out. */
declare const GPUBufferUsage: Readonly<Record<'COPY_DST' | 'UNIFORM' | 'VERTEX', number>>;
declare const GPUShaderStage: Readonly<Record<'FRAGMENT' | 'VERTEX', number>>;
declare const GPUTextureUsage: Readonly<Record<'COPY_DST' | 'RENDER_ATTACHMENT' | 'TEXTURE_BINDING', number>>;
