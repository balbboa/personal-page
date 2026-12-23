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
      await page.getByRole("button", { name: p.reset }).focus();
      await page.keyboard.press("Escape");
      await expect(stage(page)).toHaveAttribute("data-drive", "paused");
      await page.keyboard.press("Enter");
      await page.getByRole("button", { name: p.reset }).click();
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
      await expect(stage(page).getByRole("status")).toContainText(p.content.drive.looking);
      // How to drive would contradict it.
      await expect(page.locator(".drive-card")).toHaveCount(0);
      const box = (await page.locator("canvas").boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 4, box.y + box.height / 2, { steps: 5 });
      await page.mouse.up();
      // Looking is not driving, so the scene still comes to rest and the texts make way for the sunset.
      await expect(stage(page)).toHaveAttribute("data-resting", "true", { timeout: 60_000 });
      await expect(stage(page).getByRole("status")).toHaveCSS("opacity", "0");
      // A finger where "Start over" went must not start over, which would bring back the opening words.
      // A mouse brings the button back by moving there, before it can press.
      const { x, y, width, height } = (await page.getByRole("button", { name: p.reset }).boundingBox())!;
      if (isMobile) await page.touchscreen.tap(x + width / 2, y + height / 2);
      else await page.mouse.move(x + width / 2, y + height / 2);
      await expect(stage(page).getByRole("status")).toHaveCSS("opacity", "1");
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

    test("the 3D code waits until the visitor is near it", async ({ page }) => {
      const scripts: string[] = [];
      page.on("request", (request) => request.resourceType() === "script" && scripts.push(request.url()));
      await page.goto(p.path, { waitUntil: "networkidle" });
      const before = scripts.length;
      const near = await stage(page).evaluate((el) => el.getBoundingClientRect().top < window.innerHeight + 300);
      if (!near) {
        await stage(page).evaluate((el) => el.scrollIntoView());
        await expect.poll(() => scripts.length).toBeGreaterThan(before);
      }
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
      const preloaded = await stage(page).evaluate((el) => el.getBoundingClientRect().top < window.innerHeight + 300);
      await stage(page).evaluate((el) => el.scrollIntoView({ block: "center" }));
      const button = page.locator("[data-demo] button");
      await button.click();
      if (!preloaded) {
        await expect(stage(page).getByRole("alert")).toHaveText(p.content.drive.offline);
        await expect(button).toBeFocused();
        await page.unroute("**/_next/static/**/*.js");
        await button.click();
      }
      await expect(stage(page)).toHaveAttribute("data-drive", "running", { timeout: 20_000 });
      await page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => canvas.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
      await expect(stage(page).getByRole("alert")).toHaveText(p.content.drive.failed);
      await expect(button).toBeFocused();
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

    test("a card in the scene leads to its project on the page, opening it if it is one of the older ones", async ({ page }) => {
      test.setTimeout(120_000);
      await page.goto(p.path);
      await startDriving(page, p.start);
      await page.locator("canvas").focus();
      await page.keyboard.down("ArrowUp");
      // The oldest project stands closest to the start.
      const { name, body } = p.content.projects.items.at(-1)!;
      await expect(page.locator(".drive-card")).toContainText(name, { timeout: 60_000 });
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
      // The other kinds of entry are too far to drive to, so the same card is pointed at them.
      for (const target of ["#project-gridelo", "#experience"]) {
        await page.getByRole("button", { name: p.resume }).click();
        await expect(stage(page)).toHaveAttribute("data-drive", "running");
        const read = page.locator(".drive-card").getByRole("link", { name: p.content.drive.read });
        await read.evaluate((link, href) => link.setAttribute("href", href), target);
        await read.click();
        await expect(page.locator(target)).toBeFocused();
        await expect(page.locator(target)).toBeInViewport();
        await expect(stage(page)).toHaveAttribute("data-drive", "paused");
      }
      // The longest card of all, put in the same place, leaves the buttons free on a small phone.
      await page.setViewportSize({ width: 320, height: 568 });
      await page.getByRole("button", { name: p.resume }).click();
      const card = page.locator(".drive-card");
      await expect(card).toHaveCSS("opacity", "1");
      const { title, body: text } = p.content.drive.sights.ship;
      await card.locator("p").nth(0).evaluate((el, value) => (el.textContent = value), title);
      await card.locator("p").nth(1).evaluate((el, value) => (el.textContent = value), text);
      const lowest = Math.max(...(await stage(page).getByRole("button").evaluateAll((all) => all.map((b) => b.getBoundingClientRect().bottom))));
      expect(await card.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(lowest);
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

    test("older projects take one line, and open by keyboard, press or address", async ({ page }) => {
      await page.goto(`${p.path}#project-wii`);
      const row = (id: string) => page.locator(`#project-${id}`);
      await expect(row("wii").locator("details")).toHaveAttribute("open");
      await expect(row("wii")).toBeInViewport();
      await expect(page.locator("#projects details")).toHaveCount(5);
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
      const pictures = page.locator('#projects img[src*="objects"]');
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
          for (const button of await page.locator("[data-drive] button").all()) {
            const box = (await button.boundingBox())!;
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
      const { reset, look } = { reset: p.reset, look: p.content.drive.look };
      await page.goto(p.path);
      await startDriving(page, p.start);
      const status = stage(page).getByRole("status");
      await expect(status.getByText(help)).toBeVisible();
      await page.getByRole("button", { name: look }).click();
      // Buttons stay up under a mouse, so it goes back to the scene.
      const scene = (await page.locator("canvas").boundingBox())!;
      if (!isMobile) await page.mouse.move(scene.x + scene.width / 2, scene.y + scene.height / 2);
      const spot = (await page.getByRole("button", { name: reset }).boundingBox())!;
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
        for (const [name, id] of [[p.content.hero.live, "projects"], [p.content.hero.write, "contact"]]) {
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
        await expect(page.locator('header a[href="#skills"]')).toBeInViewport({ ratio: 1 });
        expect(await across()).toEqual(before);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `page at ${width}`).toBeLessThanOrEqual(0);
      }
    });

    test("the address can be copied, and says so only when it was", async ({ page, context }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await page.goto(p.path);
      const { copy, copied, copyFailed } = p.content.contact;
      await page.getByRole("button", { name: copy }).click();
      await expect(page.locator("#contact").getByRole("status")).toHaveText(copied);
      expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("@");
      await page.evaluate(() => (navigator.clipboard.writeText = () => Promise.reject(new Error("refused"))));
      await page.getByRole("button", { name: copy }).click();
      await expect(page.locator("#contact").getByRole("status")).toHaveText(copyFailed);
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
      for (const id of [...SECTIONS, "drive"]) {
        await nav.locator(`a[href="#${id}"]`).click();
        await expect(page.locator(`#${id} h2`).first()).toBeInViewport();
        await expect(nav.locator("[aria-current]")).toHaveAttribute("href", `#${id}`);
        await expect(nav.locator("[aria-current]")).toBeInViewport({ ratio: 1 });
        const covered = await page.evaluate((target) => document.querySelector("header")!.getBoundingClientRect().bottom - document.getElementById(target)!.getBoundingClientRect().top, id);
        expect(covered).toBeLessThanOrEqual(1);
      }
      // Back at the top nothing is marked, and the row starts from its first link again.
      await nav.locator('a[href="#contact"]').click();
      await expect(nav.locator("[aria-current]")).toHaveAttribute("href", "#contact");
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect(nav.locator("[aria-current]")).toHaveCount(0);
      await expect(nav.locator('a[href="#drive"]')).toBeInViewport({ ratio: 1 });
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
      for (const { link } of p.content.projects.items) if (link) await expect(page.locator(`#projects a[href="${link.href}"]`).last()).toBeVisible();
      await expect(page.getByRole("button", { name: p.content.contact.copy })).toBeHidden();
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
  await expect(page.getByRole("link", { name: "Go to the home page" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("link", { name: "Ir para a página inicial" })).toHaveAttribute("href", "/pt");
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
