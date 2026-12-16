import React, {
  useState as state,
  useEffect as effect,
  useRef as ref,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Scan,
  LayoutDashboard,
  Video,
  Building2,
  ChartNoAxesCombined,
  Bell,
  Settings,
  ShieldCheck,
  Sun,
  Moon,
  Menu,
  LogOut,
  ChevronRight,
  Maximize,
  Upload,
  Users,
  History,
  Activity,
  Camera,
  ArrowRight,
  Layers,
  Download,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { api } from "./api";
import { aggregate, heat, inside, crossings } from "./analytics";
import "./style.css";
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
const fmt = (t) => new Date(t * 1000).toLocaleString(),
  avg = (s) => (s.samples ? (s.total / s.samples).toFixed(1) : "—");
const pages = {
  Dashboard: LayoutDashboard,
  "Live monitoring": Video,
  "Multi-camera": Layers,
  "Video analysis": Upload,
  Zones: Layers,
  Facilities: Building2,
  Cameras: Camera,
  Analytics: ChartNoAxesCombined,
  Alerts: Bell,
  "Session history": History,
  Reports: Download,
  "Model performance": Activity,
  "Privacy center": ShieldCheck,
  Administration: Users,
  Settings: Settings,
};
function Brand() {
  return (
    <strong className="brand">
      <Scan />
      CampusVision
    </strong>
  );
}
function Form({ submit, children, label = "Save" }) {
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const f = e.currentTarget,
          b = f.querySelector("[type=submit]");
        b.disabled = true;
        try {
          await submit(Object.fromEntries(new FormData(f)));
          f.reset();
        } finally {
          b.disabled = false;
        }
      }}
    >
      {children}
      <button type="submit">
        {label}
        <ArrowRight />
      </button>
    </form>
  );
}
function Input({ name = "name", title = "Name", ...props }) {
  return (
    <label>
      {title}
      <input name={name} required {...props} />
    </label>
  );
}
function Select({ list, name = "parent", title, optional = false, ...props }) {
  return (
    <label>
      {title}
      <select name={name} required={!optional} {...props}>
        {optional && <option value="">Unassigned</option>}
        {list.map((r) => (
          <option key={r.id || r} value={r.id || r}>
            {r.name || r}
          </option>
        ))}
      </select>
    </label>
  );
}
function Auth({ reload }) {
  const [mode, set] = state("register");
  return (
    <div className="auth">
      <section>
        <Brand />
        <div>
          <small>OCCUPANCY INTELLIGENCE</small>
          <h1>
            See how your
            <br />
            campus <em>moves.</em>
          </h1>
          <p>
            Measure room usage, explore activity patterns and manage capacity
            while keeping identities private.
          </p>
        </div>
        <svg className="city" viewBox="0 0 640 300" aria-hidden="true">
          <defs>
            <pattern
              id="windows"
              width="23"
              height="25"
              patternUnits="userSpaceOnUse"
            >
              <rect width="15" height="16" fill="#58e5cd" opacity=".38" />
            </pattern>
          </defs>
          <g stroke="#4b958f" fill="none">
            {Array.from({ length: 27 }, (_, i) => (
              <path
                key={i}
                d={`M${i * 42 - 500} 300l600 -240 M${i * 42 - 20} 300l-600 -240`}
                opacity=".28"
              />
            ))}
          </g>
          {[
            [85, 226, 136, 69],
            [295, 163, 170, 112],
            [452, 225, 120, 88],
            [215, 295, 190, 87],
          ].map(([x, y, w, h]) => (
            <g key={x} transform={`translate(${x} ${y})`} stroke="#73d8cc">
              <g transform="skewY(22)">
                <rect y={-h} width={w} height={h} fill="#103749" />
                <rect
                  x="6"
                  y={6 - h}
                  width={w - 12}
                  height={h - 10}
                  fill="url(#windows)"
                  stroke="none"
                />
              </g>
              <g transform={`translate(${w} ${w * 0.404}) skewY(-22)`}>
                <rect y={-h} width="86" height={h} fill="#102638" />
              </g>
              <path
                fill="#235766"
                d={`M0 ${-h}l86 -34.75 l${w} ${w * 0.404} l-86 34.75Z`}
              />
            </g>
          ))}
        </svg>
        <footer>
          <ShieldCheck /> Local inference · Aggregate storage
        </footer>
      </section>
      <article>
        <div>
          <small>CAMPUSVISION / 2.0</small>
          <h2>
            {
              {
                register: "Create your workspace",
                login: "Welcome back",
                reset: "Reset password",
              }[mode]
            }
          </h2>
          <div className="tabs">
            {["register", "login", "reset"].map((k, i) => (
              <button
                key={k}
                className={mode === k ? "active" : ""}
                onClick={() => set(k)}
              >
                {["Register", "Sign in", "Recover"][i]}
              </button>
            ))}
          </div>
          <Form
            key={mode}
            label={
              {
                register: "Create workspace",
                login: "Sign in",
                reset: "Reset password",
              }[mode]
            }
            submit={async (x) => {
              const r = await api("auth/" + mode, x);
              if (r.recovery)
                window.prompt(
                  "Save this one-time recovery key securely. It will not be shown again.",
                  r.recovery,
                );
              await reload();
            }}
          >
            {mode === "register" && (
              <Input
                name="institution"
                title="Institution"
                placeholder="University or college"
              />
            )}
            <Input
              name="email"
              title="Email address"
              type="email"
              placeholder="you@campus.edu"
            />
            <Input
              name="password"
              title={mode === "reset" ? "New password" : "Password"}
              type="password"
              minLength={10}
              placeholder="At least 10 characters"
            />
            {mode !== "register" && (
              <Input
                name="code"
                title={
                  mode === "reset"
                    ? "Recovery key"
                    : "Authenticator code (if enabled)"
                }
                required={mode === "reset"}
              />
            )}
          </Form>
          <p>By CHETKURI INDU</p>
        </div>
      </article>
    </div>
  );
}
function Stats({ items }) {
  return (
    <div className="stats">
      {Object.entries(items).map(([k, v]) => (
        <article key={k}>
          <p>{k}</p>
          <b>{v ?? "—"}</b>
        </article>
      ))}
    </div>
  );
}
function Chart({ samples }) {
  return (
    <article>
      <h3>Occupancy over time</h3>
      {samples.length ? (
        <ResponsiveContainer width="100%" height={210}>
          <AreaChart data={samples}>
            <CartesianGrid vertical={false} stroke="#82939f33" />
            <XAxis
              dataKey="seconds"
              tickFormatter={(t) => Math.round(t) + "s"}
            />
            <YAxis allowDecimals={false} width={30} />
            <Tooltip />
            <Area
              type="stepAfter"
              dataKey="count"
              stroke="#099f89"
              fill="#20d7b733"
              dot={samples.length < 50}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      ) : (
        <p>
          No samples yet. Start an authorized session to populate this chart.
        </p>
      )}
    </article>
  );
}
function Table({ head, rows }) {
  return (
    <div className="table">
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p>No records yet.</p>}
    </div>
  );
}
const latest = (items) =>
  items.filter((z, i) => items.findIndex((r) => r.name === z.name) === i);
