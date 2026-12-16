import * as ort from "onnxruntime-web/wasm";
import { decode } from "./analytics";
ort.env.wasm.numThreads = 1;
let session;
export async function detect(video, threshold) {
  if (!session)
    session = await ort.InferenceSession.create("/yolox.onnx", {
      executionProviders: ["wasm"],
    });
  const w = video.videoWidth,
    h = video.videoHeight,
    n = 416 * 416;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 416;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#727272";
  ctx.fillRect(0, 0, 416, 416);
  const scale = 416 / Math.max(w, h);
  ctx.drawImage(video, 0, 0, Math.floor(w * scale), Math.floor(h * scale));
  const pixels = ctx.getImageData(0, 0, 416, 416).data,
    input = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    input[i] = pixels[i * 4 + 2];
    input[i + n] = pixels[i * 4 + 1];
    input[i + n * 2] = pixels[i * 4];
  }
  const output = await session.run({
    [session.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, 416, 416]),
  });
  return decode(output[session.outputNames[0]].data, w, h, threshold);
}
