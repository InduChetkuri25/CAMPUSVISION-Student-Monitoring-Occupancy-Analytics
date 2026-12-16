set -eu
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
npm ci --cache /tmp/npm --no-audit
if [ ! -f public/yolox.onnx ]; then
 curl -fsSL https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/yolox_tiny.onnx -o public/yolox.onnx.part
 echo '427cc366d34e27ff7a03e2899b5e3671425c262ea2291f88bb942bc1cc70b0f7  public/yolox.onnx.part' | sha256sum -c -
 mv public/yolox.onnx.part public/yolox.onnx
fi
echo '427cc366d34e27ff7a03e2899b5e3671425c262ea2291f88bb942bc1cc70b0f7  public/yolox.onnx' | sha256sum -c -
npm run build
