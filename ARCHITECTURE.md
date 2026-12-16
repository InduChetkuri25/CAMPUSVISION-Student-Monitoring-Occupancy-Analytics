# Architecture

Express serves a Vite React build and proxies same-origin API requests to a loopback FastAPI process. WebSocket ticks refresh authenticated state every ten seconds. Live metrics also update after each accepted sample. SQLAlchemy stores tenant-scoped records in SQLite or PostgreSQL. Samples contain sparse spatial cells, zone counts, line crossing totals and latency. These are stored together to keep the sample atomic. Separate statistics, credentials, model metrics and heatmap tables are reserved.

Browser video is sampled at a selected target interval. File playback pauses during inference. USB and RTSP use authenticated OpenCV JPEG requests, retry up to three times and close on stop or idle timeout. Browser model inference uses ONNX Runtime Web with YOLOX Tiny. Each panel runs independently. Processing rates vary with CPU and simultaneous streams.

Peak and mean describe sampled counts. Facility utilization averages completed session means relative to camera capacity. A violation counts an over-limit sample. Camera views can overlap. The app does not deduplicate people across cameras and never adds those counts into a campus headcount. Activity duration is sampled media time, not verified camera uptime. Interrupted sessions can remain inactive without a final report.

This version targets small pilots. Add pagination, incremental report aggregation, background retention, migrations, external health monitoring and performance testing before scaling. GPU acceleration and switching detector families are not implemented.
