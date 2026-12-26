#!/bin/bash
# Builds net.wasm from net.c, once plain and once for browsers that multiply and add in one step. Needs clang and wasm-ld; the result is kept in the repository.
cd "$(dirname "$0")" || exit 1
make() { clang --target=wasm32 -O3 -msimd128 $2 -fno-builtin -nostdlib -Wall -Wno-unused -Wl,--no-entry -Wl,--export-memory -Wl,--strip-all -o "$1" net.c && base64 -w0 "$1"; rm "$1"; }
{ echo "// Made by build.sh from net.c. Do not change by hand."; echo "const plain = '$(make net.wasm)';"; echo "const joined = '$(make net2.wasm -mrelaxed-simd)';"
  echo "const read = (t: string) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0)); let has: boolean | undefined;"
  echo "/** The one with multiply and add in one step where this browser knows it, unless \`old\`. */"
  echo "export const program = (old = false): Uint8Array<ArrayBuffer> => { if (old) return read(plain); const p = read(joined); try { has ??= WebAssembly.validate(p); } catch { has = false; } return has ? p : read(plain); };"; } > program.ts
