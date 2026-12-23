#!/bin/sh
# Builds src/lib/richness/one_pass.wasm. Needs clang and wasm-ld.
cd "$(dirname "$0")" || exit 1
clang --target=wasm32 -nostdlib -O3 -msimd128 -mbulk-memory -ffast-math -Wl,--no-entry -Wl,--import-memory \
  -Wl,--export=__heap_base -o ../../src/lib/richness/one_pass.wasm one_pass.c