function draw(canvas, zones, boxes = [], cells = [], opacity = 0.7) {
  const c = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height;
  c.clearRect(0, 0, w, h);
  const max = Math.max(...cells, 1);
  cells.forEach((v, i) => {
    if (v) {
      c.fillStyle = `hsla(${175 - (170 * v) / max},95%,52%,${opacity})`;
      c.fillRect(
        ((i % 20) * w) / 20,
        (Math.floor(i / 20) * h) / 12,
        w / 20,
        h / 12,
      );
    }
  });
  c.lineWidth = 3;
  c.font = "bold 16px sans-serif";
  for (const z of zones) {
    c.beginPath();
    z.points.forEach(([x, y]) => c.lineTo(x * w, y * h));
    if (z.kind !== "Line") {
      c.closePath();
      c.fillStyle = "#36deca25";
      c.fill();
    }
    c.strokeStyle = "#53f5d3";
    c.stroke();
    if (z.points.length) {
      c.fillStyle = "#fff";
      c.fillText(z.name, z.points[0][0] * w, z.points[0][1] * h + 18);
    }
  }
  for (const { l, r, t, b, score } of boxes) {
    c.strokeStyle = c.fillStyle = "#75fdba";
    c.strokeRect(l * w, t * h, (r - l) * w, (b - t) * h);
    c.fillText(Math.round(score * 100) + "%", l * w + 5, t * h + 20);
  }
}
function Zones({ areas, cam, save }) {
  const [points, P] = state([]),
    [kind, K] = state("Rectangle"),
    canvas = ref();
  effect(
    () => draw(canvas.current, [...areas, { points, kind, name: "Draft" }]),
    [points, areas, kind],
  );
  return (
    <article>
      <h3>Configure zones</h3>
      <p>
        Tap opposite corners for a rectangle, consecutive vertices for a polygon
        or two endpoints for a reference line. Save the same name to revise.
      </p>
      <canvas
        className="gridmap"
        ref={canvas}
        width="960"
        height="540"
        onClick={(e) => {
          const r = e.target.getBoundingClientRect(),
            x = (e.clientX - r.left) / r.width,
            y = (e.clientY - r.top) / r.height;
          if (kind === "Rectangle" && points.length === 1) {
            const [a, b] = points[0];
            P([
              [a, b],
              [x, b],
              [x, y],
              [a, y],
            ]);
          } else
            P(
              kind !== "Polygon" && points.length >= 2
                ? [[x, y]]
                : [...points, [x, y]],
            );
        }}
      />
      <div className="row">
        <Select
          title="Shape"
          list={["Rectangle", "Polygon", "Line"]}
          value={kind}
          onChange={(e) => {
            K(e.target.value);
            P([]);
          }}
        />
        <button className="soft" onClick={() => P([])}>
          Clear draft
        </button>
      </div>
      <Form
        label="Save zone"
        submit={async (x) => {
          await save("zones", { ...x, parent: cam, kind, points });
          P([]);
        }}
      >
        <Input />
        <Input
          title="Capacity"
          name="capacity"
          type="number"
          min="1"
          defaultValue="10"
        />
      </Form>
    </article>
  );
}
function Monitor({ d, file, cam, areas, reload }) {
  const video = ref(),
    canvas = ref(),
    run = ref(),
    url = ref(),
    [status, S] = state("Idle"),
    [samples, A] = state([]),
    [consent, C] = state(false),
    [paused, P] = state(false),
    [fps, F] = state(2),
    [overlay, H] = state(false),
    [device, D] = state("environment");
  const last = samples.at(-1),
    camera = d.cameras.find((x) => x.id === cam);
  const remote = !file && camera?.kind !== "Browser";
  const options = ref();
  options.current = { fps, overlay, areas };
  async function stop(message = "Stopped") {
    const r = run.current;
    run.current = null;
    if (r) {
      clearTimeout(r.timer);
      r.stream?.getTracks().forEach((t) => t.stop());
      video.current?.pause?.();
      P(false);
      S(message);
      if (r.id) {
        await api("stop", { parent: r.id });
        await reload();
      }
    }
  }
  effect(
    () => () => {
      stop();
      if (url.current) URL.revokeObjectURL(url.current);
    },
    [],
  );
  async function start() {
    if (run.current) return;
    const v = video.current,
      r = { history: [], start: performance.now() };
    draw(canvas.current, []);
    run.current = r;
    A([]);
    S("Connecting");
    async function fail(e) {
      if (run.current !== r) return;
      const message = e.message || "Processing failed";
      await stop(message);
      await api("alert", { name: message.slice(0, 120) });
      await reload();
    }
    try {
      if (!file) {
        if (camera.kind === "Browser") {
          if (!navigator.mediaDevices?.getUserMedia)
            throw Error("Camera access requires HTTPS and a supported browser");
          r.stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: device },
            audio: false,
          });
          if (run.current !== r) {
            r.stream.getTracks().forEach((t) => t.stop());
            return;
          }
          v.srcObject = r.stream;
          r.stream.getVideoTracks()[0].onended = () =>
            fail(Error("Camera offline"));
        }
      }
      if (!remote) await v.play();
      if (file) v.pause();
      if (run.current !== r) return;
      const { id } = await api("start", { parent: cam, consent });
      if (run.current !== r) return api("stop", { parent: id });
      r.id = id;
      S("Loading model");
      const { detect } = await import("./detector");
      async function frame() {
        if (run.current !== r || r.busy || r.paused) return;
        r.busy = true;
        try {
          if (remote) {
            let response;
            for (let attempt = 0; attempt < 3; attempt++) {
              response = await fetch("/api/frame/" + id);
              if (response.ok) break;
              if (attempt === 2) throw Error((await response.json()).detail);
              await new Promise((done) => setTimeout(done, 800));
              if (run.current !== r) return;
            }
            const bmp = await createImageBitmap(await response.blob());
            v.width = bmp.width;
            v.height = bmp.height;
            v.getContext("2d").drawImage(bmp, 0, 0);
            bmp.close();
            v.videoWidth = v.width;
            v.videoHeight = v.height;
            v.currentTime = (performance.now() - r.start) / 1000;
          }
          if (!v.videoWidth || v.readyState < 2) {
            if (v.error || performance.now() - (r.lastReady || r.start) > 12000)
              throw Error("Camera offline or unsupported codec");
            return;
          }
          r.lastReady = performance.now();
          const now = performance.now(),
            seconds = v.currentTime;
          if (file) v.pause();
          const boxes = await detect(v, d.model_versions[0].threshold);
          if (run.current !== r) return;
          const sample = {
            crossings: crossings(
              r.previous || [],
              boxes,
              options.current.areas.filter((z) => z.kind === "Line"),
            ),
            ...aggregate(boxes, options.current.areas),
            latency: performance.now() - now,
            seconds,
          };
          await api("sample", { ...sample, parent: id });
          if (run.current !== r) return;
          r.previous = boxes;
          r.history.push(sample);
          A([...r.history]);
          S("Monitoring");
          canvas.current.height = (960 * v.videoHeight) / v.videoWidth;
          draw(
            canvas.current,
            options.current.areas,
            boxes,
            options.current.overlay ? heat(r.history) : [],
          );
          if (file && !r.paused) await v.play();
        } catch (e) {
          await fail(e);
        } finally {
          r.busy = false;
          if (run.current === r && !r.paused)
            r.timer = setTimeout(frame, 1000 / options.current.fps);
        }
      }
      r.frame = frame;
      frame();
    } catch (e) {
      fail(e);
    }
  }
  return (
    <>
      <article>
        <div className="row">
          <h3>{camera?.name}</h3>
          <span className="badge">{paused ? "Paused" : status}</span>
        </div>
        <div className="screen">
          {remote ? (
            <canvas className="feed" ref={video} />
          ) : (
            <video
              ref={video}
              muted
              playsInline
              onEnded={() => stop("Complete")}
              onError={() => {
                S("Unsupported video codec or unavailable source");
                stop("Unsupported video codec or unavailable source");
              }}
            />
          )}
          {!last && !run.current && (
            <div>
              <Video /> Ready for an authorized source
            </div>
          )}
          <canvas ref={canvas} width="960" height="540" />
        </div>
        {file && (
          <>
            <progress
              value={last?.seconds || 0}
              max={video.current?.duration || 1}
            />
            <input
              aria-label="Video file"
              disabled={!!run.current}
              type="file"
              accept="video/*"
              onChange={(e) => {
                if (!e.target.files.length) return;
                if (url.current) URL.revokeObjectURL(url.current);
                video.current.src = url.current = URL.createObjectURL(
                  e.target.files[0],
                );
                video.current.load();
                S("Video selected");
                A([]);
                draw(canvas.current, []);
              }}
            />
          </>
        )}
        <div className="row">
          {!file && camera?.kind === "Browser" && (
            <Select
              title="Lens"
              disabled={!!run.current}
              list={["environment", "user"]}
              value={device}
              onChange={(e) => D(e.target.value)}
            />
          )}
          <Select
            title="Target samples/s"
            list={[1, 2, 4, 8]}
            value={fps}
            onChange={(e) => F(+e.target.value)}
          />
          <label>
            <input
              type="checkbox"
              checked={overlay}
              onChange={() => H(!overlay)}
            />{" "}
            Heatmap
          </label>
        </div>
        <label>
          <input
            type="checkbox"
            disabled={!!run.current}
            checked={consent}
            onChange={() => C(!consent)}
          />{" "}
          I am authorized to process this source.
        </label>
        <div className="row">
          {!run.current ? (
            <button
              disabled={!consent || !camera || (file && !url.current)}
              onClick={start}
            >
              Start analysis
            </button>
          ) : (
            <>
              <button
                disabled={!last}
                onClick={() => {
                  const r = run.current;
                  r.paused = !paused;
                  P(!paused);
                  if (paused) {
                    video.current.play?.();
                    r.frame();
                  } else {
                    clearTimeout(r.timer);
                    video.current.pause?.();
                  }
                }}
              >
                {paused ? "Resume" : "Pause"}
              </button>
              <button onClick={() => stop()}>Stop</button>
            </>
          )}
          <button
            className="soft"
            title="Fullscreen"
            onClick={() => canvas.current.parentNode.requestFullscreen()}
          >
            <Maximize />
          </button>
          {last && d.privacy_settings[0].snapshots && (
            <button
              onClick={() => {
                const c = canvas.current.cloneNode();
                const ctx = c.getContext("2d");
                ctx.drawImage(video.current, 0, 0, c.width, c.height);
                ctx.drawImage(canvas.current, 0, 0);
                download(c.toDataURL(), "snapshot.png");
              }}
            >
              Snapshot
            </button>
          )}
        </div>
      </article>
      <Stats
        items={{
          Occupancy: last?.count,
          Peak: samples.length
            ? Math.max(...samples.map((s) => s.count))
            : null,
          Utilization: last
            ? Math.round((last.count / camera.capacity) * 100) + "%"
            : null,
          "Inference FPS": last ? (1000 / last.latency).toFixed(1) : null,
          ...last?.zones,
          ...Object.fromEntries(
            Object.entries(last?.crossings || {}).map(([name]) => [
              name + " in / out",
              ["entries", "exits"]
                .map((k) =>
                  samples.reduce(
                    (total, s) => total + (s.crossings[name]?.[k] || 0),
                    0,
                  ),
                )
                .join(" / "),
            ]),
          ),
        }}
      />
      <Chart samples={samples} />
    </>
  );
}
function download(href, name) {
  const a = document.createElement("a");
  a.download = name;
  a.href = href;
  a.click();
}
function Analysis({ d, sid, setId }) {
  const [samples, A] = state([]),
    [from, F] = state(0),
    [to, T] = state(""),
    [opacity, O] = state(0.7),
    [zone, Z] = state(""),
    canvas = ref();
  const sessions = d.monitoring_sessions,
    s = sessions.find((x) => x.id === sid) || sessions[0],
    privacy = d.privacy_settings[0];
  effect(() => {
    let active = true;
    if (s)
      api("history/" + s.id).then((data) => {
        if (active) A(data);
      });
    return () => {
      active = false;
    };
  }, [s?.id, s?.samples]);
  const data = samples.filter(
      (x) => x.seconds >= from && (to === "" || x.seconds <= +to),
    ),
    areas = latest(
      d.zones.filter((z) => z.parent === s?.camera && z.kind !== "Line"),
    ),
    selected = areas.find((x) => x.id === zone);
  effect(() => {
    if (canvas.current)
      draw(
        canvas.current,
        selected ? [selected] : areas,
        [],
        heat(data).map((v, k) =>
          !selected ||
          inside(
            [((k % 20) + 0.5) / 20, (Math.floor(k / 20) + 0.5) / 12],
            selected.points,
          )
            ? v
            : 0,
        ),
        opacity,
      );
  });
  if (!s) return <article>No sessions recorded yet.</article>;
  return (
    <>
      <article>
        <Select
          title="Session"
          list={sessions.map((s) => ({
            ...s,
            name: s.name + " · " + fmt(s.ts),
          }))}
          value={s.id}
          onChange={(e) => {
            setId(e.target.value);
            F(0);
            T("");
            Z("");
          }}
        />
        <div className="row">
          <Input
            title="From (s)"
            type="number"
            min={0}
            value={from}
            onChange={(e) => F(+e.target.value)}
          />
          <Input
            title="To (s)"
            type="number"
            min={0}
            value={to}
            onChange={(e) => T(e.target.value)}
          />
        </div>
      </article>
      <Stats
        items={{
          Peak: data.length ? Math.max(...data.map((x) => x.count)) : null,
          Average: data.length
            ? (data.reduce((v, x) => v + x.count, 0) / data.length).toFixed(1)
            : null,
          "Duration (s)": s.seconds.toFixed(1),
          "Over capacity": data.filter((x) => x.count > s.capacity).length,
        }}
      />
      <Chart samples={data} />
      <article>
        <h3>Spatial activity</h3>
        <canvas width={960} height={540} className="gridmap" ref={canvas} />
        <div className="row">
          <Select
            title="Zone filter (unassigned shows all)"
            optional
            list={areas}
            value={zone}
            onChange={(e) => Z(e.target.value)}
          />
          <Input
            title="Opacity"
            type="range"
            min="0"
            max="1"
            step=".05"
            value={opacity}
            onChange={(e) => O(+e.target.value)}
          />
          <button className="soft" onClick={() => F(s.seconds + 1)}>
            Reset heatmap
          </button>
          <button
            className="soft"
            onClick={() => {
              F(0);
              T("");
            }}
          >
            All time
          </button>
        </div>
        {privacy.exports && d.role !== "Viewer" && (
          <div className="row">
            <button
              onClick={async () => {
                const a = await api("history/" + s.id + "?export=true");
                const url = URL.createObjectURL(
                  new Blob(
                    [
                      "seconds,count,latency_ms\n" +
                        a
                          .map((x) => [x.seconds, x.count, x.latency].join(","))
                          .join("\n"),
                    ],
                    { type: "text/csv" },
                  ),
                );
                download(url, "occupancy.csv");
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}
            >
              Export CSV
            </button>
            <button
              onClick={() =>
                download(canvas.current.toDataURL(), "heatmap.png")
              }
            >
              Save PNG
            </button>
            <button onClick={() => print()}>Print / PDF</button>
          </div>
        )}
      </article>
    </>
  );
}
function App() {
  const [d, Data] = state(),
    [page, Page] = state("Dashboard"),
    [error, E] = state(""),
    [dark, Theme] = state(false),
    [open, MenuOpen] = state(false),
    [camera, C] = state(""),
    [sid, Id] = state(""),
    [secret, Secret] = state(""),
    [advanced, Advance] = state(false);
  const lastAlert = ref();
  async function reload() {
    try {
      const next = await api("state");
      const first = next.alerts[0];
      if (
        lastAlert.current !== undefined &&
        first &&
        first.id !== lastAlert.current &&
        localStorage.getItem("alertSound") === "on"
      )
        E(first.name);
      lastAlert.current = first?.id || "";
      Data(next);
    } catch (e) {
      if (e.message === "Sign in") Data(null);
      else E(e.message);
    }
  }
  effect(() => {
    window.onunhandledrejection = (e) => {
      E(e.reason.message);
      if (e.reason.message === "Sign in") Data(null);
    };
    reload();
    const ws = new WebSocket(
      location.origin.replace(/^http/, "ws") + "/updates",
    );
    ws.onmessage = () => {
      if (!document.querySelector(".auth")) reload();
    };
    return () => ws.close();
  }, []);
  function go(k) {
    Page(k);
    MenuOpen(false);
    E("");
    window.scrollTo(0, 0);
  }
  async function save(k, x) {
    const a = await api(k, x);
    await reload();
    if (a.recovery)
      window.prompt(
        "Share this one-time recovery key securely with the invited member. Use Recover to set their password.",
        a.recovery,
      );
    return a;
  }
  const err = error && (
    <button role="alert" onClick={() => E("")}>
      {error} ×
    </button>
  );
  if (!d)
    return (
      <>
        {err}
        {d === undefined ? "Connecting…" : <Auth reload={reload} />}
      </>
    );
  const sessions = d.monitoring_sessions,
    sub = d.subscriptions[0],
    privacy = d.privacy_settings[0],
    cam = camera || d.cameras[0]?.id,
    zones = d.zones.filter((z) => z.parent === cam),
    areas = latest(zones),
    alerts = d.alerts.filter((a) => a.status !== "Resolved"),
    model = d.model_versions[0];
  const nav = (k) => (
    <button
      key={k}
      className={page === k ? "chosen" : ""}
      onClick={() => go(k)}
    >
      {React.createElement(pages[k])}
      {k}
      {k === "Alerts" && alerts.length > 0 && <span>{alerts.length}</span>}
    </button>
  );
  const history = (
    <article>
      <h3>Session history</h3>
      <Table
        head={[
          "Camera",
          "Started",
          "Status",
          "Peak",
          "Average",
          "Samples",
          "Violations",
          "",
        ]}
        rows={sessions.map((s) => [
          s.name,
          fmt(s.ts),
          s.closed
            ? "Closed"
            : Date.now() / 1000 - s.updated < 30
              ? "Live"
              : "Inactive",
          s.samples ? s.peak : "—",
          avg(s),
          s.samples,
          s.violations,
          <button
            className="soft"
            onClick={() => {
              Id(s.id);
              go("Analytics");
            }}
          >
            View
          </button>,
        ])}
      />
    </article>
  );
  function facility(key, parent) {
    return (
      <article key={key}>
        <h3 className="capitalize">{key}</h3>
        <Form
          label={"Add " + key.slice(0, -1)}
          submit={async (x) => {
            const r = await save(key, x);
            if (key === "cameras") C(r.id);
          }}
        >
          <Input />
          {parent && (
            <Select
              title={parent.slice(0, -1)}
              optional={key === "cameras"}
              list={d[parent]}
            />
          )}
          {["rooms", "cameras"].includes(key) && (
            <Input
              type="number"
              title="Capacity"
              name="capacity"
              min={1}
              defaultValue={30}
            />
          )}
          {key === "cameras" && (
            <>
              <Select
                name="kind"
                title="Source"
                list={["Browser", "USB", "RTSP"]}
              />
              <label>
                <input type="checkbox" name="consent" required /> I have
                authorization for this camera or video source.
              </label>
              <p>
                Use Browser for webcam or files. USB and RTSP need server
                provisioning.
              </p>
              {d.cameras
                .filter((c) => c.kind !== "Browser")
                .map((c) => (
                  <p key={c.id}>
                    {c.name} · {c.id}
                  </p>
                ))}
            </>
          )}
        </Form>
        <Table
          head={["Name", "Location", "Type", "Capacity"]}
          rows={d[key].map((x) => [
            x.name,
            d[parent]?.find((p) => p.id === x.parent)?.name || "—",
            x.kind || "—",
            ["rooms", "cameras"].includes(key) ? x.capacity : "—",
          ])}
        />
      </article>
    );
  }
  function content() {
    const role = d.roles.indexOf(d.role);
    if (
      (role > 3 &&
        ["Live monitoring", "Multi-camera", "Video analysis"].includes(page)) ||
      (role > 2 && ["Facilities", "Cameras", "Zones"].includes(page)) ||
      (role > 1 && page === "Administration")
    )
      return (
        <article>
          Access restricted for {d.role}. Contact your institution owner.
        </article>
      );
    switch (page) {
      case "Dashboard":
        return (
          <>
            <div className="hero">
              <small>WORKSPACE OVERVIEW</small>
              <h2>{d.institutions[0].name}</h2>
              <p>
                Track occupancy by source. Overlapping views are never summed.
              </p>
              <div className="row">
                <button
                  onClick={() =>
                    go(d.cameras.length ? "Live monitoring" : "Cameras")
                  }
                >
                  <Camera />
                  {d.cameras.length ? "Open monitor" : "Register camera"}
                </button>
                <button className="soft" onClick={() => go("Video analysis")}>
                  <Upload /> Analyze video
                </button>
              </div>
            </div>
            <Stats
              items={{
                Cameras: d.cameras.length,
                Rooms: d.rooms.length,
                Sessions: sessions.length,
                "Active alerts": alerts.length,
              }}
            />
            <h3>Camera workspace</h3>
            <div className="cards">
              {!d.cameras.length && (
                <article>
                  <Camera />
                  <h3>Connect your first source</h3>
                  <p>
                    Register a camera or video source to start collecting
                    occupancy data.
                  </p>
                </article>
              )}
              {d.cameras.map((c) => {
                const s = sessions.find((x) => x.camera === c.id),
                  active = s && !s.closed && Date.now() / 1000 - s.updated < 30;
                return (
                  <article key={c.id}>
                    <span className="badge">
                      {active ? "Live" : "Inactive"}
                    </span>
                    <h3>{c.name}</h3>
                    <p>
                      {active ? s.current : "—"} / {c.capacity} people
                    </p>
                    <button
                      onClick={() => {
                        C(c.id);
                        go("Live monitoring");
                      }}
                    >
                      Monitor
                      <ChevronRight />
                    </button>
                  </article>
                );
              })}
            </div>
            {history}
          </>
        );
      case "Facilities":
        return (
          <div className="cards">
            {facility("campuses")}
            {facility("buildings", "campuses")}
            {facility("rooms", "buildings")}
          </div>
        );
      case "Cameras":
        return facility("cameras", "rooms");
      case "Live monitoring":
      case "Video analysis":
      case "Zones":
        if (!cam) return facility("cameras", "rooms");
        return (
          <>
            <Select
              title="Camera / source"
              list={d.cameras}
              value={cam}
              onChange={(e) => C(e.target.value)}
            />
            {page === "Zones" ? (
              <>
                <Zones key={cam} areas={areas} cam={cam} save={save} />
                <article>
                  <Table
                    head={["Revision", "Name", "Capacity", "Shape"]}
                    rows={zones.map((z) => [
                      fmt(z.ts),
                      z.name,
                      z.capacity,
                      z.kind,
                    ])}
                  />
                </article>
              </>
            ) : (
              <Monitor
                key={cam + page}
                {...{ d, cam, areas, reload }}
                file={page === "Video analysis"}
              />
            )}
          </>
        );
      case "Multi-camera":
        return (
          <div className="cards">
            {d.cameras.length
              ? d.cameras.map((c) => (
                  <div key={c.id}>
                    <Monitor
                      d={d}
                      file={false}
                      cam={c.id}
                      areas={latest(d.zones.filter((z) => z.parent === c.id))}
                      reload={reload}
                    />
                  </div>
                ))
              : facility("cameras", "rooms")}
          </div>
        );
      case "Session history":
        return history;
      case "Analytics":
        return <Analysis {...{ d, sid, setId: Id }} />;
      case "Reports":
        return (
          <>
            {history}
            <article>
              <h3>Observed camera activity</h3>
              <Table
                head={[
                  "Source",
                  "Completed sessions",
                  "Analyzed seconds",
                  "Last sample",
                ]}
                rows={d.cameras.map((c) => {
                  const ss = d.reports.filter((s) => s.camera === c.id);
                  return [
                    c.name,
                    ss.length,
                    ss.reduce((n, s) => n + s.seconds, 0).toFixed(1),
                    ss[0]?.updated ? fmt(ss[0].updated) : "—",
                  ];
                })}
              />
            </article>
            <article>
              <button
                onClick={async () => {
                  await api("report", {});
                  Advance(true);
                }}
              >
                Facility utilization report
              </button>
              {advanced &&
                sub.plan !== "Starter" &&
                ["rooms", "buildings", "campuses"].map((key, index) => (
                  <div key={key}>
                    <h3 className="capitalize">{key}</h3>
                    <Table
                      head={["Name", "Sessions", "Peak", "Mean utilization"]}
                      rows={d[key].map((loc) => {
                        const a = d.reports.filter((r) => {
                          let id = r.camera;
                          for (const k of [
                            "cameras",
                            "rooms",
                            "buildings",
                          ].slice(0, index + 1))
                            id = d[k].find((x) => x.id === id)?.parent;
                          return loc.id === id && r.samples;
                        });
                        return [
                          loc.name,
                          a.length,
                          a.length ? Math.max(...a.map((x) => x.peak)) : "—",
                          a.length
                            ? (
                                (100 *
                                  a.reduce(
                                    (v, x) =>
                                      v + x.total / x.samples / x.capacity,
                                    0,
                                  )) /
                                a.length
                              ).toFixed(1) + "%"
                            : "—",
                        ];
                      })}
                    />
                  </div>
                ))}
              {privacy.exports && advanced && (
                <button onClick={() => print()}>Print PDF</button>
              )}
            </article>
          </>
        );
      case "Alerts":
        return (
          <article>
            <label>
              <input
                type="checkbox"
                defaultChecked={localStorage.getItem("alertSound") === "on"}
                onChange={(e) =>
                  localStorage.setItem(
                    "alertSound",
                    e.target.checked ? "on" : "off",
                  )
                }
              />{" "}
              Highlight new alerts in this browser
            </label>
            <Table
              head={[
                "Time",
                "Alert",
                "Severity",
                "Status",
                "Assigned",
                "Actions",
              ]}
              rows={d.alerts.map((a) => [
                fmt(a.ts),
                a.name,
                a.severity,
                a.status,
                a.assignee || "—",
                a.status !== "Resolved" && (
                  <div className="row">
                    {["Acknowledged", "Resolved"].map((kind) => (
                      <button
                        key={kind}
                        onClick={() => save("resolve", { parent: a.id, kind })}
                      >
                        {kind}
                      </button>
                    ))}
                  </div>
                ),
              ])}
            />
          </article>
        );
      case "Model performance":
        return (
          <article>
            <h3>{model.name} · ONNX CPU</h3>
            <p>
              Last sample latency by session. Accuracy has not been benchmarked.
            </p>
            <Table
              head={["Source", "Latency", "Inference FPS"]}
              rows={sessions
                .filter((s) => s.latency)
                .map((s) => [
                  s.name,
                  s.latency.toFixed(0) + " ms",
                  (1000 / s.latency).toFixed(1),
                ])}
            />
            <Form submit={(x) => save("model", x)}>
              <Input
                name="threshold"
                title="Confidence threshold"
                type="number"
                step=".01"
                min=".05"
                max=".99"
                defaultValue={model.threshold}
              />
            </Form>
            {d.model_versions.map((m) => (
              <button
                key={m.id}
                className="soft"
                onClick={() => save("model", { threshold: m.threshold })}
              >
                Restore {m.threshold} · {fmt(m.ts)}
              </button>
            ))}
          </article>
        );
      case "Privacy center":
        return (
          <article>
            <h3>Aggregate-only storage</h3>
            <p>
              Use authorized footage only. No recordings or identities are
              saved. Spatial bins can reveal sensitive patterns in small groups.
              Retention runs on data access.
            </p>
            <Form
              submit={(x) =>
                save("privacy", {
                  days: x.days,
                  exports: !!x.exports,
                  snapshots: !!x.snapshots,
                })
              }
            >
              <Input
                type="number"
                min="1"
                max="365"
                title="Retention in days"
                name="days"
                defaultValue={privacy.days}
              />
              <label>
                <input
                  type="checkbox"
                  name="exports"
                  defaultChecked={privacy.exports}
                />{" "}
                Enable exports
              </label>
              <label>
                <input
                  type="checkbox"
                  name="snapshots"
                  defaultChecked={privacy.snapshots}
                />{" "}
                Allow local snapshots of footage
              </label>
            </Form>
            <button
              className="danger"
              onClick={() =>
                confirm("Delete all sessions, alerts and analytics?") &&
                save("delete", {})
              }
            >
              Delete analytics
            </button>
            <h3>Authorizations</h3>
            {d.cameras.map((c) => (
              <p key={c.id}>
                {c.name} · {c.authorizedBy} · {fmt(c.ts)}
              </p>
            ))}
            <Table
              head={["Time", "User", "Activity"]}
              rows={(d.audit_logs || []).map((a) => [
                fmt(a.ts),
                a.user,
                a.action,
              ])}
            />
          </article>
        );
      case "Administration":
        return (
          <>
            {d.role === "Institution Owner" && (
              <article>
                <Form label="Rename" submit={(x) => save("rename", x)}>
                  <Input
                    title="Institution"
                    defaultValue={d.institutions[0].name}
                  />
                </Form>
              </article>
            )}
            <article>
              <h3>Subscription · {sub.plan}</h3>
              <p>
                Simulated billing · {d.cameras.length} of {sub.limit} cameras
              </p>
              <Form label="Change plan" submit={(x) => save("plan", x)}>
                <Select
                  name="name"
                  title="Starter · Free / Professional · ₹999 monthly / Institution · Custom"
                  list={["Starter", "Professional", "Institution"]}
                  defaultValue={sub.plan}
                />
                <Input
                  name="limit"
                  type="number"
                  min="1"
                  title="Institution camera limit"
                  defaultValue={10}
                />
              </Form>
            </article>
            <article>
              <h3>Team access</h3>
              <Form label="Invite member" submit={(x) => save("team", x)}>
                <Input type="email" title="New member email" />
                <Select name="kind" title="Role" list={d.roles.slice(1)} />
              </Form>
              <Table
                head={["Email", "Role"]}
                rows={d.team.map((t) => [t.email, t.role])}
              />
            </article>
          </>
        );
      case "Settings":
        return (
          <article>
            <h3>{d.email}</h3>
            <p>{d.role}</p>
            {d.mfa ? (
              <p>Authenticator enabled</p>
            ) : secret ? (
              <>
                <p>
                  Enter this secret in your authenticator and verify a code.
                </p>
                <code>{secret}</code>
                <Form
                  submit={async (x) => {
                    await save("mfa", x);
                    Secret("");
                  }}
                >
                  <Input title="Verification code" />
                </Form>
              </>
            ) : (
              <button
                onClick={async () => Secret((await api("mfa", {})).secret)}
              >
                Set up authenticator
              </button>
            )}
            <p>
              Install from Chrome using Add to Home screen on Android or Install
              app on desktop.
            </p>
          </article>
        );
    }
  }
  return (
    <div className={dark ? "dark shell" : "shell"}>
      {err}
      <aside className={open ? "open" : ""}>
        <Brand />
        {Object.keys(pages).map(nav)}
        <button
          onClick={async () => {
            await api("logout", {});
            location.reload();
          }}
        >
          <LogOut /> Sign out
        </button>
      </aside>
      <main>
        <header>
          <button id="menu" onClick={() => MenuOpen(!open)}>
            <Menu />
          </button>
          <strong>{d.institutions[0].name}</strong>
          <button aria-label="Toggle theme" onClick={() => Theme(!dark)}>
            {dark ? <Sun /> : <Moon />}
          </button>
          <button onClick={() => go("Alerts")} aria-label="Alerts">
            <Bell />
          </button>
          <span className="avatar">{d.email.slice(0, 2).toUpperCase()}</span>
        </header>
        <section>
          <small>CAMPUSVISION / OPERATIONS</small>
          <h2>{page}</h2>
          {content()}
        </section>
      </main>
    </div>
  );
}
createRoot(document.querySelector("#root")).render(<App />);
