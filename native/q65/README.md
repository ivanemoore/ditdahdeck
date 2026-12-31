# Q65 codec (WebAssembly)

WSJT-X's Q65 encoder/decoder core (the QRA code over GF(64) by Nico Palermo IV3NWV, with K1JT's fast-fading
metric), copied unchanged from WSJT-X `lib/qra/q65/` (GPL-3.0). `shim.c` and `shim/` add the few C library pieces it
needs (a bump allocator, memcpy/memset; math comes from JavaScript).

`scripts/build-q65-wasm.sh` compiles it with clang to WebAssembly and writes `src/digi/wsjt/q65wasm.ts` (the module,
base64). Rebuild only when these files change: the generated file is committed, so a normal build needs no clang.
