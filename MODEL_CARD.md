# YOLOX Tiny

Setup fetches the original Megvii YOLOX 0.1.1rc0 release from GitHub and checks SHA-256. The [upstream license](public/YOLOX-LICENSE.txt) is Apache 2.0. Weights are excluded from Git. Review upstream and training data terms for the intended use.

The browser uses 416 × 416 top-left BGR letterboxing, COCO person class, objectness times class confidence, default threshold 0.40 and IoU suppression at 0.45. The latest threshold revision is active. Threshold rollback creates a new revision. FPS in the UI is reciprocal processing latency, including preprocessing and potentially first-load overhead.

Run `bash fixture.sh` then `.venv/bin/python evaluate.py . astronaut.json`. The fixture is a [public-domain NASA portrait from scikit-image](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.astronaut) with one manually estimated person box. The Python ONNX CPU smoke run matched that one box at IoU 0.5 with zero count error. One image cannot estimate field accuracy. For authorized COCO-format data, pass its image directory and annotation JSON to evaluate.py. Crowd images are excluded. No mAP or campus benchmark is claimed.

Low light, occlusion, small targets, portraits and reflections can cause missed or false detections. The model cannot distinguish real occupants from pictures. Bottom-center points approximate ground contact. Heatmaps count observations per cell, so sampling frequency affects intensity. Line crossing uses nearest points between adjacent frames only and is unreliable in crowds.
