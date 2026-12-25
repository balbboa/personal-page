import { existsSync, readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { en } from "../../src/content/en";
import { pt } from "../../src/content/pt";

/** Names that must not be published are not listed in this public repo: one regex per line, git-ignored. */
const PRIVATE_TERMS = ".banned-terms";
const PHONE = /(?:\+?55\D{0,3})?\(?\b(?:55)?84\)?[\s.-]*9?\s?\d{4}[\s.-]?\d{4}\b/;
/** Claims and projects that must not appear. */
const UNWANTED = /\bverdict\b|\bs[eê]nior\b|certified|certificad[oa]|\b95\s?%|\b10\s?M\+|10 million|10 milhões|two[- ]factor|\b2FA\b|dois fatores|duas etapas|live updates|atualização ao vivo|Mercure/i;

const PAGES = [
  { path: "/", content: en, lang: "en", other: "/pt", start: "Start driving", resume: "Keep driving", reset: "Start over" },
  { path: "/pt", content: pt, lang: "pt-BR", other: "/", start: "Começar a dirigir", resume: "Continuar dirigindo", reset: "Recomeçar" },
];
const SECTIONS = ["drive", "experience", "projects", "method", "skills", "contact"];
/** The method is part of the projects, as far as the menu goes. */
const MENU = SECTIONS.filter((id) => id !== "method");
/** Whether a link shows from end to end, with nothing over it. */
const uncovered = (link: Element) => {
  const { left, right, top, height } = link.getBoundingClientRect();
  return left >= 0 && right <= window.innerWidth && [left + 1, right - 1].every((x) => link.contains(document.elementFromPoint(x, top + height / 2)));
};
/** The first link of the menu goes to the scene itself, so that its button is in view. */
const target = (id: string) => (id === "drive" ? "#buggy" : `#${id}`);

const stage = (page: Page) => page.locator("[data-drive]");
async function startDriving(page: Page, name: string) {
  await stage(page).evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.getByRole("button", { name }).click();
  await expect(stage(page)).toHaveAttribute("data-drive", "running", { timeout: 20_000 });
}

for (const p of PAGES) {
  test.describe(p.path, () => {
    test("shows the content without errors, sideways scroll or accessibility violations", async ({ page }) => {
      const errors: string[] = [];
      const foreign: string[] = [];
      // Vercel injects its feedback toolbar into previews only, and the site's policy blocks it.
      const toolbar = "https://vercel.live/";
      page.on("console", (m) => m.type() === "error" && !m.text().includes(toolbar) && errors.push(m.text()));
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("request", (r) => new URL(r.url()).origin !== new URL(page.url() === "about:blank" ? r.url() : page.url()).origin && foreign.push(r.url()));
      await page.goto(p.path);
      await expect(page.locator("html")).toHaveAttribute("lang", p.lang);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      for (const id of SECTIONS) await expect(page.locator(`section#${id}`)).toHaveCount(1);
      await page.locator("#contact").scrollIntoViewIfNeeded();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
      expect(errors).toEqual([]);
      expect(foreign.filter((u) => !u.startsWith(toolbar))).toEqual([]);
    });

    test("the buggy drives by keyboard, finds a project, stops and starts over", async ({ page }) => {
      test.slow();
      await page.goto(p.path);
      await startDriving(page, p.start);
      const project = p.content.projects.items.map(({ name, year }) => `${name}\\s*${year}`).join("|");
      const status = stage(page).getByRole("status");
      await expect(page.locator("canvas")).toBeFocused();
      await expect(status).toContainText(p.content.drive.hint.title);
      const axe = await new AxeBuilder({ page }).include("[data-drive]").withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(axe.violations.map((v) => v.id)).toEqual([]);
      await page.locator("canvas").focus();
      await page.keyboard.down("ArrowUp");
      await expect(status).toContainText(new RegExp(project), { timeout: 60_000 });
      await page.keyboard.press("Escape");
      await expect(stage(page)).toHaveAttribute("data-drive", "paused");
      await expect(page.getByRole("button", { name: p.resume })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(stage(page)).toHaveAttribute("data-drive", "running");
      // Starting over cannot be undone, so it is not beside Stop but one step away.
      await expect(page.getByRole("button", { name: p.reset })).toHaveCount(0);
      const look = page.getByRole("button", { name: p.content.drive.look });
      await look.press("Enter");
      await expect(look).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.press("Escape");
      await expect(stage(page)).toHaveAttribute("data-drive", "paused");
      await expect(stage(page).getByRole("link", { name: p.content.drive.instead })).toHaveAttribute("href", "#projects");
      for (const way of Object.values(p.content.drive.help.stop)) await expect(stage(page)).not.toContainText(way);
      await page.getByRole("button", { name: p.reset }).click();
      await expect(stage(page)).toHaveAttribute("data-drive", "running");
      await expect(page.locator("canvas")).toBeFocused();
      await expect(look).toHaveAttribute("aria-pressed", "false");
      await expect(status).toContainText(p.content.drive.hint.title);
    });

    test("the buggy drives by pressing on the scene", async ({ page, isMobile }) => {
      test.slow();
      await page.goto(p.path);
      await startDriving(page, p.start);
      const project = new RegExp(p.content.projects.items.map(({ name, year }) => `${name}\\s*${year}`).join("|"));
      const box = (await page.locator("canvas").boundingBox())!;
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      const scrolled = await page.evaluate(() => window.scrollY);
      if (isMobile) {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - 60 }] });
        await expect(stage(page).getByRole("status")).toContainText(project, { timeout: 60_000 });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      } else {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await expect(stage(page).getByRole("status")).toContainText(project, { timeout: 60_000 });
        await page.mouse.up();
      }
      // Steering must not scroll the page away.
      expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
    });

    test("the radio and the look around button switch on and off, and dragging then does not drive", async ({ page, isMobile }) => {
      test.slow();
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(p.path);
      await startDriving(page, p.start);
      await page.keyboard.press("ArrowUp", { delay: 300 });
      const radio = page.getByRole("button", { name: p.content.drive.radio });
      await expect(radio).toHaveAttribute("aria-pressed", "false");
      await radio.click();
      await expect(radio).toHaveAttribute("aria-pressed", "true");
      await radio.click();
      await expect(radio).toHaveAttribute("aria-pressed", "false");
      await expect(page.locator(".drive-card")).toHaveCSS("opacity", "1");
      const look = page.getByRole("button", { name: p.content.drive.look });
      await look.click();
      await expect(look).toHaveAttribute("aria-pressed", "true");
      await expect(stage(page).getByRole("status")).toContainText(isMobile ? p.content.drive.looking.touch : p.content.drive.looking.keys);
      // How to drive would contradict it.
      await expect(page.locator(".drive-card")).toHaveCount(0);
      const box = (await page.locator("canvas").boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 4, box.y + box.height / 2, { steps: 5 });
      await page.mouse.up();
      // Looking is not driving, so the scene still comes to rest and the texts make way for the sunset.
      await expect(stage(page)).toHaveAttribute("data-resting", "true", { timeout: 60_000 });
      // The texts may have been woken for 4 s, and take 1 s to fade.
      await expect(stage(page).getByRole("status")).toHaveCSS("opacity", "0", { timeout: 15_000 });
      // The way back to driving stays, while the radio fades. A finger where that was must not switch it on.
      // A mouse brings the button back by moving there, before it can press.
      await expect(look).toHaveCSS("opacity", "1");
      expect(await look.evaluate((el) => { const box = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)); })).toBe(true);
      const { x, y, width, height } = (await radio.boundingBox())!;
      if (isMobile) await page.touchscreen.tap(x + width / 2, y + height / 2);
      else await page.mouse.move(x + width / 2, y + height / 2);
      await expect(stage(page).getByRole("status")).toHaveCSS("opacity", "1");
      await expect(radio).toHaveAttribute("aria-pressed", "false");
      // Switched on, it does not look like Stop.
      const ground = (name: string) => page.getByRole("button", { name }).evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(await ground(p.content.drive.look)).not.toBe(await ground(p.content.drive.stop));
      await look.click();
      await expect(look).toHaveAttribute("aria-pressed", "false");
      await expect(stage(page).getByRole("status")).not.toContainText(p.content.drive.hint.title);
      expect(errors).toEqual([]);
    });

    test("the radio is silent until asked, and stops with the scene", async ({ page }) => {
      test.slow();
      await page.addInitScript(() => {
        const Original = window.AudioContext;
        const contexts: AudioContext[] = [];
        window.AudioContext = class extends Original {
          constructor() {
            super();
            contexts.push(this);
          }
        };
        Object.assign(window, { sound: () => contexts.map(({ state }) => state).join() });
      });
      const sound = () => page.evaluate(() => (window as unknown as { sound: () => string }).sound());
      await page.goto(p.path);
      await startDriving(page, p.start);
      expect(await sound()).toBe("");
      await page.getByRole("button", { name: p.content.drive.radio }).click();
      await expect.poll(sound).toBe("running");
      await page.keyboard.press("Escape");
      await expect.poll(sound).toBe("suspended");
      await page.getByRole("button", { name: p.resume }).click();
      await expect.poll(sound).toBe("running");
      await page.locator("#contact").evaluate((el) => el.scrollIntoView());
      await expect.poll(sound).toBe("suspended");
    });

    test("the 3D code waits until the visitor is near it, and uses the page", async ({ page }) => {
      const scripts: string[] = [];
      page.on("request", (request) => request.resourceType() === "script" && scripts.push(request.url()));
      await page.goto(p.path, { waitUntil: "networkidle" });
      const before = scripts.length;
      await page.waitForTimeout(1500);
      expect(scripts.length).toBe(before);
      await stage(page).evaluate((el) => el.scrollIntoView());
      await expect.poll(() => scripts.length).toBeGreaterThan(before);
      await expect(page.locator("canvas")).toHaveAttribute("aria-hidden", "true");
    });

    test("says so when the browser cannot run 3D", async ({ page }) => {
      await page.addInitScript(() => {
        HTMLCanvasElement.prototype.getContext = () => null;
      });
      await page.goto(p.path);
      await stage(page).evaluate((el) => el.scrollIntoView({ block: "center" }));
      await page.getByRole("button", { name: p.start }).click();
      await expect(stage(page).getByRole("alert")).toBeVisible();
      await expect(stage(page).locator("img")).toBeVisible();
      // Trying again seldom helps here, so the way on comes first.
      const instead = stage(page).getByRole("link", { name: p.content.drive.instead });
      await expect(instead).toBeFocused();
      await expect(instead).toHaveAttribute("href", "#projects");
      await expect(stage(page).getByRole("button", { name: p.content.drive.retry })).toBeVisible();
      await page.setViewportSize({ width: 568, height: 320 });
      const scene = (await stage(page).boundingBox())!;
      expect((await stage(page).getByRole("alert").boundingBox())!.y).toBeGreaterThanOrEqual(scene.y);
    });

    test("pressing start twice runs one scene, and stopping it stops everything", async ({ page }) => {
      await page.addInitScript(() => {
        const original = window.requestAnimationFrame;
        window.requestAnimationFrame = (callback) => {
          document.documentElement.dataset.frames = String(Number(document.documentElement.dataset.frames ?? 0) + 1);
          return original.call(window, callback);
        };
      });
      await page.goto(p.path);
      await stage(page).evaluate((el) => el.scrollIntoView({ block: "center" }));
      await page.locator("[data-demo] button").evaluate((el: HTMLButtonElement) => {
        el.click();
        el.click();
        setTimeout(() => el.click());
      });
      await expect(stage(page)).toHaveAttribute("data-drive", "running", { timeout: 20_000 });
      await page.keyboard.press("Escape");
      await expect(stage(page)).toHaveAttribute("data-drive", "paused");
      const frames = () => page.evaluate(() => document.documentElement.dataset.frames);
      await page.waitForTimeout(300);
      const before = await frames();
      await page.waitForTimeout(700);
      expect(await frames()).toBe(before);
    });

    test("a lost download or lost graphics can be tried again", async ({ page }) => {
      test.slow();
      await page.goto(p.path, { waitUntil: "networkidle" });
      await page.route("**/_next/static/**/*.js", (route) => route.abort());
      await stage(page).evaluate((el) => el.scrollIntoView({ block: "center" }));
      const button = page.locator("[data-demo] button");
      await button.click();
      await expect(stage(page).getByRole("alert")).toHaveText(p.content.drive.offline);
      await expect(stage(page).getByRole("link")).toHaveCount(0);
      await expect(button).toBeFocused();
      await page.unroute("**/_next/static/**/*.js");
      await button.click();
      await expect(stage(page)).toHaveAttribute("data-drive", "running", { timeout: 20_000 });
      await page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => canvas.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
      await expect(stage(page).getByRole("alert")).toHaveText(p.content.drive.failed);
      await expect(stage(page).getByRole("link", { name: p.content.drive.instead })).toBeFocused();
      await button.click();
      await expect(stage(page)).toHaveAttribute("data-drive", "running", { timeout: 20_000 });
      // Losing the graphics later must not pull the visitor back from another part of the page.
      await page.keyboard.press("Escape");
      const email = page.locator('#contact a[href^="mailto:"]');
      await email.focus();
      await page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => canvas.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
      await expect(stage(page)).toHaveAttribute("data-drive", "failed");
      await expect(email).toBeFocused();
    });

    test("a slow download does not pull back a visitor who has moved on", async ({ page }) => {
      let arrive = () => {};
      const arrived = new Promise<void>((resolve) => (arrive = resolve));
      await page.route("**/_next/static/**/*.js", async (route) => {
        const response = await route.fetch();
        if ((await response.text()).includes("WebGLRenderer")) await arrived;
        await route.fulfill({ response });
      });
      await page.goto(p.path, { waitUntil: "domcontentloaded" });
      await stage(page).evaluate((el) => el.scrollIntoView({ block: "center" }));
      await page.getByRole("button", { name: p.start }).click();
      await expect(stage(page)).toHaveAttribute("data-drive", "loading");
      const email = page.locator('#contact a[href^="mailto:"]');
      await email.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await email.focus();
      const scrolled = await page.evaluate(() => window.scrollY);
      arrive();
      await expect(stage(page)).toHaveAttribute("data-drive", "paused", { timeout: 20_000 });
      await expect(email).toBeFocused();
      // The browser may round the position by a pixel; being pulled back would be thousands.
      expect(Math.abs((await page.evaluate(() => window.scrollY)) - scrolled)).toBeLessThanOrEqual(2);
      await page.getByRole("button", { name: p.resume }).click();
      await expect(stage(page)).toHaveAttribute("data-drive", "running");
    });

    test("a click without a press, as a screen reader may send, still works a button after the scene was pressed", async ({ page }) => {
      await page.goto(p.path);
      await startDriving(page, p.start);
      await page.locator("canvas").click({ position: { x: 150, y: 250 } });
      await page.waitForTimeout(700);
      await page.getByRole("button", { name: p.content.drive.stop }).evaluate((button) => button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })));
      await expect(stage(page)).toHaveAttribute("data-drive", "paused");
    });

    test("a card in the scene leads to its project on the page, opening it if it is one of the older ones, and back", async ({ page }) => {
      test.setTimeout(120_000);
      await page.goto(p.path);
      await startDriving(page, p.start);
      await page.locator("canvas").focus();
      await page.keyboard.down("ArrowUp");
      // The oldest project stands closest to the start.
      const { name, body, what } = p.content.projects.items.at(-1)!;
      await expect(page.locator(".drive-card")).toContainText(name, { timeout: 60_000 });
      // On a phone the card would hide the project it is about, so it says less.
      await expect(page.locator(".drive-card").getByText(what)).toBeVisible({ visible: page.viewportSize()!.width >= 640 });
      await page.keyboard.up("ArrowUp");
      const entry = page.locator("#project-myo");
      await expect(entry.getByText(body)).toBeHidden();
      await page.locator(".drive-card").getByRole("link", { name: p.content.drive.read }).click();
      await expect(entry.getByText(body)).toBeVisible();
      await expect(entry.locator("summary")).toBeFocused();
      await expect(stage(page)).toHaveAttribute("data-drive", "paused");
      const gap = await entry.evaluate((el) => el.getBoundingClientRect().top - document.querySelector("header")!.getBoundingClientRect().bottom);
      expect(gap).toBeGreaterThanOrEqual(-1);
      expect(gap).toBeLessThan(200);
      const back = page.getByRole("link", { name: p.content.drive.back });
      await expect(entry.getByRole("link", { name: p.content.drive.back })).toBeVisible();
      await back.click();
      await expect(stage(page)).toHaveAttribute("data-drive", "running");
      await expect(page.locator("canvas")).toBeFocused();
      await expect(stage(page)).toBeInViewport({ ratio: 0.8 });
      await expect(back).toHaveCount(0);
      await expect(page.locator(".drive-card"), "where it was").toContainText(name);
      await page.keyboard.press("Escape");
      // The other kinds of entry are too far to drive to, so the same card is pointed at them.
      for (const target of ["#project-gridelo", "#experience"]) {
        await page.getByRole("button", { name: p.resume }).click();
        await expect(stage(page)).toHaveAttribute("data-drive", "running");
        const read = page.locator(".drive-card").getByRole("link", { name: p.content.drive.read });
        await read.evaluate((link, href) => link.setAttribute("href", href), target);
        await read.click();
        await expect(page.locator(target)).toBeFocused();
        await expect(page.locator(target)).toBeInViewport();
        await expect(page.locator(target).getByRole("link", { name: p.content.drive.back })).toBeVisible();
        await expect(back).toHaveCount(1);
        await expect(stage(page)).toHaveAttribute("data-drive", "paused");
        // And it stays there, with the results that wait for a tap still closed.
        await page.waitForTimeout(300);
        await expect(page.locator(target)).toBeFocused();
        await expect(page.locator(".more-results")).not.toHaveAttribute("open");
      }
      // The longest card of all, put in the same place, leaves the buttons free on a small phone.
      await page.setViewportSize({ width: 320, height: 568 });
      await page.getByRole("button", { name: p.resume }).click();
      const card = page.locator(".drive-card");
      await expect(card).toHaveCSS("opacity", "1");
      const { title, body: text } = p.content.drive.sights.ship;
      await card.locator("p").nth(0).evaluate((el, value) => (el.textContent = value), title);
      await card.locator("p").nth(1).evaluate((el, value) => (el.textContent = value), text);
      // And its link stays out of the bottom 14% of the scene, where a press reverses.
      for (const size of [{ width: 320, height: 482 }, { width: 320, height: 520 }, { width: 320, height: 568 }, { width: 360, height: 640 }, { width: 640, height: 481 }, { width: 1024, height: 560 }, { width: 568, height: 320 }, { width: 844, height: 390 }, { width: 1440, height: 900 }]) {
        await page.setViewportSize(size);
        const lowest = Math.max(...(await stage(page).getByRole("button").evaluateAll((all) => all.map((b) => b.getBoundingClientRect().bottom))));
        expect(await card.evaluate((el) => el.getBoundingClientRect().top), `card at ${size.width}`).toBeGreaterThanOrEqual(lowest);
        const scene = (await page.locator("canvas").boundingBox())!;
        const link = (await card.getByRole("link").first().boundingBox())!;
        expect(link.y + link.height, `link at ${size.width}`).toBeLessThanOrEqual(scene.y + scene.height * 0.86 + 0.5);
      }
      // Looking around stacks its own message, and still leaves the buttons free on low, wide windows.
      await page.setViewportSize({ width: 768, height: 500 });
      // By keyboard: at rest, a press would only wake the buttons.
      await page.getByRole("button", { name: p.content.drive.look }).press("Enter");
      const under = Math.max(...(await stage(page).getByRole("button").evaluateAll((all) => all.map((b) => b.getBoundingClientRect().bottom))));
      expect((await stage(page).getByRole("status").boundingBox())!.y).toBeGreaterThanOrEqual(under);
    });

    test("every project card and the international one know their entry on the page", async ({ page }) => {
      const html = await (await page.request.get(p.path)).text();
      await page.goto(p.path);
      const entry = (hash: string) => `\\"entry\\":\\"${hash}\\"`;
      for (const hash of ["#experience", ...p.content.projects.items.map(({ id }) => `#project-${id}`)]) {
        expect(html).toContain(entry(hash));
        await expect(page.locator(hash)).toHaveCount(1);
      }
      // And nobody else, so the hidden places stay hidden.
      expect(html.match(/\\"entry\\":/g)).toHaveLength(p.content.projects.items.length + 1);
    });

    test("minor and older projects take one line, and open by keyboard, press or address", async ({ page }) => {
      await page.goto(`${p.path}#project-wii`);
      const row = (id: string) => page.locator(`#project-${id}`);
      await expect(row("wii").locator("details")).toHaveAttribute("open");
      await expect(row("wii")).toBeInViewport();
      // Those that lead are rows on phones only.
      await expect(page.locator("#projects details:visible")).toHaveCount(page.viewportSize()!.width < 640 ? 9 : 7);
      await expect(page.locator("#projects details[open]")).toHaveCount(1);
      // The one that is live can be visited without opening it.
      await expect(row("pje").getByRole("link")).toBeVisible();
      await row("rota").locator("summary").click();
      await expect(row("rota").locator("details")).toHaveAttribute("open");
      await row("sculptor").locator("summary").focus();
      await page.keyboard.press("Enter");
      await expect(row("sculptor").locator("details")).toHaveAttribute("open");
      await page.keyboard.press("Enter");
      await expect(row("sculptor").locator("details")).not.toHaveAttribute("open");
      await page.setViewportSize({ width: 320, height: 640 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      const pictures = page.locator('#projects img[src*="objects"]:visible');
      await expect(pictures).toHaveCount(p.content.projects.items.length);
      for (const picture of await pictures.all()) {
        await picture.scrollIntoViewIfNeeded();
        await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
      }
    });

    test("nothing gives away who is at the camp", async ({ page }) => {
      await page.goto(p.path);
      const markup = await page.evaluate(() => {
        const body = document.body.cloneNode(true) as HTMLElement;
        body.querySelectorAll("script").forEach((script) => script.remove());
        return body.innerHTML;
      });
      expect(markup).toContain(p.content.drive.title);
      expect(markup).not.toMatch(/Angélica|Céu/);
    });

    test("the opening words leave the buttons free on small phones", async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await page.goto(p.path);
      await startDriving(page, p.start);
      const free = async (when: string) => {
        for (const size of [{ width: 320, height: 568 }, { width: 360, height: 553 }, { width: 375, height: 553 }]) {
          await page.setViewportSize(size);
          const card = (await stage(page).getByRole("status").boundingBox())!;
          const tops = await page.locator("[data-drive] button").evaluateAll((all) => all.map((button) => Math.round(button.getBoundingClientRect().top)));
          expect(new Set(tops).size, `rows of buttons at ${size.width}`).toBe(1);
          for (const button of await page.locator("[data-drive] button").all()) {
            const box = (await button.boundingBox())!;
            expect(box.x + box.width, `${when} at ${size.width}`).toBeLessThanOrEqual(size.width);
            expect(box.y + box.height, `${when} at ${size.width}`).toBeLessThanOrEqual(card.y);
          }
        }
      };
      await free("opening card");
      await page.getByRole("button", { name: p.content.drive.look }).click();
      await free("looking around");
      // The keys still drive while looking, and a place's card is longer.
      await page.locator("canvas").focus();
      await page.keyboard.down("ArrowUp");
      await expect(page.locator(".drive-card")).toHaveCount(1, { timeout: 60_000 });
      await page.keyboard.up("ArrowUp");
      await expect(page.locator(".drive-card")).toBeHidden();
      await free("looking around at a place");
    });

    test("how to drive and how to stop stay in view until the visitor drives, and hidden buttons take no presses", async ({ page, isMobile }) => {
      test.slow();
      const help = isMobile ? p.content.drive.help.touch : p.content.drive.help.keys;
      const { radio, look } = p.content.drive;
      await page.goto(p.path);
      await startDriving(page, p.start);
      const status = stage(page).getByRole("status");
      await expect(status.getByText(help)).toBeVisible();
      await page.getByRole("button", { name: look }).click();
      // Buttons stay up under a mouse, so it goes back to the scene.
      const scene = (await page.locator("canvas").boundingBox())!;
      if (!isMobile) await page.mouse.move(scene.x + scene.width / 2, scene.y + scene.height / 2);
      const spot = (await page.getByRole("button", { name: radio }).boundingBox())!;
      const [x, y] = [spot.x + spot.width / 2, spot.y + spot.height / 2];
      const target = () => page.evaluate(([left, top]) => document.elementFromPoint(left, top)!.tagName, [x, y]);
      await expect(stage(page)).toHaveAttribute("data-resting", "true", { timeout: 60_000 });
      await expect.poll(target).toBe("CANVAS");
      await expect(status).toHaveCSS("opacity", "1");
      await expect(page.getByRole("button", { name: p.content.drive.stop })).toBeInViewport();
      expect(await page.getByRole("button", { name: p.content.drive.stop }).evaluate((el) => { for (let at: Element | null = el; at; at = at.parentElement) if (getComputedStyle(at).opacity !== "1") return false; return true; })).toBe(true);
      // A finger there only wakes the buttons, even while pressing looks around instead of driving; a mouse wakes them by moving.
      if (isMobile) await page.touchscreen.tap(x, y);
      else await page.mouse.move(x, y);
      await expect(stage(page)).toHaveAttribute("data-drive", "running");
      await expect.poll(target).toBe("BUTTON");
      await page.getByRole("button", { name: look }).click();
      await expect(page.getByRole("button", { name: look })).toHaveAttribute("aria-pressed", "false");
      await page.keyboard.press("Escape");
      await expect(stage(page).getByText(help)).toBeVisible();
    });

    test("the hero leads to the live products and to contact", async ({ page }) => {
      for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(size);
        await page.goto(p.path);
        for (const [name, id] of [[p.content.hero.live, "projects"], [p.content.hero.write, "contact"], [p.content.hero.drive, "buggy"]]) {
          const link = page.getByRole("link", { name });
          await expect(link).toBeInViewport({ ratio: 1 });
          await expect(link).toHaveAttribute("href", `#${id}`);
        }
      }
    });

    test("the header holds at every width, and marking a link moves no other", async ({ page }) => {
      for (const width of [320, 390, 768, 1024]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(p.path);
        const name = page.locator('header a[href="#top"]');
        expect((await name.boundingBox())!.height, `name at ${width}`).toBeLessThan(50);
        const across = () => page.evaluate(() => {
          const row = document.querySelector("header ul")!;
          return [...row.querySelectorAll("a")].map((a) => Math.round(a.getBoundingClientRect().left + row.scrollLeft));
        });
        const before = await across();
        await page.locator("#skills").evaluate((el) => el.scrollIntoView());
        await expect(page.locator("header [aria-current=true][href]")).toHaveAttribute("href", "#skills");
        await expect.poll(() => page.locator('header a[href="#skills"]').evaluate(uncovered)).toBe(true);
        expect(await across()).toEqual(before);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `page at ${width}`).toBeLessThanOrEqual(0);
      }
    });

    test("the address can be copied, and says so only when it was", async ({ page, context }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await page.goto(p.path);
      const { copy, copied, copyFailed } = p.content.contact;
      await page.getByRole("button", { name: copy }).click();
      const status = page.locator("#contact").getByRole("status");
      await expect(status).toHaveText(copied);
      expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("@");
      // A second press says it again, for as long, and then the words leave.
      await status.evaluate((el) => {
        const seen: string[] = [];
        new MutationObserver(() => seen.push(el.textContent!)).observe(el, { childList: true, characterData: true, subtree: true });
        Object.assign(window, { seen });
      });
      await page.waitForTimeout(2500);
      await page.getByRole("button", { name: copy }).click();
      await expect.poll(() => page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(["", copied]);
      await page.waitForTimeout(2500);
      await expect(status).toHaveText(copied);
      await expect(status).toBeEmpty({ timeout: 3000 });
      await page.getByRole("button", { name: copy }).click();
      await expect(status).toHaveText(copied);
      await page.evaluate(() => (navigator.clipboard.writeText = () => Promise.reject(new Error("refused"))));
      await page.getByRole("button", { name: copy }).click();
      await expect(status).toHaveText(copyFailed);
      await page.waitForTimeout(4500);
      await expect(status).toHaveText(copyFailed);
    });

    test("drawings, links and words keep together", async ({ page }) => {
      await page.goto(p.path);
      for (const width of [320, 360, 390, 430, 768, 1440]) {
        await page.setViewportSize({ width, height: 800 });
        await page.evaluate(() => document.querySelectorAll("details").forEach((row) => (row.open = true)));
        const found = await page.evaluate(() => {
          const drawings = [...document.querySelectorAll("#method li")].map((step) => {
            const left = Math.min(...[...step.querySelectorAll<SVGGraphicsElement>("svg :is(polygon, path, circle)")].map((shape) => {
              const line = getComputedStyle(shape).stroke === "none" ? 0 : parseFloat(getComputedStyle(shape).strokeWidth) / 2;
              return shape.getBoundingClientRect().left - line;
            }));
            return Math.abs(left - step.getBoundingClientRect().left);
          });
          const [see, visit] = [...document.querySelectorAll("#project-pje a")].map((link) => link.getBoundingClientRect());
          const split: string[] = [];
          const texts = document.createTreeWalker(document.querySelector("main")!, NodeFilter.SHOW_TEXT);
          while (texts.nextNode()) {
            const text = texts.currentNode as Text;
            for (const word of text.data.matchAll(/(?<!\p{L})(e|3D)-\u2060?\p{L}+/giu)) {
              const range = document.createRange();
              range.setStart(text, word.index);
              range.setEnd(text, word.index + word[0].length);
              if (range.getClientRects().length > 1) split.push(word[0]);
            }
          }
          const gaps = [...document.querySelectorAll("main a > span > span")].map((note) => {
            const label = document.createRange();
            label.selectNodeContents(note.previousSibling!);
            const [a, b] = [[...label.getClientRects()].at(-1)!, note.getClientRects()[0]];
            return a.top === b.top ? b.left - a.right : 0;
          });
          return { drawings: Math.max(...drawings), links: visit.top - see.bottom, high: Math.min(see.height, visit.height), split, notes: gaps.length, gap: Math.max(...gaps.map(Math.abs)) };
        });
        expect(found.drawings, `drawings at ${width}`).toBeLessThanOrEqual(2);
        expect(Math.abs(found.links), `PJe Mobile 2 at ${width}`).toBeLessThanOrEqual(8);
        expect(found.high).toBeGreaterThanOrEqual(44);
        expect(found.split, `words at ${width}`).toEqual([]);
        expect(found.notes).toBeGreaterThan(0);
        expect(found.gap, `underlines at ${width}`).toBeLessThan(1);
      }
    });

    test("buttons and the current choice show in high contrast", async ({ page }) => {
      await page.emulateMedia({ forcedColors: "active" });
      await page.goto(p.path);
      const look = (el: Element) => {
        const { outlineStyle, outlineWidth, backgroundColor } = getComputedStyle(el);
        return { line: outlineStyle === "solid" && parseFloat(outlineWidth) >= 1, backgroundColor };
      };
      const ground = await page.locator("body").evaluate((el) => getComputedStyle(el).backgroundColor);
      expect((await page.locator("header .raised").evaluate(look)).backgroundColor).not.toBe(ground);
      for (const button of await page.locator("main :is(.dark-pill, button)").all()) expect((await button.evaluate(look)).line).toBe(true);
      await startDriving(page, p.start);
      await page.getByRole("button", { name: p.content.drive.look }).click();
      for (const button of await page.locator("[data-drive] button").all()) expect((await button.evaluate(look)).line).toBe(true);
      const [on, off] = [p.content.drive.look, p.content.drive.radio].map((name) => page.getByRole("button", { name }));
      expect((await on.evaluate(look)).backgroundColor).not.toBe((await off.evaluate(look)).backgroundColor);
    });

    test("selected text uses the site's colours on every ground", async ({ page }) => {
      await page.goto(p.path);
      for (const [text, light] of [["h1", false], ["#drive h2", true], ["#experience h2", false], ["#projects h2", false], ["#method p", true], ["#contact h2", false]] as const) {
        const selection = await page.locator(text).first().evaluate((el) => {
          const { backgroundColor, color } = getComputedStyle(el, "::selection");
          return [backgroundColor, color];
        });
        const [petrol, foam] = ["rgb(8, 48, 58)", "rgb(243, 250, 249)"];
        expect(selection, text).toEqual(light ? [foam, petrol] : [petrol, foam]);
      }
    });

    test("the controls stay reachable on a phone held sideways", async ({ page }) => {
      await page.setViewportSize({ width: 740, height: 360 });
      await page.goto(p.path);
      await startDriving(page, p.start);
      await page.getByRole("button", { name: p.content.drive.look }).click();
      for (const size of [{ width: 844, height: 390 }, { width: 740, height: 360 }]) {
        await page.setViewportSize(size);
        const card = (await stage(page).getByRole("status").boundingBox())!;
        for (const button of await page.locator("[data-drive] button").all()) {
          const box = (await button.boundingBox())!;
          expect(box.y + box.height, `buttons above the card at ${size.width}`).toBeLessThanOrEqual(card.y);
        }
      }
      const reachable = await page.locator("[data-drive] button").evaluateAll((buttons) =>
        buttons.every((el) => {
          const box = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
        }),
      );
      expect(reachable).toBe(true);
      await page.locator("canvas").press("Space");
      await expect(page.locator("[data-drive] button").first()).toBeInViewport({ ratio: 1 });
    });

    test("the section links work at this size and mark the section being read", async ({ page }) => {
      await page.goto(p.path);
      const nav = page.getByRole("navigation");
      for (const id of [...MENU, "drive"]) {
        await nav.locator(`a[href="${target(id)}"]`).click();
        await expect(id === "drive" ? page.getByRole("button", { name: p.start }) : page.locator(`#${id} h2`).first()).toBeInViewport({ ratio: 1 });
        await expect(nav.locator("[aria-current]")).toHaveAttribute("href", target(id));
        await expect.poll(() => nav.locator("[aria-current]").evaluate(uncovered)).toBe(true);
        const covered = await page.evaluate((target) => document.querySelector("header")!.getBoundingClientRect().bottom - document.querySelector(target)!.getBoundingClientRect().top, target(id));
        expect(covered).toBeLessThanOrEqual(1);
      }
      await page.locator("#method").evaluate((el) => el.scrollIntoView());
      await expect(nav.locator("[aria-current]")).toHaveAttribute("href", "#projects");
      // Back at the top nothing is marked, and the row starts from its first link again.
      await nav.locator('a[href="#contact"]').click();
      await expect(nav.locator("[aria-current]")).toHaveAttribute("href", "#contact");
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect(nav.locator("[aria-current]")).toHaveCount(0);
      await expect(nav.locator('a[href="#buggy"]')).toBeInViewport({ ratio: 1 });
    });

    test("the menu lands on the scene with its button in view, and always shows contact", async ({ page }) => {
      for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }, { width: 768, height: 1024 }, { width: 390, height: 844 }, { width: 360, height: 640 }, { width: 320, height: 568 }, { width: 640, height: 481 }, { width: 640, height: 480 }, { width: 320, height: 480 }, { width: 844, height: 390 }]) {
        await page.setViewportSize(size);
        await page.goto(p.path);
        const onTop = await page.locator('header a[href="#contact"]').evaluate((link) => {
          const { x, y, width, height } = link.getBoundingClientRect();
          return [x + 2, x + width - 2].every((at) => link.contains(document.elementFromPoint(at, y + height / 2)));
        });
        expect(onTop, `contact at ${size.width}`).toBe(true);
        await page.locator('header a[href="#buggy"]').click();
        await expect(page.getByRole("button", { name: p.start }), `button at ${size.width}`).toBeInViewport({ ratio: 1 });
      }
    });

    test("the menu shows the whole link the keyboard is on", async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto(p.path);
      await page.locator('header a[href="#top"]').focus();
      for (const key of ["Tab", "Tab", "Tab", "Tab", "Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab"]) {
        await page.keyboard.press(key);
        await expect.poll(() => page.locator("header a:focus").evaluate(uncovered)).toBe(true);
      }
      // Before any of that, a common phone shows every link whole, and the smallest one the projects.
      for (const [width, last] of [[390, 5], [320, 3]]) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(p.path);
        const links = page.locator("nav a");
        for (let i = 0; i < last; i++) {
          expect(await links.nth(i).evaluate(uncovered), `link ${i + 1} at ${width}`).toBe(true);
          expect((await links.nth(i).boundingBox())!.width).toBeGreaterThanOrEqual(44);
        }
      }
    });

    test("skipping to the content shows the title below the header", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(p.path);
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/#main$/);
      expect(await page.evaluate(() => document.querySelector("h1")!.getBoundingClientRect().top - document.querySelector("header")!.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(0);
    });

    test("the keyboard moves through the header without moving the page, and is never under it", async ({ page }) => {
      test.slow();
      await page.goto(p.path);
      await page.locator("#experience").evaluate((el) => el.scrollIntoView());
      const at = await page.evaluate(() => window.scrollY);
      for (const link of await page.locator("header a").all()) {
        await link.focus();
        expect(await page.evaluate(() => window.scrollY)).toBe(at);
      }
      await page.locator("header a[hreflang]").focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`${p.other}#experience$`));
      await page.goto(p.path);
      await page.locator("#contact a").last().focus();
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press("Shift+Tab");
        const covered = await page.evaluate(() => {
          const el = document.activeElement!;
          return el.closest("main") ? document.querySelector("header")!.getBoundingClientRect().bottom - el.getBoundingClientRect().top : 0;
        });
        expect(covered, `stop ${i + 1} back`).toBeLessThanOrEqual(1);
      }
    });

    test("the current job shows three results on small screens and six on large ones", async ({ page }) => {
      const { points } = p.content.experience.roles[0];
      const shown = () => page.locator("#experience li").first().locator("h4").evaluateAll((all) => all.filter((el) => el.checkVisibility({ contentVisibilityAuto: true }) && el.getBoundingClientRect().height > 0).length);
      const more = page.locator("#experience summary");
      await page.setViewportSize({ width: 1024, height: 800 });
      await page.goto(p.path);
      expect(await shown()).toBe(points.length);
      await expect(more).toBeHidden();
      // Two columns with the same space between their rows.
      const boxes = await page.locator("#experience li").first().locator(".results > div").evaluateAll((all) => all.map((el) => el.getBoundingClientRect()).map(({ top, bottom }) => ({ top, bottom })));
      // The first result has a row to itself.
      const space = (row: number) => Math.round(boxes[row * 2 - 1].top - Math.max(boxes[row * 2 - 2].bottom, row > 1 ? boxes[row * 2 - 3].bottom : 0));
      expect(space(1)).toBe(space(2));
      expect(space(2)).toBe(space(3));
      for (const { value, label } of points[0].figures!) await expect(page.locator("#experience dl > div", { hasText: label })).toContainText(value);
      // Browsers that cannot show a closed row in full keep the row, with room between its results.
      await page.evaluate(() => {
        const drop = (rules: CSSRuleList, parent: { deleteRule: (at: number) => void }) => [...rules].map((rule, at) => ({ rule, at })).reverse().forEach(({ rule, at }) => {
          if (rule instanceof CSSSupportsRule && rule.conditionText.includes("details-content")) parent.deleteRule(at);
          else if (rule instanceof CSSGroupingRule) drop(rule.cssRules, rule);
        });
        for (const sheet of document.styleSheets) drop(sheet.cssRules, sheet);
      });
      await expect(more).toBeVisible();
      expect(await shown()).toBe(3);
      await more.click();
      const opened = await page.locator(".more-results .results > div").evaluateAll((all) => all.map((el) => el.getBoundingClientRect()).map(({ top, bottom }) => ({ top, bottom })));
      expect(opened[1].top - opened[0].bottom).toBeGreaterThan(20);
      await page.reload();
      await page.setViewportSize({ width: 390, height: 844 });
      expect(await shown()).toBe(3);
      await more.click();
      expect(await shown()).toBe(points.length);
      await more.press("Enter");
      expect(await shown()).toBe(3);
    });

    test("names are read apart from years, and a featured project is met once", async ({ page }) => {
      await page.goto(p.path);
      for (const { name, year, link, image } of p.content.projects.items) {
        if (link && image) await expect(page.locator("#projects").getByRole("link", { name: link.label })).toHaveCount(1);
        else await expect(page.locator("#projects").getByRole("heading", { name: `${name} ${year}`, exact: true })).toHaveCount(1);
      }
    });

    test("links say when a site is in the other language, and that they open a new tab", async ({ page }) => {
      await page.goto(p.path);
      const { foreign, items } = p.content.projects;
      const outside = await page.locator('main a[href^="http"]').evaluateAll((all) => all.map((a) => [a.getAttribute("target"), a.getAttribute("rel"), a.textContent, !!a.querySelector("svg"), a.ariaHidden]));
      expect(outside.length).toBeGreaterThan(8);
      for (const [target, rel, text, arrow, hidden] of outside) {
        expect([target, rel]).toEqual(["_blank", "noopener"]);
        if (!hidden) expect([String(text).endsWith(`(${p.content.drive.newTab})`), arrow]).toEqual([true, true]);
      }
      for (const { id, link } of items) if (link) {
        const beside = page.locator(`#project-${id} a[href="${link.href}"]`).last().locator("..");
        await expect(beside).toContainText(link.label);
        await expect(beside.getByText(`(${foreign})`)).toHaveCount((p.path === "/" ? ["novas", "pje"] : ["aferium"]).includes(id) ? 1 : 0);
      }
    });

    test("the language switch shows both flags, with the current one raised", async ({ page }) => {
      await page.goto(p.path);
      const control = page.getByRole("group", { name: p.content.nav.language });
      await expect(control.locator("svg")).toHaveCount(2);
      await expect(control.getByRole("img", { name: p.content.nav.current })).toHaveAttribute("aria-current", "true");
      await expect(control.getByRole("link", { name: p.content.nav.switchTo })).toHaveAttribute("href", p.other);
      await expect(control).toHaveText("enpt");
    });

    test("every link and button is big enough for a thumb", async ({ page }) => {
      await page.goto(p.path);
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("a, button")]
          .filter((el) => !el.matches(".sr-only") && el.offsetParent && el.getBoundingClientRect().height < 44)
          .map((el) => el.innerText),
      );
      expect(small).toEqual([]);
    });

    for (const id of SECTIONS) {
      test(`the language switch keeps the ${id} section`, async ({ page }) => {
        await page.goto(p.path);
        await page.locator(`#${id}`).evaluate((el) => el.scrollIntoView());
        const link = page.locator("header a[hreflang]");
        await expect(link).toBeInViewport();
        // Click where the link is on screen: locator.click() scrolls the page first when the element is sticky.
        const box = (await link.boundingBox())!;
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await expect(page).toHaveURL(new RegExp(`${p.other}#${id}$`));
        await expect(page.locator(`#${id} h2`).first()).toBeInViewport();
      });
    }

    for (const id of ["project-gridelo", "role-2021"]) {
      test(`the language switch keeps the place at ${id}`, async ({ page }) => {
        await page.goto(p.path);
        await page.locator(`#${id}`).evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - window.innerHeight * 0.35));
        await page.locator("header a[hreflang]").focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`${p.other}#${id}$`));
        await expect(page.locator(`#${id} :is(h3, h4)`).first()).toBeInViewport();
      });
    }

    test("the language switch keeps the item a link led to, however short", async ({ page }) => {
      for (const id of ["project-wii", "project-sculptor", "project-rota", "project-p7s", "project-devkit", "role-2020"]) {
        await page.goto("about:blank");
        await page.goto(`${p.path}#${id}`);
        await expect(page.locator(`#${id}`)).toBeInViewport();
        // The page moves the focus to the row once it has opened it.
        const row = page.locator(`#${id} > details:visible > summary`);
        if (await row.count()) await expect(row).toBeFocused();
        await page.locator("header a[hreflang]").focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`${p.other}#${id}$`));
      }
    });

    test("the language switch keeps the open row being read, not a closed one above it", async ({ page }) => {
      for (const id of ["project-p7s", "project-tickets", "project-sculptor", "project-myo"]) {
        // The address still names a row left behind.
        await page.goto("about:blank");
        await page.goto(`${p.path}#project-rota`);
        await page.locator(`#${id} summary`).click();
        for (const at of [0.2, 0.3]) {
          await page.locator(`#${id}`).evaluate((el, share) => window.scrollBy(0, el.getBoundingClientRect().top - window.innerHeight * share), at);
          const link = page.locator("header a[hreflang]");
          // Only the address it would go to, to stay on the page.
          const href = await link.evaluate((el: HTMLAnchorElement) => {
            el.addEventListener("click", (event) => event.preventDefault(), { once: true });
            el.click();
            return el.getAttribute("href");
          });
          expect(href, `${id} at ${at}`).toBe(`${p.other}#${id}`);
        }
      }
    });

    test("the first screen says what matters, at every common size", async ({ page }) => {
      const { live, drive } = p.content.hero;
      for (const size of [{ width: 1366, height: 768 }, { width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 1024, height: 768 }]) {
        await page.setViewportSize(size);
        await page.goto(p.path);
        for (const name of [live, drive]) await expect(page.getByRole("link", { name }), `${name} at ${size.width}`).toBeInViewport({ ratio: 1 });
      }
      for (const width of [768, 820, 912]) {
        await page.setViewportSize({ width, height: 1180 });
        for (const part of await page.locator(".hero h1, .hero-words a, .hero img").all()) await expect(part).toBeInViewport({ ratio: 1 });
      }
      if (p.path === "/") {
        await page.setViewportSize({ width: 820, height: 1180 });
        expect(await page.locator("h1").evaluate((el) => Math.round((el as HTMLElement).offsetHeight / parseFloat(getComputedStyle(el).lineHeight)))).toBeLessThanOrEqual(4);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      expect(await stage(page).evaluate((el) => window.innerHeight - el.getBoundingClientRect().top)).toBeGreaterThan(20);
      await page.setViewportSize({ width: 844, height: 390 });
      await expect(page.getByRole("heading", { level: 1 })).toBeInViewport({ ratio: 1 });
      expect(await page.locator("h1 + p").evaluate((el) => window.innerHeight - el.getBoundingClientRect().top)).toBeGreaterThan(60);
    });

    test("the start button leaves the buggy in the still picture free", async ({ page }) => {
      await page.goto(p.path);
      // Where the buggy and its driver are in the picture.
      const buggy = { left: 672, right: 1145, top: 445, bottom: 825 };
      for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 844, height: 390 }, { width: 1024, height: 768 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
        await page.setViewportSize(size);
        const scene = (await stage(page).boundingBox())!;
        const box = (await page.getByRole("button", { name: p.start }).boundingBox())!;
        const scale = Math.max(scene.width / 1600, scene.height / 900);
        const x = (at: number) => scene.x + scene.width / 2 + (at - 800) * scale;
        const y = (at: number) => scene.y + scene.height / 2 + (at - 450) * scale;
        const apart = box.x + box.width <= x(buggy.left) || box.x >= x(buggy.right) || box.y + box.height <= y(buggy.top) || box.y >= y(buggy.bottom);
        expect(apart, `at ${size.width}`).toBe(true);
        const column = (await page.locator("#drive h2").boundingBox())!.x;
        if (size.width >= 1024 || size.height <= 480) expect(Math.abs(box.x - column), `in line with the text at ${size.width}`).toBeLessThanOrEqual(1);
      }
    });

    test("numbers keep their units, and the large results keep to one line", async ({ page }) => {
      // The scene's cards are only on the page while driving, so the texts themselves are checked too.
      expect(JSON.stringify(p.content).match(/[\d.,]+ (GB|m²|markets|mercados|seconds|segundo|million|milhões)/g)).toBeNull();
      await page.goto(p.path);
      for (const width of [320, 360, 390, 430, 640, 700, 768, 820, 912, 1023, 1024, 1280, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        const found = await page.evaluate(() => {
          const split: string[] = [];
          const texts = document.createTreeWalker(document.querySelector("main")!, NodeFilter.SHOW_TEXT);
          while (texts.nextNode()) for (const unit of (texts.currentNode as Text).data.matchAll(/[\d.,]+\s(GB|markets|mercados|seconds|segundo|million|milhões)/g)) {
            const range = document.createRange();
            range.setStart(texts.currentNode, unit.index);
            range.setEnd(texts.currentNode, unit.index + unit[0].length);
            if (new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size > 1) split.push(unit[0]);
          }
          const results = [...document.querySelectorAll<HTMLElement>("#experience dd")].map((el) => ({ lines: Math.round(el.offsetHeight / parseFloat(getComputedStyle(el).lineHeight)), over: el.scrollWidth - el.clientWidth }));
          return { split, results, sideways: document.documentElement.scrollWidth - window.innerWidth };
        });
        expect(found, `at ${width}`).toEqual({ split: [], results: [{ lines: 1, over: 0 }, { lines: 1, over: 0 }], sideways: expect.any(Number) });
        expect(found.sideways, `at ${width}`).toBeLessThanOrEqual(0);
      }
    });

    test("what opens in place answers a mouse and a press", async ({ page, isMobile }) => {
      test.skip(isMobile, "Needs a mouse");
      await page.setViewportSize({ width: 900, height: 800 });
      await page.goto(p.path);
      for (const row of ["#project-wii summary", "#project-pje summary", ".more-results summary"]) {
        const line = () => page.locator(`${row} .row-title`).last().evaluate((el) => { const { textDecorationLine, textDecorationThickness } = getComputedStyle(el); return textDecorationLine === "none" ? "none" : textDecorationThickness; });
        await page.locator(row).scrollIntoViewIfNeeded();
        await page.mouse.move(1, 400);
        expect(await line(), row).toBe("none");
        await page.locator(row).hover();
        expect(await line(), row).toBe("2px");
        await page.mouse.down();
        expect(await line(), row).toBe("4px");
        await page.mouse.up();
      }
      // The link beside a row is its own.
      await page.mouse.move(1, 400);
      await page.locator("#project-pje a[target]").last().hover();
      await expect(page.locator("#project-pje .row-title").last()).toHaveCSS("text-decoration-line", "none");
    });

    test("the focus ring crosses no letter of the menu and no arrow of a row", async ({ page }) => {
      for (const width of [320, 390, 768, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(p.path);
        await page.keyboard.press("Tab");
        for (const target of await page.locator("header nav a, #project-wii summary").all()) {
          await target.focus();
          const room = await target.evaluate((el) => {
            const { outlineWidth, outlineOffset } = getComputedStyle(el);
            const inner = Math.max(0, -parseFloat(outlineOffset));
            const box = el.getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(el);
            const inside = [...range.getClientRects()].filter(({ width }) => width > 0);
            return { ring: parseFloat(outlineWidth), clear: Math.min(Math.min(...inside.map(({ left }) => left)) - box.left, box.right - Math.max(...inside.map(({ right }) => right))) - inner };
          });
          expect(room.ring, `${await target.innerText()} at ${width}`).toBe(3);
          expect(room.clear, `${await target.innerText()} at ${width}`).toBeGreaterThanOrEqual(0.9);
          // Nor is it faded or cut off by the row it is in.
          const shown = await target.evaluate((el) => { const row = el.closest("ul.section-row"); if (!row || window.innerWidth >= 1024) return true; const [a, b] = [el.getBoundingClientRect(), row.getBoundingClientRect()]; return a.left >= b.left - 0.5 && a.right <= b.right - (window.innerWidth < 640 ? parseFloat(getComputedStyle(row).paddingRight) : 0) + 0.5; });
          expect(shown, `${await target.innerText()} at ${width}`).toBe(true);
        }
      }
    });

    test("what I built for PJe Mobile 2 is one press away from it", async ({ page }) => {
      await page.goto(`${p.path}#project-pje`);
      await page.getByRole("link", { name: p.content.projects.items.find(({ id }) => id === "pje")!.see!.label }).click();
      await expect(page).toHaveURL(/#role-2021$/);
      await expect(page.locator("#role-2021 h3")).toBeInViewport();
      expect(await page.locator("#role-2021").evaluate((el) => Math.abs(el.getBoundingClientRect().top - document.querySelector("header")!.getBoundingClientRect().bottom))).toBeLessThan(4);
    });

    test("enlarged text never runs off a phone", async ({ page }) => {
      const session = await page.context().newCDPSession(page);
      for (const [width, size] of [[390, 32], [320, 24], [360, 20]]) {
        await page.setViewportSize({ width, height: 800 });
        await session.send("Page.setFontSizes", { fontSizes: { standard: size } });
        for (const path of [p.path, "/nope"]) {
          await page.goto(path);
          await page.evaluate(() => document.querySelectorAll("details").forEach((row) => (row.open = true)));
          const cut = await page.evaluate((width) => {
            const found: string[] = [];
            const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            while (texts.nextNode()) {
              const el = texts.currentNode.parentElement!;
              if (!texts.currentNode.textContent!.trim() || !el.checkVisibility() || el.closest(".section-row, .sr-only, script, style")) continue;
              const range = document.createRange();
              range.selectNodeContents(texts.currentNode);
              if ([...range.getClientRects()].some(({ left, right }) => left < -0.5 || right > width + 0.5)) found.push(texts.currentNode.textContent!);
            }
            return { found, sideways: document.documentElement.scrollWidth - width };
          }, width);
          // Section titles keep their words whole.
          const split = await page.locator("main :is(h1, h2)").evaluateAll((all) => all.flatMap((el) => {
            const text = el.firstChild as Text;
            return [...text.data.matchAll(/\S+/g)].filter(({ 0: word, index }) => {
              const range = document.createRange();
              range.setStart(text, index);
              range.setEnd(text, index + word.length);
              return range.getClientRects().length > 1;
            }).map(([word]) => word);
          }));
          expect(split, `${path}, text of ${size} at ${width}`).toEqual([]);
          expect(cut, `${path}, text of ${size} at ${width}`).toEqual({ found: [], sideways: 0 });
        }
      }
    });

    test("on phones the way to the first job is short, and the scene grows once it is driven", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(p.path);
      const { body, bodyMore } = p.content.drive;
      await expect(page.getByText(bodyMore)).toBeHidden();
      await expect(page.getByText(body)).toBeVisible();
      expect(await page.locator("#experience").evaluate((el) => el.getBoundingClientRect().top + window.scrollY)).toBeLessThan(1900);
      const idle = (await stage(page).boundingBox())!.height;
      await startDriving(page, p.start);
      expect((await stage(page).boundingBox())!.height).toBeGreaterThan(idle + 100);
      for (const button of await stage(page).getByRole("button").all()) await expect(button).toBeInViewport({ ratio: 1 });
      await page.setViewportSize({ width: 768, height: 1024 });
      await expect(page.getByText(bodyMore)).toBeVisible();
    });

    test("the language switch keeps the closed row under the header, still closed", async ({ page }) => {
      for (const id of ["project-rota", "project-pje", "project-wii", "project-tickets"]) {
        await page.goto("about:blank");
        await page.goto(p.path);
        await page.locator(`#${id}`).evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - document.querySelector("header")!.getBoundingClientRect().bottom));
        await page.locator("header a[hreflang]").focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`${p.other}#${id}$`));
        await expect(page.locator(`#${id} summary`)).toBeFocused();
        await expect(page.locator("#projects details[open]")).toHaveCount(0);
        // Any other way there opens it.
        await page.goto("about:blank");
        await page.goto(`${p.other}#${id}`);
        await expect(page.locator(`#${id} details`)).toHaveAttribute("open");
      }
    });

    test("the language switch keeps an open row that started above, and the row on a low window", async ({ page }) => {
      const goes = () => page.locator("header a[hreflang]").evaluate((el: HTMLAnchorElement) => {
        el.addEventListener("click", (event) => event.preventDefault(), { once: true });
        el.click();
        return el.getAttribute("href");
      });
      const bring = (id: string, to: number) => page.locator(`#${id}`).evaluate((el, top) => window.scrollBy(0, el.getBoundingClientRect().top - top), to);
      await page.setViewportSize({ width: 390, height: 844 });
      for (const [id, top] of [["project-wii", 49], ["project-rota", 14]] as const) {
        await page.goto("about:blank");
        await page.goto(p.path);
        await page.locator(`#${id} summary`).click();
        await bring(id, top);
        expect(await goes()).toBe(`${p.other}#${id}`);
      }
      await page.setViewportSize({ width: 844, height: 390 });
      await page.goto("about:blank");
      await page.goto(p.path);
      for (const id of ["project-pje", "project-gridelo", "role-2021"]) {
        await bring(id, 20);
        expect(await goes(), `${id} on a low window`).toBe(`${p.other}#${id}`);
      }
    });

    test("the language switch keeps every project and job under the header, at every size", async ({ page }) => {
      for (const size of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }, { width: 2560, height: 1440 }, { width: 844, height: 390 }]) {
        await page.setViewportSize(size);
        await page.goto("about:blank");
        await page.goto(p.path);
        const lost = await page.evaluate(() => {
          const link = document.querySelector<HTMLAnchorElement>("header a[hreflang]")!;
          link.addEventListener("click", (event) => event.preventDefault());
          return [...document.querySelectorAll('main :is([id^="project-"], [id^="role-"])')].flatMap(({ id }) => {
            window.location.hash = id;
            link.click();
            return link.hash === `#${id}` ? [] : [`${id} went to ${link.hash}`];
          });
        });
        expect(lost, `at ${size.width}`).toEqual([]);
      }
    });

    test("back in the first language, the row opened since counts, not the closed one in the address", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(p.path);
      await page.locator("#project-rota").evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - document.querySelector("header")!.getBoundingClientRect().bottom));
      await page.locator("header a[hreflang]").focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`${p.other}#project-rota$`));
      await expect(page.locator("#project-rota summary")).toBeFocused();
      await page.locator("#project-pje summary").click();
      await page.locator("header a[hreflang]").focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`${p.path}#project-pje$`));
      await expect(page.locator("#project-pje details")).toHaveAttribute("open");
    });

    test("enlarged words over the stopped scene can all be reached", async ({ page }) => {
      test.slow();
      const session = await page.context().newCDPSession(page);
      await session.send("Page.setFontSizes", { fontSizes: { standard: 24 } });
      await page.setViewportSize({ width: 320, height: 800 });
      await page.goto(p.path);
      await startDriving(page, p.start);
      await page.getByRole("button", { name: p.content.drive.stop, exact: true }).click();
      const help = page.locator("#drive-help");
      await help.evaluate((el) => (el.parentElement!.scrollTop = 0));
      expect(await help.evaluate((el) => el.getBoundingClientRect().top - el.closest("[data-drive]")!.getBoundingClientRect().top)).toBeGreaterThanOrEqual(0);
    });

    test("opening the other language in a new tab leaves nothing behind in this one", async ({ page }) => {
      await page.goto(p.path);
      await page.locator("#project-rota").evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - document.querySelector("header")!.getBoundingClientRect().bottom));
      // Kept on this page either way: only what the press leaves behind matters here.
      const press = (ctrlKey: boolean) => page.locator("header a[hreflang]").evaluate((el, held) => {
        window.addEventListener("click", (event) => event.preventDefault(), { once: true });
        el.dispatchEvent(new MouseEvent("click", { ctrlKey: held, bubbles: true, cancelable: true }));
        return sessionStorage.length;
      }, ctrlKey);
      expect(await press(true)).toBe(0);
      expect(await press(false)).toBe(1);
    });

    test("the language switch works without storage", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.addInitScript(() => Object.defineProperty(window, "sessionStorage", { get: () => { throw new DOMException("denied", "SecurityError"); } }));
      await page.goto(p.path);
      await page.locator("#project-rota").evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - document.querySelector("header")!.getBoundingClientRect().bottom));
      await page.locator("header a[hreflang]").focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`${p.other}#project-rota$`));
      await expect(page.locator("#project-rota details")).toHaveAttribute("open");
      expect(errors).toEqual([]);
    });

    test("skills start with the current job, beside the education", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(p.path);
      const { skills, education } = p.content;
      const part = page.locator("#skills");
      await expect(part.getByRole("heading", { level: 2 })).toHaveText(skills.title);
      await expect(part.getByRole("heading", { level: 3 })).toHaveText([skills.listTitle, education.title, education.languagesTitle]);
      await expect(part.locator("dt").first()).toHaveText(skills.groups[0].name);
      const [left, right] = await part.getByRole("heading", { level: 3 }).evaluateAll((all) => all.map((el) => ({ top: el.getBoundingClientRect().top, size: getComputedStyle(el).fontSize })));
      expect(left).toEqual(right);
    });

    test("a project's button leaves room around its words", async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto(p.path);
      for (const button of await page.locator("#projects a.dark-pill").all()) {
        const [above, below] = await button.evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el.querySelector("span")!.firstChild!);
          const [words, box] = [range.getBoundingClientRect(), el.getBoundingClientRect()];
          return [words.top - box.top, box.bottom - words.bottom];
        });
        expect(Math.min(above, below), await button.innerText()).toBeGreaterThanOrEqual(8);
      }
    });

    test("a printed copy starts with who and where, and is short", async ({ page }) => {
      await page.goto(p.path);
      const address = page.getByText("balbboa.vercel.app · github.com/balbboa");
      await expect(address).toBeHidden();
      const pdf = (await page.pdf({ format: "A4" })).toString("latin1");
      expect(pdf.match(/\/Type\s*\/Page\b(?!s)/g)!.length).toBeLessThanOrEqual(8);
      await page.emulateMedia({ media: "print" });
      await expect(address).toBeVisible();
      await expect(address).toContainText("linkedin.com/in/balbboa");
      const sizes = await page.locator("main :is(p, dt, dd, a, h1, h2, h3, h4)").evaluateAll((all) => all.filter((el) => el.checkVisibility() && el.textContent).map((el) => parseFloat(getComputedStyle(el).fontSize)));
      expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12);
    });

    test("reads in full on paper, with everything open and nothing pale", async ({ page }) => {
      await page.goto(p.path);
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.setViewportSize({ width: 718, height: 1000 });
      await page.emulateMedia({ media: "print" });
      for (const { body } of p.content.projects.items) await expect(page.locator("#projects").getByText(body).filter({ visible: true })).toHaveCount(1);
      for (const { title } of p.content.experience.roles[0].points) await expect(page.getByRole("heading", { name: title })).toBeVisible();
      for (const line of await page.locator("#method svg [stroke]").all()) expect(await line.evaluate((el) => getComputedStyle(el).stroke)).not.toMatch(/243, 250, 249|207, 229, 226/);
      for (const gone of ["body > header", "#drive", 'main a[href="#buggy"]', "[data-copy]", ".more-results summary"]) await expect(page.locator(gone)).toBeHidden();
      const inks = await page.locator("main :is(h1, h2, h3, h4, p, dt, dd, a)").evaluateAll((all) => [...new Set(all.map((el) => `${getComputedStyle(el).color} on ${getComputedStyle(el).backgroundColor}`))]);
      expect(inks).toEqual(["rgb(8, 48, 58) on rgba(0, 0, 0, 0)"]);
      await page.emulateMedia({ media: "screen" });
      await page.setViewportSize(test.info().project.use.viewport!);
      // Within a pixel: the height has a fraction, which may round either way.
      await expect.poll(async () => Math.abs((await page.evaluate(() => document.documentElement.scrollHeight)) - height)).toBeLessThanOrEqual(1);
      await expect(page.locator("#projects details[open]")).toHaveCount(0);
    });

    test("a font that arrives late moves nothing much", async ({ page }) => {
      await page.route("**/*.woff2", async (route) => {
        await new Promise((done) => setTimeout(done, 1500));
        await route.continue();
      });
      await page.addInitScript(() => new PerformanceObserver((list) => list.getEntries().forEach((entry) => (document.documentElement.dataset.shift = String(Number(document.documentElement.dataset.shift ?? 0) + (entry as unknown as { value: number }).value)))).observe({ type: "layout-shift", buffered: true }));
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 700 });
        await page.goto(p.path, { waitUntil: "commit" });
        await expect.poll(() => page.evaluate(() => [...document.fonts].some((font) => font.family === "schibsted" && font.status === "loaded")), { timeout: 15_000 }).toBe(true);
        await page.waitForTimeout(500);
        expect(Number(await page.evaluate(() => document.documentElement.dataset.shift ?? 0)), `at ${width}`).toBeLessThan(0.1);
      }
    });

    test("lines are short enough to read, and no year stands alone", async ({ page }) => {
      for (const width of [390, 844, 1023, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(p.path);
        const found = await page.evaluate(() => {
          const long = [...document.querySelectorAll<HTMLElement>("main p, main dd")].filter((el) => el.offsetParent && el.textContent!.length > 80).flatMap((el) => {
            // Letters on each line, from where each one stands.
            const lines = new Map<number, number>();
            const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            while (texts.nextNode()) for (let at = 0; at < (texts.currentNode as Text).length; at++) {
              const range = document.createRange();
              range.setStart(texts.currentNode, at);
              range.setEnd(texts.currentNode, at + 1);
              const { bottom: foot, height } = range.getBoundingClientRect();
              if (!height) continue;
              const bottom = Math.round(foot);
              lines.set(bottom, (lines.get(bottom) ?? 0) + 1);
            }
            const most = Math.max(...lines.values());
            return most > 80 ? [`${most}: ${el.textContent!.slice(0, 40)}`] : [];
          });
          const alone = [...document.querySelectorAll<HTMLElement>("#projects h4")].filter((title) => {
            const range = document.createRange();
            range.selectNodeContents(title.querySelector(".whitespace-nowrap")!.firstChild!);
            return title.offsetParent && Math.abs(range.getBoundingClientRect().bottom - title.querySelector(".whitespace-nowrap > span:last-child")!.getBoundingClientRect().bottom) > 12;
          });
          return { long, alone: alone.map((title) => title.textContent) };
        });
        expect(found, `at ${width}`).toEqual({ long: [], alone: [] });
      }
    });

    test("project pictures load, in a closer view on phones", async ({ page }) => {
      await page.goto(p.path);
      const phone = page.viewportSize()!.width < 640;
      for (const picture of await page.locator("#projects picture img").all()) {
        await picture.scrollIntoViewIfNeeded();
        await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
        expect((await picture.evaluate((img: HTMLImageElement) => img.currentSrc)).includes("-phone.webp")).toBe(phone);
      }
    });

    test("shows the picture and the text when scripts fail to load", async ({ page }) => {
      await page.route("**/_next/static/**/*.js", (route) => route.abort());
      await page.goto(p.path);
      await expect(page.locator("#drive")).toContainText("Ponta Negra");
      await expect(page.locator("[data-demo]")).toBeHidden();
      await expect(stage(page).locator("img")).toBeVisible();
    });

    test("reads in full without JavaScript", async ({ browser, baseURL }) => {
      const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
      const page = await context.newPage();
      await page.goto(p.path);
      await expect(page.locator("#drive")).toContainText("Ponta Negra");
      await expect(page.locator("[data-demo]")).toBeHidden();
      await page.locator('header a[href="#buggy"]').click();
      const notice = page.locator("#buggy noscript p");
      await expect(notice).toBeInViewport({ ratio: 1 });
      await expect(notice).toHaveText(p.content.drive.noScript, { useInnerText: true });
      for (const { link } of p.content.projects.items) if (link) await expect(page.locator(`#projects a[href="${link.href}"]`).last()).toBeVisible();
      await expect(page.locator("[data-copy]")).toBeHidden();
      await expect(page.locator('#contact a[href^="mailto:"]')).toBeVisible();
      await context.close();
    });

    test("links PJe Mobile 2 from the project list and from the job it was made in", async ({ page }) => {
      await page.goto(p.path);
      for (const id of ["experience", "projects"]) await expect(page.locator(`#${id} a[href="https://www.jfpb.jus.br/pje-mobile/"]`)).toBeVisible();
    });

    test("moves nothing by itself with reduced motion", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(p.path);
      await stage(page).evaluate((el) => el.scrollIntoView({ block: "center" }));
      await page.waitForLoadState("networkidle");
      const first = await page.screenshot();
      await page.waitForTimeout(700);
      expect((await page.screenshot()).equals(first)).toBe(true);
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
      await startDriving(page, p.start);
      await expect(page.locator(".drive-card")).toBeVisible();
      await expect(page.locator(".drive-card")).toHaveCSS("animation-name", "none");
    });

    test("publishes nothing private or invented", async ({ page }) => {
      await page.goto(p.path);
      // The scene's messages are not on the page until it runs, so the text files are checked too.
      const published = JSON.stringify(p.content) + (await page.evaluate(() =>
        [
          document.title,
          document.body.innerText,
          ...[...document.querySelectorAll("a")].map((a) => a.getAttribute("href")),
          ...[...document.querySelectorAll("meta[content], img[alt]")].map((e) => e.getAttribute("content") ?? e.getAttribute("alt")),
          ...[...document.querySelectorAll('script[type="application/ld+json"]')].map((e) => e.textContent),
        ].join("\n"),
      ));
      expect(published).not.toMatch(PHONE);
      expect(published).not.toMatch(UNWANTED);
      test.skip(!existsSync(PRIVATE_TERMS), `${PRIVATE_TERMS} is missing, so private names were not checked`);
      for (const term of readFileSync(PRIVATE_TERMS, "utf8").split("\n").filter(Boolean)) expect(published).not.toMatch(new RegExp(term, "i"));
    });
  });
}

