const puppeteer = require("puppeteer");
const { PuppeteerScreenRecorder } = require("puppeteer-screen-recorder");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const MEET_LINK = process.env.MEET_LINK;
const BOT_NAME = process.env.BOT_NAME || "Recorder Bot";
const RECORDINGS_DIR = process.env.RECORDINGS_DIR || "/recordings";

if (!MEET_LINK) {
  console.error("ERROR: MEET_LINK environment variable is required");
  process.exit(1);
}

async function recordMeeting() {
  console.log("Starting Google Meet Recorder Bot...");
  console.log(`Meeting Link: ${MEET_LINK}`);
  console.log(`Bot Name: ${BOT_NAME}`);

  const browser = await puppeteer.launch({
    headless: false,
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      "--autoplay-policy=no-user-gesture-required",
      "--disable-features=MediaRouter",
      "--window-size=1920,1080",
    ],
  });

  const page = await browser.newPage();

  await page.setViewport({ width: 1920, height: 1080 });

  // Grant permissions for microphone and camera
  const context = browser.defaultBrowserContext();
  await context.overridePermissions(MEET_LINK, ["microphone", "camera"]);

  console.log("Navigating to Google Meet...");
  await page.goto(MEET_LINK, { waitUntil: "networkidle2" });

  const inputs = await page.$$eval("input", (els) =>
    els.map((e) => ({
      outerHTML: e.outerHTML,
      ariaLabel: e.getAttribute("aria-label"),
      name: e.getAttribute("name"),
      type: e.getAttribute("type"),
    })),
  );
  console.log("Inputs on page:", inputs);

  const buttons = await page.$$eval("button", (els) =>
    els.map((e) => ({
      outerHTML: e.outerHTML,
      ariaLabel: e.getAttribute("aria-label"),
      text: e.textContent,
    })),
  );
  console.log("Buttons on page:", buttons);

  // Wait a bit for the page to load
  await page.waitForTimeout(3000);

  // Try to click "Continue without microphone and camera" if popup appears
  const continueButton = await page.$x(
    "//button[.//span[contains(text(), 'Continue without microphone and camera')]]",
  );
  if (continueButton.length > 0) {
    console.log('Clicking "Continue without microphone and camera"...');
    await continueButton[0].click();
    await page.waitForTimeout(1000);
  }

  try {
    // Turn off camera and microphone
    console.log("Disabling camera and microphone...");

    // Try to find and click camera button
    const cameraButton = await page.$(
      '[data-is-muted="false"][data-tooltip*="camera" i], [aria-label*="camera" i]',
    );
    if (cameraButton) {
      await cameraButton.click();
      await page.waitForTimeout(500);
    }

    // Try to find and click microphone button
    const micButton = await page.$(
      '[data-is-muted="false"][data-tooltip*="microphone" i], [aria-label*="microphone" i]',
    );
    if (micButton) {
      await micButton.click();
      await page.waitForTimeout(500);
    }

    // Fill in the "What's your name?" field if present
    const nameInputSelector =
      'input[aria-label="Your name"], input[aria-label="Name"], input[name="identifier"]';
    const nameInput = await page.$(nameInputSelector);
    if (nameInput) {
      console.log("Filling in guest name...");
      await nameInput.click({ clickCount: 3 });
      await nameInput.type(BOT_NAME, { delay: 50 });
      await page.waitForTimeout(500);
    } else {
      console.log("Guest name input not found.");
    }

    // Click "Join now" or "Ask to join" button
    console.log("Attempting to join meeting...");

    const joinSelectors = [
      'button[jsname="Qx7uuf"]', // Join now button
      'span:contains("Join now")',
      'span:contains("Ask to join")',
      '[aria-label*="Join" i]',
      'button:contains("Join")',
    ];

    let joined = false;
    for (const selector of joinSelectors) {
      try {
        await page.waitForSelector(selector, { timeout: 2000 });
        await page.click(selector);
        joined = true;
        console.log("Join button clicked!");
        break;
      } catch (e) {
        continue;
      }
    }

    if (!joined) {
      console.log(
        "Join button not found with selectors, trying generic approach...",
      );
      // Try a more generic approach
      const buttons = await page.$$("button");
      for (const button of buttons) {
        const text = await page.evaluate((el) => el.textContent, button);
        if (text && (text.includes("Join") || text.includes("Ask to join"))) {
          await button.click();
          console.log("Join button clicked (generic)!");
          joined = true;
          break;
        }
      }
    }

    if (!joined) {
      console.log("Join button not found at all.");
    }

    await page.waitForTimeout(5000);

    // Replace the waitForSelector for the class with this:
    const meetingCode = MEET_LINK.split("/").pop();
    try {
      await page.waitForFunction(
        (code) =>
          !!document.querySelector("div") &&
          Array.from(document.querySelectorAll("div")).some(
            (div) => div.textContent === code,
          ),
        { timeout: 15000 },
        meetingCode,
      );
      console.log("Successfully joined the meeting (meeting code detected)!");
    } catch (e) {
      console.error(
        "Failed to join the meeting (did not detect meeting code UI). Exiting...",
      );
      await browser.close();
      process.exit(1);
    }
  } catch (error) {
    console.error("Error during meeting join process:", error.message);
    await browser.close();
    process.exit(1);
  }

  // Start recording
  console.log("Starting recording...");
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = path.join(
    RECORDINGS_DIR,
    `meet-recording-${timestamp}.webm`,
  );

  const recorder = new PuppeteerScreenRecorder(page, {
    followNewTab: false,
    fps: 30,
    videoFrame: {
      width: 1920,
      height: 1080,
    },
    aspectRatio: "16:9",
    videoCrf: 18,
    videoCodec: "libvpx-vp9",
    videoPreset: "ultrafast",
    videoBitrate: 2000,
    autopad: {
      color: "#000000",
    },
  });

  await recorder.start(filename);
  console.log(`Recording started! Saving to: ${filename}`);

  // Monitor if the meeting is still active
  let checkInterval = setInterval(async () => {
    try {
      // Check if we're still in the meeting
      const url = page.url();
      if (!url.includes("meet.google.com")) {
        console.log("No longer in meeting, stopping recording...");
        clearInterval(checkInterval);
        await stopRecording();
      }

      // Check for "You left the meeting" message or similar
      const leftMeeting =
        (await page.$('text="You left the meeting"')) ||
        (await page.$('text="Meeting ended"'));

      if (leftMeeting) {
        console.log("Meeting ended, stopping recording...");
        clearInterval(checkInterval);
        await stopRecording();
      }
    } catch (error) {
      console.log("Error checking meeting status:", error.message);
    }
  }, 5000);

  async function stopRecording() {
    try {
      await recorder.stop();
      console.log("Recording stopped!");
      console.log(`Recording saved to: ${filename}`);

      // Check file size
      const stats = fs.statSync(filename);
      console.log(`File size: ${(stats.size / 1024 / 1024).toFixed(2)} MB`);

      await browser.close();
      console.log("Browser closed. Exiting...");
      process.exit(0);
    } catch (error) {
      console.error("Error stopping recording:", error);
      await browser.close();
      process.exit(1);
    }
  }

  // Handle graceful shutdown
  process.on("SIGINT", async () => {
    console.log("\nReceived SIGINT, stopping recording...");
    clearInterval(checkInterval);
    await stopRecording();
  });

  process.on("SIGTERM", async () => {
    console.log("\nReceived SIGTERM, stopping recording...");
    clearInterval(checkInterval);
    await stopRecording();
  });
}

recordMeeting().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
