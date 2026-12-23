import { existsSync, readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { en } from "../../src/content/en";
import { pt } from "../../src/content/pt";

/** Names that must not be published are not listed in this public repo: one regex per line, git-ignored. */
const PRIVATE_TERMS = ".banned-terms";
const PHONE = /(?:\+?55\D{0,3})?\(?\b(?:55)?84\)?[\s.-]*9?\s?\d{4}[\s.-]?\d{4}\b/;
/** Claims and projects that must not appear. */
const UNWANTED = /\bverdict\b|\bs[eê]nior\b|certified|certificad[oa]|\b95\s?%|\b10\s?M\+|10 million|10 milhões/i;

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
      const status = page.getByRole("status");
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
        await expect(page.getByRole("status")).toContainText(project, { timeout: 60_000 });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      } else {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await expect(page.getByRole("status")).toContainText(project, { timeout: 60_000 });
        await page.mouse.up();
      }
      // Steering must not scroll the page away.
      expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
    });

    test("the radio and the look around button switch on and off, and dragging then does not drive", async ({ page }) => {
      test.slow();
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(p.path);
      await startDriving(page, p.start);
      const radio = page.getByRole("button", { name: p.content.drive.radio });
      await expect(radio).toHaveAttribute("aria-pressed", "false");
      await radio.click();
      await expect(radio).toHaveAttribute("aria-pressed", "true");
      await radio.click();
      await expect(radio).toHaveAttribute("aria-pressed", "false");
      const look = page.getByRole("button", { name: p.content.drive.look });
      await look.click();
      await expect(look).toHaveAttribute("aria-pressed", "true");
      const box = (await page.locator("canvas").boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 4, box.y + box.height / 2, { steps: 5 });
      await page.mouse.up();
      // Looking is not driving, so the scene still comes to rest and the texts make way for the sunset.
      await expect(stage(page)).toHaveAttribute("data-resting", "true", { timeout: 60_000 });
      await expect(page.locator(".drive-card")).toHaveCSS("opacity", "1");
      await expect(page.getByRole("status")).toHaveCSS("opacity", "0");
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
      const email = page.locator('a[href^="mailto:"]');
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
      const email = page.locator('a[href^="mailto:"]');
      await email.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await email.focus();
      const scrolled = await page.evaluate(() => window.scrollY);
      arrive();
      await expect(stage(page)).toHaveAttribute("data-drive", "paused", { timeout: 20_000 });
      await expect(email).toBeFocused();
      expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
      await page.getByRole("button", { name: p.resume }).click();
      await expect(stage(page)).toHaveAttribute("data-drive", "running");
    });

    test("the controls stay reachable on a phone held sideways", async ({ page }) => {
      await page.setViewportSize({ width: 740, height: 360 });
      await page.goto(p.path);
      await startDriving(page, p.start);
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
      for (const id of ["projects", "contact"]) {
        await nav.locator(`a[href="#${id}"]`).click();
        await expect(page.locator(`#${id} h2`).first()).toBeInViewport();
        await expect(nav.locator("[aria-current]")).toHaveAttribute("href", `#${id}`);
        const covered = await page.evaluate((target) => document.querySelector("header")!.getBoundingClientRect().bottom - document.getElementById(target)!.getBoundingClientRect().top, id);
        expect(covered).toBeLessThanOrEqual(1);
      }
    });

    test("the language switch shows both flags, with the current one raised", async ({ page }) => {
      await page.goto(p.path);
      const control = page.getByRole("group", { name: p.content.nav.language });
      await expect(control.locator("svg")).toHaveCount(2);
      await expect(control.getByRole("img", { name: p.content.nav.current })).toHaveAttribute("aria-current", "true");
      await expect(control.getByRole("link", { name: p.content.nav.switchTo })).toHaveAttribute("href", p.other);
      await expect(control).toHaveText("");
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
      for (const { link } of p.content.projects.items) if (link) await expect(page.locator(`#projects a[href="${link.href}"]`)).toBeVisible();
      await expect(page.locator('a[href^="mailto:"]')).toBeVisible();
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
  const response = await page.goto("/xx/old-link");
  expect(response!.status()).toBe(404);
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
