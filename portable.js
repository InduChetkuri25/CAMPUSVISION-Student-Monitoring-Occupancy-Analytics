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
