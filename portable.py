"""Build two offline editions after setup.sh and pip install onnx."""

import gzip
import json
from pathlib import Path
from base64 import b64encode
from html import escape
from hashlib import sha256
from urllib.request import urlopen

import numpy as np
import onnx


def encode(data):
    return b64encode(data).decode()


def compact(model, levels):
    # Preserve protobuf offsets. Restore the floats before creating the session.
    graph = onnx.load_model_from_string(model)
    packed = bytearray(model)
    blocks = []
    for tensor in graph.graph.initializer:
        if len(tensor.dims) != 4 or tensor.data_type != onnx.TensorProto.FLOAT:
            continue
        offset = packed.index(tensor.raw_data)
        channels = tensor.dims[0]
        values = np.frombuffer(tensor.raw_data, "<f4").reshape(channels, -1)
        scales = np.maximum(np.abs(values).max(axis=1) / levels, 1e-20)
        q = np.rint(values / scales[:, None]).astype("i1")
        block = scales.astype("<f4").tobytes() + q.tobytes()
        assert len(block) <= len(tensor.raw_data)
        packed[offset : offset + len(tensor.raw_data)] = block.ljust(
            len(tensor.raw_data), b"\0"
        )
        blocks.append([offset, channels, values.shape[1]])
    return packed, blocks


runtime = Path("node_modules/onnxruntime-web/dist")
original = Path("public/yolox.onnx").read_bytes()
assert (
    sha256(original).hexdigest()
    == "427cc366d34e27ff7a03e2899b5e3671425c262ea2291f88bb942bc1cc70b0f7"
)
detector = Path("detector.js").read_text().split("ort.env.wasm.numThreads")[1]
licenses = (
    Path("public/YOLOX-LICENSE.txt").read_text()
    + "\n"
    + urlopen("https://raw.githubusercontent.com/microsoft/onnxruntime/main/LICENSE")
    .read()
    .decode()
)
base = Path("portable.html").read_text().replace("LICENSES", escape(licenses))
base += (
    '<script type="module">\nimport * as ort from "data:text/javascript;base64,'
    + encode((runtime / "ort.wasm.bundle.min.mjs").read_bytes())
    + '";\n'
)
base += """
async function unpack(id) {
  const text=document.getElementById(id).textContent
  const bytes=new Uint8Array(text.length/4*3)
  let size=0
  for(let pos=0;pos<text.length;pos+=262144){
    const part=atob(text.slice(pos,pos+262144))
    for(let i=0;i<part.length;i++)bytes[size++]=part.charCodeAt(i)
  }
  const stream=new Blob([bytes.subarray(0,size)]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}
async function loadModel(){
  msg("Preparing local detector…")
  await new Promise(resolve=>setTimeout(resolve,30))
  ort.env.wasm.wasmBinary=await unpack("runtime")
  const model=await unpack("weights")
  const view=new DataView(model.buffer)
  for(const [offset, channels, width] of blocks){
    const scales=model.slice(offset,offset+4*channels)
    const factors=new Float32Array(scales.buffer)
    const q=new Int8Array(model.slice(offset+4*channels,offset+4*channels+channels*width).buffer)
    for(let i=0;i<q.length;i++)view.setFloat32(offset+4*i,q[i]*factors[Math.floor(i/width)],true)
  }
  msg("Starting local detector…")
  return model
}
"""
base += (
    Path("analytics.js").read_text()
    + "\nort.env.wasm.numThreads"
    + detector.replace('"/yolox.onnx"', "await loadModel()")
)
base += Path("portable.js").read_text()
wasm = encode(
    gzip.compress((runtime / "ort-wasm-simd-threaded.wasm").read_bytes(), mtime=0)
)
for name, limit in [("CampusVision-Lite.html", 10), ("CampusVision.html", 40)]:
    for levels in [63, 45, 31, 23] if limit == 10 else [0]:
        weights, blocks = compact(original, levels) if levels else (original, [])
        html = base + "\nconst blocks=" + json.dumps(blocks) + ";</script>"
        if levels:
            html = html.replace("LOCAL EDITION", "LITE EDITION").replace(
                "YOLOX Tiny ·",
                f"YOLOX Tiny · Modified weights ({2 * levels + 1} levels per channel). Counts may differ from the full model.",
            )
        for key, text in [
            ("runtime", wasm),
            ("weights", encode(gzip.compress(weights, compresslevel=6, mtime=0))),
        ]:
            html += (
                f'<script type="application/octet-stream" id="{key}">{text}</script>'
            )
        if len(html.encode()) < limit * 1024**2:
            Path(name).write_text(html)
            print(name, len(html.encode()), levels, flush=True)
            break
    else:
        raise ValueError("Size limit exceeded")
