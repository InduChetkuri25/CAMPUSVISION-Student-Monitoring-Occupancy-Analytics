import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
const page = await browser.newPage();
page.setDefaultTimeout(12000);
const click = (text) =>
  page.getByRole("button", { name: text, exact: true }).click();
const fill = (name, value) =>
  page.locator("input[name=" + name + "]").fill(value);
page.on("pageerror", console.error);
page.on("console", (x) => {
  if (x.type() === "error") console.log(x.text());
});
page.on("dialog", (d) => d.dismiss());
try {
  await page.goto("http://localhost:3000");
  await fill("institution", "Verification");
  await fill("email", randomUUID() + "@example.org");
  await fill("password", randomUUID());
  await click("Create workspace");
  await click("Register camera");
  await fill("name", "Authorized test");
  await page.getByRole("checkbox").check();
  await click("Add camera");
  await page.getByRole("cell", { name: "Authorized test" }).waitFor();
  await click("Video analysis");
  await page.locator("input[type=file]").setInputFiles(".test.webm");
  await page.getByRole("checkbox").last().check();
  await click("Start analysis");
  await page.getByText("Complete", { exact: true }).waitFor({ timeout: 45000 });
  assert.equal(await page.locator(".stats b").nth(1).textContent(), "1");
  await click("Session history");
  await click("View");
  const csv = page.waitForEvent("download");
  await click("Export CSV");
  assert.equal((await csv).suggestedFilename(), "occupancy.csv");
  await page.setViewportSize({ width: 390, height: 844 });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.locator("#menu").click();
  await click("Live monitoring");
  await page.getByRole("checkbox").last().check();
  await click("Start analysis");
  await page.getByText("Monitoring", { exact: true }).waitFor();
  await click("Stop");
  console.log(
    "Video, person detection, export, mobile layout and synthetic webcam passed",
  );
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(-650));
  throw e;
} finally {
  await browser.close();
}
