"""Run the site-review flows in Chromium. The site is served locally by default."""
import argparse
import re
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


@contextmanager
def local_site(base_url):
    if base_url:
        yield base_url.rstrip("/")
        return
    root = Path(__file__).resolve().parents[2]
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(root))) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()
            thread.join()


def box(page, selector):
    return page.locator(selector).first.bounding_box()


def clearance(page, selector):
    rect, header = box(page, selector), box(page, ".header")
    return rect["y"] - header["y"] - header["height"]


def capture(page, out, name):
    if out:
        # Let the existing figure's CSS selection feedback and cover spring settle.
        page.wait_for_timeout(460)
        page.screenshot(path=out / f"{name}.png")


def review(browser, base, width, height, reduced, out):
    touch = width < 701
    ctx = browser.new_context(viewport={"width": width, "height": height}, is_mobile=touch,
                              has_touch=touch, reduced_motion="reduce" if reduced else "no-preference")
    page = ctx.new_page()
    errors, external, writes, failures = [], [], [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", lambda r: failures.append((r.status, r.url)) if r.status >= 400 else None)
    page.on("request", lambda r: writes.append(r.url) if r.method != "GET" else None)
    page.on("request", lambda r: external.append(r.url) if r.url.startswith("http") and
            urlsplit(r.url).netloc != urlsplit(base).netloc else None)
    shot = f"{width}x{height}"
    page.goto(base + "/")
    page.evaluate("document.fonts.ready")
    expect(page.locator("html")).to_have_class(re.compile(r"\bmotion-ready\b"))
    assert page.evaluate("""() => ['Brygada 1918','Commissioner'].every(name =>
        [...document.fonts].filter(f => f.family === name).length > 0 &&
        [...document.fonts].filter(f => f.family === name).every(f => f.status === 'loaded'))""")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    for selector in ("#sky .sun-disc", "#hero-word .svg-title", ".hero-proof"):
        expect(page.locator(selector).first).to_be_visible()
    expect(page.locator("#hero-word .svg-title").first).to_have_text("serenity")
    if reduced:
        expect(page.locator(".water-drift").first).to_have_css("animation-name", "none")
        expect(page.locator("#hero-cue")).to_have_css("opacity", "0")
    else:
        expect(page.locator(".water-drift").first).to_have_css("animation-name", "water")
        expect(page.locator("#hero-cue")).to_have_css("opacity", "1")
    assert page.evaluate("""() => document.fonts.check('italic 400 108px "Serenity Wordmark"', 'serenity')""")
    for selector in ("#art", "#title-1", ".hero-proof"):
        r = box(page, selector)
        assert r["y"] + r["height"] > 0 and r["y"] < height
    assert page.locator(".parallax-band").count() == 5
    assert page.locator(".chapter-nav a").count() == 5
    expect(page.locator("#impact-figure")).to_be_attached()
    expect(page.locator("#scale-figure")).to_be_attached()
    expect(page.locator("#lab-band")).to_be_attached()
    expect(page.locator(".cover-wordmark")).to_have_text("serenity")
    assert page.evaluate("""() => {
      const ids = [...document.querySelectorAll('[id]')].map(el => el.id);
      return ids.length === new Set(ids).size && [...document.querySelectorAll('a[href^="#"]')]
        .filter(a => a.hash).every(a => document.getElementById(a.hash.slice(1)));
    }""")
    capture(page, out, shot + "-01-landing")

    page.get_by_role("link", name="See progress & funding").click()
    expect(page).to_have_url(base + "/#progress")
    expect(page.locator("#progress")).to_contain_text("Preparing for our first pilot")
    expect(page.locator("#progress")).to_contain_text("2026 capital and grants")
    page.go_back()
    page.get_by_role("link", name="See how it works").click()
    expect(page).to_have_url(base + "/#anatomy-figure")
    assert clearance(page, "#anatomy-figure") >= 14
    controls = box(page, ".plate-controls")
    assert controls["y"] + controls["height"] < height
    assert box(page, ".iso-svg")["y"] < height
    figure = page.locator("#anatomy-figure")
    for stage in ["gas", "conversion", "output"]:
        page.locator(f'label[for="stage-{stage}"]').click()
        expect(page.locator("#stage-" + stage)).to_be_checked()
        expect(page.locator("#desc-" + stage)).to_be_visible()
    figure.focus()
    page.keyboard.press("ArrowLeft")
    expect(page.locator("#stage-conversion")).to_be_checked()
    expect(page.locator("#anatomy-readout")).to_contain_text("FUEL-CELL CONVERSION")
    page.keyboard.press("Space")
    expect(figure).to_have_attribute("data-cover", "closed")
    page.keyboard.press("Space")
    expect(figure).to_have_attribute("data-cover", "open")
    page.locator("#stage-conversion").focus()
    page.keyboard.press("ArrowRight")
    expect(page.locator("#stage-output")).to_be_checked()
    expect(page.locator("#stage-output")).to_be_focused()
    page.locator('label[for="stage-conversion"]').click()
    capture(page, out, shot + "-02-system")

    if width <= 960:
        page.locator(".mobile-nav summary").click()
        page.get_by_role("navigation", name="Mobile navigation").get_by_text("Technology").click()
        expect(page.locator(".mobile-nav")).not_to_have_attribute("open", "")
    else:
        page.get_by_role("navigation", name="Main navigation").get_by_text("Technology").click()
    expect(page).to_have_url(base + "/#technology")
    assert box(page, ".iso-svg")["y"] < height
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    page.goto(base + "/#impact")
    expect(page.locator("#model-title")).to_contain_text("Modeled multi-kW diesel replacement")
    assert box(page, "#model-title")["y"] < box(page, ".impact-hero-figure strong")["y"]
    expect(page.locator(".model-heading")).to_contain_text("100 W monitoring pilot")
    page.locator("#model-basis summary").click()
    for label in ["Unit size", "Operating hours", "Diesel baseline"]:
        expect(page.locator("#model-basis dt", has_text=label)).to_be_visible()
    expect(page.locator("#model-basis")).to_contain_text("300 kW")
    expect(page.locator("#model-basis")).to_contain_text("not been published")
    capture(page, out, shot + "-03-model")
    page.locator("#model-basis summary").click()

    # Both shortcuts should show the pilot checklist without overwriting input.
    for label in ["Discuss a potential site", "Prepare site assessment"]:
        page.get_by_role("link", name=label, exact=True).click()
        expect(page).to_have_url(base + "/#contact-form")
        expect(page.locator("#inq-name")).to_be_focused()
        expect(page.locator("#inq-type")).to_have_value("100 W Field Monitoring Pilot")
        expect(page.locator("#inq-hint")).to_contain_text("pressure or composition")
        assert clearance(page, 'label[for="inq-name"]') >= 14
        assert box(page, "#inq-name")["y"] + box(page, "#inq-name")["height"] < height
        if height >= 800:
            assert box(page, ".inquiry-submit")["y"] + box(page, ".inquiry-submit")["height"] <= height
    capture(page, out, shot + "-04-pilot-inquiry")
    page.locator("#inq-name").fill("Example operator")
    page.locator("#inq-email").fill("operator@example.invalid")
    page.locator("#inq-message").fill("What information would help you assess a remote monitoring site?")
    page.locator(".inquiry-submit").click()
    expect(page.locator("#inquiry-ready")).to_be_hidden()
    page.locator("#inq-type").select_option("Press / General")
    expect(page.locator("#company-optional")).to_be_visible()
    expect(page.locator("#inq-company")).not_to_have_attribute("required", "")
    page.locator(".inquiry-submit").click()
    expect(page.locator("#inquiry-ready")).to_be_focused()
    expect(page.locator("#draft-heading")).to_have_text("Your draft is ready. Nothing has been sent.")
    mail = urlsplit(page.locator("#open-mailto-draft").get_attribute("href"))
    gmail = urlsplit(page.locator("#open-gmail-draft").get_attribute("href"))
    assert (mail.scheme, mail.path) == ("mailto", "contact@serenitypower.ca")
    assert gmail.hostname == "mail.google.com"
    assert parse_qs(mail.query)["body"] == parse_qs(gmail.query)["body"]
    assert "Company / Organisation:" not in parse_qs(mail.query)["body"][0]
    assert "operator@example.invalid" in parse_qs(mail.query)["body"][0]
    if width in (390, 1363):
        ctx.grant_permissions(["clipboard-read", "clipboard-write"])
        page.locator("#copy-inquiry-details").click()
        expect(page.locator("#inquiry-copy-status")).to_contain_text("copied")
        assert page.evaluate("navigator.clipboard.readText()").replace("\r\n", "\n") == page.locator("#inquiry-preview").inner_text().replace("\r\n", "\n")
    capture(page, out, shot + "-05-email-draft")
    page.locator("#inq-type").select_option("100 W Field Monitoring Pilot")
    expect(page.locator("#inquiry-ready")).to_be_hidden()
    expect(page.locator("#inq-company")).to_have_attribute("required", "")
    assert "remote monitoring" in page.locator("#inq-message").input_value()
    assert not (errors or failures or writes or external), (errors, failures, writes, external)
    print(f"PASS {shot} · {'reduced' if reduced else 'normal'} motion")
    ctx.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chromium", help="Optional path to an installed Chromium executable")
    parser.add_argument("--base-url", help="Optional origin to check in place of the local server")
    parser.add_argument("--screenshots", type=Path, help="Save the desktop and phone release screenshots")
    args = parser.parse_args()
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    with local_site(args.base_url) as base, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium)
        for w,h,reduced in [(1363,936,False),(390,844,False),(360,800,True),
                            (768,1024,True),(1024,768,False),(320,640,True)]:
            review(browser, base, w, h, reduced, args.screenshots if w in (1363,390) else None)
        nojs = browser.new_context(java_script_enabled=False, viewport={"width":390,"height":844})
        p = nojs.new_page()
        p.goto(base + "/")
        expect(p.get_by_role("link", name="See how it works")).to_be_visible()
        p.get_by_role("link", name="See how it works").click()
        p.locator('label[for="stage-conversion"]').click()
        expect(p.locator("#desc-conversion")).to_be_visible()
        p.goto(base + "/#contact-form")
        expect(p.locator("#contact-form noscript a")).to_be_visible()
        expect(p.locator("#draft-form")).to_be_hidden()
        nojs.close()
        browser.close()
        print("PASS no-JavaScript study and direct email fallback")


if __name__ == "__main__":
    main()
