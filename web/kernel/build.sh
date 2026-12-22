#!/bin/bash
# Builds src/engine/study.wasm from this folder. Needs Rust with the target wasm32-unknown-unknown.
set -e
cd "$(dirname "$0")"
RUSTFLAGS="-C target-feature=+simd128 -C link-arg=-zstack-size=32768" cargo build --release --target wasm32-unknown-unknown --target-dir "${TMPDIR:-/tmp}/epic-kernel"
cp "${TMPDIR:-/tmp}/epic-kernel/wasm32-unknown-unknown/release/study_kernel.wasm" ../src/engine/study.wasm
ls -l ../src/engine/study.wasm
