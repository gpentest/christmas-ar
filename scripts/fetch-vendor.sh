#!/usr/bin/env bash
# (Re)télécharge les dépendances locales. Une fois fait, l'application fonctionne sans internet.
set -euo pipefail
cd "$(dirname "$0")/.."
CDN=https://cdn.jsdelivr.net/npm
T=$CDN/three@0.160.0; M=$CDN/@mediapipe/tasks-vision@0.10.14
G=https://storage.googleapis.com/mediapipe-models
get(){ mkdir -p "$(dirname "$2")"; curl -fsSL --retry 3 "$1" -o "$2"; echo "ok  $2"; }
get $T/build/three.module.min.js vendor/three/three.module.min.js
get $T/LICENSE vendor/three/LICENSE
for f in loaders/GLTFLoader.js utils/BufferGeometryUtils.js environments/RoomEnvironment.js; do
  get $T/examples/jsm/$f vendor/three/addons/$f; done
get $M/vision_bundle.mjs vendor/mediapipe/vision_bundle.mjs
for f in vision_wasm_internal vision_wasm_nosimd_internal; do
  get $M/wasm/$f.js vendor/mediapipe/wasm/$f.js; get $M/wasm/$f.wasm vendor/mediapipe/wasm/$f.wasm; done
get $G/face_landmarker/face_landmarker/float16/1/face_landmarker.task vendor/mediapipe/face_landmarker.task
get $G/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite vendor/mediapipe/selfie_segmenter.tflite
get https://raw.githubusercontent.com/google-ai-edge/mediapipe/v0.10.14/mediapipe/modules/face_geometry/data/canonical_face_model.obj vendor/mediapipe/canonical_face_model.obj
get $CDN/@fontsource-variable/fraunces@5.0.21/files/fraunces-latin-full-normal.woff2 assets/fonts/fraunces.woff2
get $CDN/@fontsource-variable/figtree@5.0.19/files/figtree-latin-wght-normal.woff2 assets/fonts/figtree.woff2
