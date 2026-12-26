// Copies the WebAssembly runtimes into /public so the app is fully self-hosted
// (no CDN at runtime). Runs automatically before `dev` and `build`.
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const copies = [
  ["node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm", "public/ort/ort-wasm-simd-threaded.wasm"],
  ["node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs", "public/ort/ort-wasm-simd-threaded.mjs"],
  ["node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js", "public/mediapipe/wasm/vision_wasm_internal.js"],
  ["node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm", "public/mediapipe/wasm/vision_wasm_internal.wasm"],
  ["node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.js", "public/mediapipe/wasm/vision_wasm_module_internal.js"],
  ["node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.wasm", "public/mediapipe/wasm/vision_wasm_module_internal.wasm"],
];

for (const [from, to] of copies) {
  const src = join(root, from);
  const dst = join(root, to);
  if (!existsSync(src)) throw new Error(`missing ${from} - run npm install`);
  mkdirSync(join(dst, ".."), { recursive: true });
  cpSync(src, dst);
}
console.log(`copy-wasm: ${copies.length} runtime files -> public/`);
