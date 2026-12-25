#!/bin/bash
# Builds net.wasm from net.c. Needs clang and wasm-ld; the result is kept in the repository.
cd "$(dirname "$0")" && clang --target=wasm32 -O3 -msimd128 -fno-builtin -nostdlib -Wall -Wno-unused -Wl,--no-entry -Wl,--export-memory -Wl,--strip-all -o net.wasm net.c
{ echo "// Made by build.sh from net.c. Do not change by hand."; echo "const text = '$(base64 -w0 net.wasm)';"; echo "export const program = (): Uint8Array => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));"; } > program.ts && rm net.wasm
