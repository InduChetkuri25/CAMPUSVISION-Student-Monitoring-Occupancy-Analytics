import { chromium } from "playwright";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
page.on("pageerror", (e) => console.log(e.message.slice(0, 180)));
page.setDefaultTimeout(4000);
try {
  await page.route("http://localhost:3999/", (route) =>
    route.fulfill({ path: process.argv[2], contentType: "text/html" }),
  );
  await page.goto("http://localhost:3999/", { timeout: 45000 });
  await page.context().setOffline(true);
  await page.locator("#file").setInputFiles(".test.webm");
  await page.check("#consent");
  await page.click("#start", { timeout: 4000 });
  await page.waitForFunction(
    () => document.querySelector("#peak").textContent === "1",
    null,
    { timeout: 13000 },
  );
  await page.click("#stop");
  await page.click("#camera");
  await page.click("#start");
  await page.waitForFunction(
    () => document.querySelector("#peak").textContent !== "—",
    null,
    { timeout: 8000 },
  );
  console.log("passed");
} catch (e) {
  process.exitCode = 1;
  console.log(e.message.slice(0, 300));
} finally {
  console.log(
    (await page.innerText("#status")).slice(0, 180),
    await page.innerText("#peak"),
  );
  await browser.close();
}
