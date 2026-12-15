import { chromium, devices } from "playwright";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const url =
  process.env.PAGES_URL ||
  "https://induchetkuri25.github.io/CAMPUSVISION-Student-Monitoring-Occupancy-Analytics/app/";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: [
    "--use-fake-device-for-media-stream",
    "--use-file-for-fake-video-capture=" + resolve(".test.y4m"),
  ],
});
try {
  for (const [name, options] of [
    ["Laptop", { viewport: { width: 1366, height: 768 } }],
    ["Pixel 7 emulation", devices["Pixel 7"]],
  ]) {
    const page = await browser.newPage({ ...options, permissions: [] });
    const errors = [];
    const report = (...args) =>
      console.log(
        "::notice::" +
          args
            .join(" ")
            .slice(0, 350)
            .replace(/[\r\n]/g, " "),
      );
    page.on("console", (m) => {
      if (m.type() === "error") report(m.text());
    });
    page.on("requestfailed", (r) =>
      report(r.url().slice(0, 120), r.failure()?.errorText),
    );
    page.setDefaultTimeout(15000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      if (!r.ok() && r.status() !== 304)
        report(r.status(), r.url().slice(0, 160));
    });
    try {
      const response = await page.goto(url, { waitUntil: "load" });
      assert.equal(response.status(), 200);
      assert.match(await page.title(), /CampusVision/);
      assert.equal(
        await page.locator("script[type=module]").getAttribute("src"),
        "./monitor.js?v=3",
      );
      assert(
        await page.evaluate(
          () =>
            window.isSecureContext &&
            document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.click("#camera");
      await page.waitForSelector("#help:visible");
      assert.match(await page.innerText("#status"), /blocked/);
      assert(await page.isEnabled("#camera"));
      await page.context().grantPermissions(["camera"]);
      await page.click("#camera");
      await page.waitForFunction(
        () =>
          document.querySelector("video").videoWidth > 0 &&
          document
            .querySelector("#status")
            .textContent.startsWith("Preview on"),
      );
      assert(await page.isDisabled("#start"));
      assert.equal(await page.innerText("#now"), "—");
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      report(
        name,
        "permission denied help, retry, preview and consent gate passed",
      );
      await page.check("#consent");
      await page.click("#start");
      await page.waitForFunction(
        () => document.querySelector("#now").textContent !== "—",
        null,
        { timeout: 25000 },
      );
      assert(
        await page.evaluate(
          () =>
            document.querySelector("video").srcObject.getVideoTracks()[0]
              .readyState === "live",
        ),
      );
      await page.waitForFunction(() =>
        document.querySelector("#status").textContent.includes("counts/s"),
      );
      await new Promise((resolve) => setTimeout(resolve, 9500));
      const sampleStatus = await page.innerText("#status");
      await page.click("#pause");
      await page.waitForFunction(() => document.querySelector("video").paused);
      await page.click("#pause");
      await page.waitForFunction(() => !document.querySelector("video").paused);
      await page.click("#stop");
      assert(
        await page.evaluate(() => !document.querySelector("video").srcObject),
      );
      const exportEvent = page.waitForEvent("download");
      await page.click("#csv");
      const content = await readFile(await (await exportEvent).path(), "utf8");
      const counts = content
        .trim()
        .split("\n")
        .slice(1)
        .map((row) => Number(row.split(",")[1]));
      const changes = counts.filter((n, i) => n !== counts[i - 1]);
      report(
        name,
        sampleStatus,
        "count changes",
        changes.join("→"),
        "pause, resume, stop",
      );
      assert.deepEqual([...new Set(changes)].sort(), [1, 2, 3, 4]);
      assert(changes.slice(1).every((x, i) => x === (changes[i] % 4) + 1));
      for (const ext of ["mp4", "webm"]) {
        await page.setInputFiles("#file", ".test." + ext);
        await page.click("#start");
        await page.waitForFunction(
          () => document.querySelector("#status").textContent === "Complete",
          null,
          { timeout: 25000 },
        );
        assert.equal(await page.innerText("#peak"), "1");
        const download = page.waitForEvent("download");
        await page.click("#csv");
        const csv = await readFile(await (await download).path(), "utf8");
        const rows = csv.trim().split("\n").slice(1);
        report(name, ext, "CSV", JSON.stringify(rows));
        if (!(rows.length >= 4 && rows.every((x) => x.endsWith(",1")))) {
          process.exitCode = 1;
          continue;
        }
        report(name, ext, rows.length, "samples, all 1, CSV passed");
      }
      assert.deepEqual(errors, []);
    } catch (e) {
      report(
        name,
        e.stack.slice(0, 220),
        await page.locator("#status").allTextContents(),
        errors,
      );
      throw e;
    } finally {
      console.log(
        name,
        await page.locator("#status").allTextContents(),
        errors,
      );
      await page.close();
    }
  }
} finally {
  await browser.close();
}
