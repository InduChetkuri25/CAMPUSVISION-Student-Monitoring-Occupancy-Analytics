"""Evaluate person boxes on authorized COCO-format images (category 1)."""

import argparse
import json
import time
from pathlib import Path
import cv2
import numpy as np
import onnxruntime as ort


def predict(model, image, threshold):
    height, width = image.shape[:2]
    ratio = 416 / max(height, width)
    canvas = np.full((416, 416, 3), 114, np.uint8)
    w, h = int(width * ratio), int(height * ratio)
    canvas[:h, :w] = cv2.resize(image, (w, h))
    x = canvas.transpose(2, 0, 1).astype(np.float32)[None]
    start = time.perf_counter()
    y = model.run(None, {model.get_inputs()[0].name: x})[0][0]
    latency = time.perf_counter() - start
    boxes = []
    scores = []
    offset = 0
    for stride in [8, 16, 32]:
        n = 416 // stride
        block = y[offset : offset + n * n]
        offset += n * n
        conf = block[:, 4] * block[:, 5]
        for i in np.flatnonzero((conf >= threshold) & (block[:, 5:].argmax(1) == 0)):
            cx, cy = (block[i, :2] + [i % n, i // n]) * stride / ratio
            dx, dy = np.exp(block[i, 2:4]) * stride / ratio / 2
            left, top = max(cx - dx, 0), max(cy - dy, 0)
            right, bottom = min(cx + dx, width), min(cy + dy, height)
            if right > left and bottom > top:
                boxes.append(
                    [float(left), float(top), float(right - left), float(bottom - top)]
                )
                scores.append(float(conf[i]))
    return [
        (boxes[i], scores[i]) for i in cv2.dnn.NMSBoxes(boxes, scores, threshold, 0.45)
    ], latency


def iou(a, b):
    x, y, w, h = a
    u, v, r, s = b
    area = max(0, min(x + w, u + r) - max(x, u)) * max(0, min(y + h, v + s) - max(y, v))
    return area / (w * h + r * s - area)


def evaluate(root, annotations, threshold):
    model = ort.InferenceSession(
        "public/yolox.onnx", providers=["CPUExecutionProvider"]
    )
    labels = {image["id"]: [] for image in annotations["images"]}
    for a in annotations["annotations"]:
        if a["category_id"] == 1:
            if a.get("iscrowd"):
                labels.pop(a["image_id"], None)
            elif a["image_id"] in labels:
                labels[a["image_id"]].append(a["bbox"])
    errors = []
    times = []
    detections = []
    total = sum(map(len, labels.values()))
    for image in annotations["images"]:
        key = image["id"]
        if key not in labels:
            continue
        predictions, t = predict(
            model, cv2.imread(str(root / image["file_name"])), threshold
        )
        times.append(t)
        errors.append(abs(len(predictions) - len(labels[key])))
        for box, score in predictions:
            detections.append((score, key, box))
    if not times or not total:
        raise ValueError("Need annotated people outside crowd images")
    tp = 0
    for _, key, box in sorted(detections, reverse=True):
        best = max(labels[key], default=None, key=lambda gt: iou(gt, box))
        if best and iou(best, box) >= 0.5:
            tp += 1
            labels[key].remove(best)
    print(
        dict(
            images=len(times),
            precision=tp / len(detections) if detections else None,
            recall=tp / total,
            count_MAE=np.mean(errors).item(),
            latency_ms=np.mean(times).item() * 1000,
            fps=len(times) / sum(times),
        )
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("root", type=Path)
    p.add_argument("annotations", type=Path)
    p.add_argument("--threshold", type=float, default=0.4)
    args = p.parse_args()
    evaluate(args.root, json.loads(args.annotations.read_text()), args.threshold)