test("the phone pattern catches the usual ways to write one", () => {
  for (const text of ["tel:+5584900000000", "wa.me/5584900000000", "84 90000 0000", "(84) 90000-0000", "(84)90000-0000"]) expect(text).toMatch(PHONE);
});

test("keyboard focus is visible on every stop", async ({ page }) => {
  await page.goto("/");
  const count = await page.locator("a:visible, button:visible").count();
  for (let i = 0; i < count; i++) {
    await page.keyboard.press("Tab");
    const visible = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      if (el === document.body) return true;
      const { outlineStyle, outlineWidth, outlineColor } = getComputedStyle(el);
      // The ring is drawn on the ground around the element, so it has to contrast with that.
      let ground: Element | null = el.parentElement;
      while (ground && /, 0\)$|^transparent$/.test(getComputedStyle(ground).backgroundColor)) ground = ground.parentElement;
      const luminance = (color: string) => {
        const [r, g, b] = color.match(/[\d.]+/g)!.map((n) => (Number(n) / 255 <= 0.04045 ? Number(n) / 255 / 12.92 : ((Number(n) / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const [a, b] = [luminance(outlineColor), luminance(getComputedStyle(ground ?? document.body).backgroundColor)];
      return outlineStyle !== "none" && parseFloat(outlineWidth) >= 2 && (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 3;
    });
    expect(visible, `stop ${i + 1}`).toBe(true);
  }
});

test("unknown addresses get a 404 page with a way home", async ({ page }) => {
  for (const path of ["/pt/xx", "/xx/old-link"]) expect((await page.goto(path))!.status()).toBe(404);
  for (const href of ["/#projects", "/#contact", "/pt#projects", "/pt#contact"]) await expect(page.locator(`a[href="${href}"]`)).toBeVisible();
  await expect(page.locator("main img")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("There is no page here");
  await expect(page.getByRole("link", { name: "Go to the home page" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("link", { name: "Ir para a página inicial" })).toHaveAttribute("href", "/pt");
  for (const path of ["/pt/nada", "/pt/a/b"]) {
    expect((await page.goto(path))!.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Não há página aqui");
    await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
    await expect(page).toHaveTitle(/^Página não encontrada/);
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  }
});

test("the 404 page reads in both languages without scripts", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  for (const path of ["/nada", "/pt/nada"]) {
    expect((await page.goto(path))!.status()).toBe(404);
    for (const title of ["There is no page here", "Não há página aqui"]) await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page).toHaveTitle("Page not found, Arthur Balboa");
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  }
  await context.close();
});

test("search, sharing and verification files are served", async ({ request, page }) => {
  const token = await request.get("/tiktokvjDFnsHwXnASQtzQtcttBBAMZ37eH8dJ.txt");
  expect(await token.text()).toBe("tiktok-developers-site-verification=vjDFnsHwXnASQtzQtcttBBAMZ37eH8dJ");
  for (const path of ["/og.png", "/icon.svg", "/robots.txt", "/sitemap.xml"]) expect((await request.get(path)).status(), path).toBe(200);
  const response = await page.goto("/pt");
  expect(response!.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://balbboa.vercel.app/pt");
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveCount(1);
});
