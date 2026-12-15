
let ort;


async function unpack(id){
  const response=await fetch('./'+id+'.bin')
  if(!response.ok) throw Error('Could not load the detector. Check your connection and retry.')
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}
async function loadModel(){
  msg('Loading detector · 7.3 MB on first use…')
  const [wasm, model]=await Promise.all([unpack('runtime'),unpack('weights')])
  ort.env.wasm.wasmBinary=wasm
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
export function decode(data, w, h, threshold) {
  const boxes = [],
    scale = 416 / Math.max(w, h);
  let i = 0;
  for (const stride of [8, 16, 32]) {
    for (let y = 0; y < 416 / stride; y++)
      for (let x = 0; x < 416 / stride; x++, i += 85) {
        let score = data[i + 4] * data[i + 5];
        if (
          score < threshold ||
          data.subarray(i + 6, i + 85).some((p) => p > data[i + 5])
        )
          continue;
        const cx = ((x + data[i]) * stride) / scale / w,
          cy = ((y + data[i + 1]) * stride) / scale / h,
          dx = (Math.exp(data[i + 2]) * stride) / scale / w / 2,
          dy = (Math.exp(data[i + 3]) * stride) / scale / h / 2;
        const l = Math.max(0, cx - dx),
          r = Math.min(1, cx + dx),
          t = Math.max(0, cy - dy),
          b = Math.min(1, cy + dy);
        if (r > l && b > t)
          boxes.push({ l, r, t, b, score, area: (r - l) * (b - t) });
      }
  }
  const keep = [];
  for (const a of boxes.sort((a, b) => b.score - a.score)) {
    if (
      !keep.some((b) => {
        const intersection =
          Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) *
          Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
        return intersection / (a.area + b.area - intersection) > 0.45;
      })
    )
      keep.push(a);
  }
  return keep;
}
export function inside([x, y], points) {
  let hit = false;
  points.forEach(([a, b], i) => {
    const [c, d] = points[(i + 1) % points.length];
    if (b > y != d > y && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit;
  });
  return hit;
}
export function aggregate(boxes, areas) {
  const cells = {},
    zones = Object.create(null);
  for (const z of areas) if (z.kind !== "Line") zones[z.name] = 0;
  for (const { l, r, b } of boxes) {
    const p = [(l + r) / 2, b],
      k =
        Math.min(11, Math.floor(12 * b)) * 20 +
        Math.min(19, Math.floor(20 * p[0]));
    cells[k] = (cells[k] || 0) + 1;
    for (const z of areas)
      if (z.kind !== "Line" && inside(p, z.points)) zones[z.name]++;
  }
  return { cells, zones, count: boxes.length };
}
export function heat(samples) {
  const cells = Array(240).fill(0);
  for (const s of samples)
    for (const [k, v] of Object.entries(s.cells)) cells[k] += v;
  return cells;
}
// Match only adjacent frames. Discard positions after one step.
export function crossings(previous, current, lines) {
  const points = (boxes) => boxes.map((b) => [(b.l + b.r) / 2, b.b]);
  const old = points(previous),
    changes = {};
  for (const line of lines) changes[line.name] = { entries: 0, exits: 0 };
  const side = ([a, b], [c, d], [x, y]) =>
    (c - a) * (y - b) - (d - b) * (x - a);
  for (const p of points(current)) {
    let nearest = -1,
      distance = 0.15;
    old.forEach(([x, y], i) => {
      const d = Math.hypot(x - p[0], y - p[1]);
      if (d < distance) {
        nearest = i;
        distance = d;
      }
    });
    if (nearest < 0) continue;
    const [q] = old.splice(nearest, 1);
    for (const {
      points: [a, b],
      name,
    } of lines) {
      if (
        side(a, b, q) * side(a, b, p) < 0 &&
        side(p, q, a) * side(p, q, b) < 0
      )
        changes[name][side(a, b, p) > 0 ? "entries" : "exits"]++;
    }
  }
  return changes;
}


let session;
export async function detect(video, threshold) {

  if(!ort){
    ort=await import('./ort.mjs');
    ort.env.wasm.numThreads=1;
  }
  if (!session)
    session = await ort.InferenceSession.create(await loadModel(), {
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
const $ = (s) => document.querySelector(s),
  v = $("video"),
  c = $("canvas"),
  ctx = c.getContext("2d"),
  msg = (t) => ($("#status").textContent = t);
let opening = false,
  fileUrl,
  live = false,
  running = false,
  paused = false,
  token = 0,
  rows = [],
  cells = [],
  boxes = [];
function ready() {
  $("#start").disabled =
    running ||
    !$("#consent").checked ||
    (live ? !v.srcObject || opening : !fileUrl);
  $("#pause").disabled = !running;
  $("#pause").textContent = paused ? "Resume" : "Pause";
  $("#stop").disabled = !running && !opening && !v.srcObject;
  $("#camera").disabled = opening || !!v.srcObject;
  $("#camera").textContent = opening
    ? "Requesting access…"
    : v.srcObject
      ? "Camera on"
      : "Open camera";
  $("#lens").disabled = opening || running;
  $("#csv").disabled = !rows.length;
}
function finish(message) {
  token++;
  opening = running = paused = false;
  v.pause();
  v.srcObject?.getTracks().forEach((t) => t.stop());
  if (v.srcObject) v.srcObject = null;
  if (live) {
    ctx.clearRect(0, 0, c.width, c.height);
    $("#hint").hidden = false;
  }
  msg(message);
  ready();
}
function source(useCamera) {
  $("#help").hidden = true;
  finish("Ready");
  if (fileUrl) URL.revokeObjectURL(fileUrl);
  fileUrl = null;
  live = useCamera;
  v.removeAttribute("src");
  v.load();
  rows = [];
  boxes = [];
  cells = [];
  c.width = 300;
  for (const id of ["#now", "#peak", "#mean"]) $(id).textContent = "—";
  $("progress").value = 0;
  $("#hint").hidden = !live;
  if (!live) {
    fileUrl = URL.createObjectURL($("#file").files[0]);
    v.src = fileUrl;
  } else $("#file").value = "";
  msg(
    useCamera ? "Camera selected · Start to request access" : "Video selected",
  );
  ready();
}
$("#file").onchange = () => {
  if ($("#file").files.length) source(false);
};
function cameraError(e) {
  const messages = {
    NotAllowedError:
      "Camera blocked. Allow camera access in your browser and device settings.",
    SecurityError:
      "Camera blocked by browser security settings. Open this page directly in Chrome.",
    NotFoundError:
      "No camera found. Connect a camera or select another source.",
    OverconstrainedError:
      "The selected camera is unavailable. Try Default camera.",
    NotReadableError:
      "Cannot open the camera. Close other camera apps or calls, then retry.",
    AbortError: "Camera startup was interrupted. Try opening it again.",
  };
  return messages[e.name] || e.message || "Could not open camera.";
}
async function openCamera() {
  if (opening || running) return;
  source(true);
  opening = true;
  ready();
  const id = token;
  msg("Waiting for camera access. Choose Allow if asked.");
  const timeout = setTimeout(() => {
    if (token === id && opening) {
      msg(
        "Still waiting for camera permission. Check the browser address bar or open this page directly in Chrome.",
      );
      $("#help").hidden = false;
    }
  }, 6500);
  try {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
      throw Error(
        "Camera unavailable in this browser. Open the HTTPS link directly in Chrome.",
      );
    if (
      document.permissionsPolicy?.allowsFeature("camera") === false ||
      document.featurePolicy?.allowsFeature("camera") === false
    )
      throw Error(
        "This page is blocked from using the camera. Open it directly in Chrome.",
      );
    const selected = $("#lens").value;
    const video =
      selected === "auto"
        ? true
        : selected.startsWith("id:")
          ? { deviceId: { exact: selected.slice(3) } }
          : { facingMode: { ideal: selected } };
    const stream = await navigator.mediaDevices.getUserMedia({
      video,
      audio: false,
    });
    if (token !== id) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    const track = stream.getVideoTracks()[0];
    v.srcObject = stream;
    track.onended = () => {
      if (v.srcObject === stream) {
        finish("Camera disconnected. Reconnect and open it again.");
        $("#help").hidden = false;
      }
    };
    msg("Camera connected. Starting preview…");
    await Promise.race([
      v.play(),
      wait(10000).then(() => {
        throw Error("No camera video. Close other camera apps and retry.");
      }),
    ]);
    if (token !== id) return;
    opening = false;
    $("#hint").hidden = true;
    $("#help").hidden = true;
    ready();
    msg(
      "Preview on · " +
        (track.label || "Camera") +
        " · Confirm permission and tap Start analysis to count people.",
    );
    const devices = await navigator.mediaDevices
      .enumerateDevices()
      .catch(() => []);
    if (v.srcObject !== stream) return;
    const lens = $("#lens");
    lens.querySelectorAll("option[data-device]").forEach((o) => o.remove());
    for (const device of devices.filter(
      (d) => d.kind === "videoinput" && d.deviceId,
    )) {
      const option = new Option(
        device.label || "Camera " + (lens.length - 2),
        "id:" + device.deviceId,
      );
      option.dataset.device = "true";
      lens.add(option);
    }
    if ([...lens.options].some((o) => o.value === selected))
      lens.value = selected;
  } catch (e) {
    if (token === id) {
      finish(cameraError(e));
      $("#help").hidden = false;
    }
  } finally {
    clearTimeout(timeout);
  }
}
$("#camera").onclick = openCamera;
$("#lens").onchange = () => {
  if (v.srcObject && !running) openCamera();
};
$("#copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $("#copy").textContent = "Link copied";
  } catch {
    window.prompt("Copy this address", location.href);
  }
};
window.addEventListener("pagehide", () => {
  if (live) finish("Camera stopped");
});
ready();
$("#consent").onchange = () => (running ? finish("Stopped") : ready());
$("#threshold").oninput = (e) =>
  ($("output").textContent = e.target.value + "%");
$("#stop").onclick = () => finish("Stopped");
$("#pause").onclick = () => {
  paused = !paused;
  if (paused) v.pause();
  msg(paused ? "Paused" : "Analyzing");
  ready();
};
v.onended = () => finish("Complete");
v.onerror = () => {
  if (v.getAttribute("src"))
    finish("Unsupported video. Try WebM or H.264 MP4.");
};
function drawFrame() {
  const w = c.width,
    h = c.height;
  ctx.clearRect(0, 0, w, h);
  if ($("#heat").checked) {
    const max = Math.max(1, ...cells);
    cells.forEach((n, i) => {
      if (n) {
        ctx.fillStyle = "hsla(" + (175 - (170 * n) / max) + ",98%,50%,.65)";
        ctx.fillRect(
          ((i % 20) * w) / 20,
          (Math.floor(i / 20) * h) / 12,
          w / 20,
          h / 12,
        );
      }
    });
  }
  ctx.strokeStyle = ctx.fillStyle = "#51ffb5";
  ctx.lineWidth = w / 240;
  ctx.font = "bold " + Math.max(14, w / 38) + "px system-ui";
  for (const { l, r, t, b, score } of boxes) {
    ctx.strokeRect(l * w, t * h, (r - l) * w, (b - t) * h);
    ctx.fillText(
      Math.round(score * 100) + "%",
      l * w + 4,
      t * h + Math.max(17, w / 32),
    );
  }
}
$("#heat").onchange = drawFrame;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
$("#start").onclick = async () => {
  const id = ++token;
  running = true;
  rows = [];
  cells = Array(240).fill(0);
  boxes = [];
  ready();
  let peak = 0,
    total = 0;
  try {
    if (live && !v.srcObject) throw Error("Open the camera first.");
    if (!live && v.currentTime > 0) v.currentTime = 0;
    msg("Waiting for video…");
    // play() can resolve before Chrome has painted a decoded frame.
    // Register first so a short clip cannot lose its first frame.
    const firstFrame = new Promise((resolve) => {
      if (v.requestVideoFrameCallback) {
        v.requestVideoFrameCallback(resolve);
      } else {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      }
    });
    await v.play();
    if (token !== id) return;
    await Promise.race([
      firstFrame,
      wait(4000).then(() => {
        if (v.readyState < 2 || !v.videoWidth)
          throw Error(
            "No video frame available. Check the source and try again.",
          );
      }),
    ]);
    if (token !== id) return;
    $("#hint").hidden = true;
    msg("Loading on-device model…");
    let lastSample = 0;
    while (token === id) {
      if (paused) {
        await wait(120);
        continue;
      }
      if (v.paused) await v.play();
      if (!live) v.pause();
      const began = performance.now();
      const time = v.currentTime;
      const result = await detect(v, +$("#threshold").value / 100);
      if (token !== id) return;
      boxes = result;
      c.width = v.videoWidth;
      c.height = v.videoHeight;
      const sample = aggregate(boxes, []);
      for (const [k, n] of Object.entries(sample.cells)) cells[k] += n;
      drawFrame();
      peak = Math.max(peak, sample.count);
      total += sample.count;
      rows.push([time.toFixed(2), sample.count]);
      $("#now").textContent = sample.count;
      $("#peak").textContent = peak;
      $("#mean").textContent = (total / rows.length).toFixed(1);
      $("#csv").disabled = false;
      if (!live) $("progress").value = time / v.duration;
      if (!paused) {
        const timestamp = performance.now();
        const rate =
          live && lastSample
            ? " · " + (1000 / (timestamp - lastSample)).toFixed(1) + " counts/s"
            : "";
        lastSample = timestamp;
        msg("Analyzing · " + rows.length + " samples" + rate);
        await v.play();
      }
      await wait(live ? Math.max(16, 125 - (performance.now() - began)) : 400);
    }
  } catch (e) {
    if (token === id) finish(e.message);
  }
};
$("#csv").onclick = () => {
  const a = document.createElement("a");
  a.download = "CampusVision.csv";
  a.href = URL.createObjectURL(
    new Blob(["seconds,people\n" + rows.map((r) => r.join(",")).join("\n")], {
      type: "text/csv",
    }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

const blocks=[[18620, 96, 192], [92773, 48, 192], [129870, 48, 192], [166964, 48, 48], [176412, 48, 432], [259588, 96, 96], [296876, 96, 864], [629077, 96, 192], [703230, 96, 192], [777382, 96, 96], [814670, 96, 864], [1146872, 192, 192], [1295139, 192, 1728], [2623054, 192, 384], [2918777, 192, 384], [3214500, 192, 192], [3362767, 192, 1728], [4690682, 384, 384], [5282083, 96, 96], [5319371, 96, 864], [5651571, 96, 864], [5983771, 96, 864], [6315971, 96, 864], [6648172, 96, 192], [6722324, 96, 864], [7054524, 96, 864], [7386724, 96, 864], [7718924, 96, 864], [8051125, 96, 384], [8199005, 96, 864], [8531205, 96, 864], [8863405, 96, 864], [9195605, 96, 864], [9527834, 80, 96], [9558912, 80, 96], [9589990, 80, 96], [9621066, 4, 96], [9622652, 4, 96], [9624238, 4, 96], [9625824, 1, 96], [9626246, 1, 96], [9626668, 1, 96], [9627090, 24, 108], [9637590, 48, 216], [9679290, 24, 48], [9684028, 24, 48], [9688766, 24, 24], [9691202, 24, 216], [9712068, 48, 48], [9721514, 96, 432], [9887824, 48, 96], [9906486, 48, 96], [9925146, 48, 48], [9934592, 48, 432], [10017764, 48, 48], [10027210, 48, 432], [10110382, 48, 48], [10119828, 48, 432], [10203002, 96, 96], [10240289, 192, 864], [10904649, 96, 192], [10978800, 96, 192], [11052950, 96, 96], [11090236, 96, 864], [11422434, 96, 96], [11459720, 96, 864], [11791918, 96, 96], [11829204, 96, 864], [12161404, 192, 192], [12309671, 384, 1728], [14965456, 192, 384], [15261177, 384, 768], [16442402, 192, 384], [16738123, 192, 384], [17033844, 192, 192], [17182109, 192, 1728], [18510022, 384, 384], [19101423, 192, 384], [19397143, 96, 384], [19545022, 96, 384], [19692900, 96, 96], [19730186, 96, 864], [20062386, 192, 192]];