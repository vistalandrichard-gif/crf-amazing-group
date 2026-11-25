
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = "http://127.0.0.1:4321/crf-amazing-group"
SHOTS = Path("/workspace/mamcris-site/site/screenshots")
SHOTS.mkdir(parents=True, exist_ok=True)
ISSUES = []

def shot(page, name):
    page.screenshot(path=str(SHOTS / name), full_page=True)

def collect_a11y_issues(page, label):
    missing_alt = page.locator("img:not([alt])").count()
    if missing_alt:
        ISSUES.append(f"{label}: {missing_alt} img(s) missing alt")
    # empty buttons
    for loc in page.locator("button").all():
        text = (loc.inner_text() or "").strip()
        aria = loc.get_attribute("aria-label") or ""
        if not text and not aria:
            ISSUES.append(f"{label}: button without accessible name")

def check_contacts(page, label):
    html = page.content()
    needed = [
        "tel:+639776821438",
        "viber://chat?number=%2B639776821438",
        "https://wa.me/639776821438",
        "mailto:crystalflores.rpmmc@gmail.com",
    ]
    for href in needed:
        if href not in html:
            ISSUES.append(f"{label}: missing {href}")

def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)

        # Desktop Home
        desktop = browser.new_context(viewport={"width": 1440, "height": 900})
        page = desktop.new_page()
        page.goto(f"{BASE}/", wait_until="networkidle")
        expect(page.get_by_role("heading", name="Crystal Flores")).to_be_visible()
        expect(page.get_by_role("heading", name="Handover Releases")).to_be_visible()
        expect(page.get_by_text("0977 682 1438").first).to_be_visible()
        expect(page.get_by_role("link", name="Browse projects")).to_be_visible()
        expect(page.get_by_role("heading", name="Global CRF teams")).to_be_visible()
        expect(page.get_by_text("independent", exact=False)).to_be_visible()
        logo = page.locator(".site-header .logo-img")
        if logo.count() < 1:
            ISSUES.append("Home: header logo missing")
        else:
            src = logo.first.get_attribute("src") or logo.first.get_attribute("srcset") or ""
            if "logo-header" not in src and "logo-full" not in src and "/brand/logo" not in src:
                ISSUES.append(f"Home: unexpected header logo src {src}")
        page.screenshot(path=str(SHOTS / "home-desktop-fold.png"), full_page=False)
        rfo = page.locator(".release-card")
        count = rfo.count()
        print(f"Handover cards: {count}")
        if count != 1:
            ISSUES.append(f"Home: expected one sample handover card, got {count}")
        handover = page.locator("#handover-title").locator("xpath=ancestor::section[1]")
        htext = handover.inner_text()
        if "Sample" not in htext or "Sample Project" not in htext:
            ISSUES.append("Home: sample handover is missing the Sample badge or sample project name")
        if "Sample entry" not in htext and "replace with your first handover" not in htext.lower():
            ISSUES.append("Home: sample handover missing the replace-with-your-first note")
        if "AmiSa" in htext or "Aurora Escalades" in htext or "Trion" in htext:
            ISSUES.append("Home: auto-filled project names still appear in Handover Releases")
        if "invented" in htext.lower() or "as published" in htext.lower() or "[to complete]" in htext.lower():
            ISSUES.append("Home: internal wording still in handover section")
        viber = handover.get_by_role("link", name="Viber")
        wa = handover.get_by_role("link", name="WhatsApp")
        if viber.count() < 1 or wa.count() < 1:
            ISSUES.append("Home: handover sample missing Viber/WhatsApp")
        # News teaser + nav
        if page.locator("nav[aria-label='Primary'] a", has_text="News").count() < 1:
            ISSUES.append("Home: missing News & Events nav item")
        if page.get_by_role("heading", name="News & Events").count() < 1:
            ISSUES.append("Home: missing News & Events teaser")
        if page.get_by_role("link", name="Singapore Exclusive Property Preview").count() < 1:
            ISSUES.append("Home: news teaser missing the Singapore preview article")
        check_contacts(page, "Home")
        collect_a11y_issues(page, "Home desktop")
        shot(page, "home-desktop.png")

        # Projects
        page.goto(f"{BASE}/projects", wait_until="networkidle")
        expect(page.get_by_role("heading", name="Projects")).to_be_visible()
        items = page.locator("#project-dir .dir-item")
        all_count = items.count()
        print(f"Projects all: {all_count}")
        if all_count != 18:
            ISSUES.append(f"Projects: expected 18, got {all_count}")
        # Filter Pasig City
        page.get_by_role("navigation", name="Filter by location").get_by_role("link", name="Pasig City").click()
        page.wait_for_timeout(200)
        visible = page.locator("#project-dir .dir-item:not([hidden])").count()
        print(f"Pasig filter visible: {visible}")
        if visible != 5:
            ISSUES.append(f"Projects Pasig filter: expected 5, got {visible}")
        # House and lot from all locations
        page.get_by_role("navigation", name="Filter by location").get_by_role("link", name="All locations").click()
        page.get_by_role("navigation", name="Filter by type").get_by_role("link", name="House and lot").click()
        page.wait_for_timeout(200)
        visible = page.locator("#project-dir .dir-item:not([hidden])").count()
        print(f"House-and-lot visible: {visible}")
        if visible != 4:
            ISSUES.append(f"Projects house-and-lot filter: expected 4, got {visible}")
        page.get_by_role("navigation", name="Filter by type").get_by_role("link", name="All types").click()
        page.wait_for_timeout(200)
        shot(page, "projects-desktop.png")

        # Project page
        page.goto(f"{BASE}/projects/aurora-escalades", wait_until="networkidle")
        expect(page.get_by_role("heading", name="Aurora Escalades", exact=True)).to_be_visible()
        expect(page.get_by_role("heading", name="Gallery")).to_be_visible()
        expect(page.get_by_role("link", name="Inquire on WhatsApp")).to_be_visible()
        wa = page.get_by_role("link", name="Inquire on WhatsApp").get_attribute("href") or ""
        if "wa.me/639776821438" not in wa or "Aurora" not in wa:
            ISSUES.append(f"Project inquire WhatsApp href unexpected: {wa}")
        check_contacts(page, "Project")
        selected = page.locator("#project-lead-form-project").input_value()
        if selected != "Aurora Escalades":
            ISSUES.append(f"Project form preselect expected Aurora Escalades, got {selected!r}")
        else:
            print("project form preselect ok")
        shot(page, "project-aurora-escalades-desktop.png")

        # About / Careers / Contact
        page.goto(f"{BASE}/about", wait_until="networkidle")
        expect(page.get_by_text("fourteen years", exact=False).first).to_be_visible()
        expect(page.get_by_text("Registered Nurse", exact=False).first).to_be_visible()
        team = page.locator("#team")
        if team.count() < 1 or "Crystal Flores" not in team.inner_text():
            ISSUES.append("About: published team section should include Crystal Flores")
        elif "well-deserved promotion" in team.inner_text().lower() or "[to complete]" in team.inner_text().lower():
            ISSUES.append("About: unpublished draft text leaked into the team section")
        shot(page, "about-desktop.png")
        page.goto(f"{BASE}/team", wait_until="networkidle")
        expect(page.get_by_role("heading", name="Team")).to_be_visible()
        expect(page.get_by_role("heading", name="Crystal Flores")).to_be_visible()
        if "to complete" in page.content().lower():
            ISSUES.append("Team: unpublished [to complete] draft leaked onto the live page")
        shot(page, "team-desktop.png")

        page.goto(f"{BASE}/news", wait_until="networkidle")
        expect(page.get_by_role("heading", name="News & Events")).to_be_visible()
        expect(page.get_by_role("link", name="Singapore Exclusive Property Preview")).to_be_visible()
        expect(page.get_by_role("link", name="Thank you, Las Vegas")).to_be_visible()
        expect(page.get_by_role("link", name="Bay Area partner milestone")).to_be_visible()
        expect(page.get_by_role("link", name="Mam Susan Navarro")).to_be_visible()
        expect(page.get_by_role("link", name="Ready for Occupancy unit in Pasig")).to_be_visible()
        html = page.content()
        if "Good Morning USA" in html or "well-deserved promotion" in html.lower() or "[to complete]" in html.lower():
            ISSUES.append("News: unpublished draft appeared on the listing")
        shot(page, "news-desktop.png")
        page.goto(f"{BASE}/news/singapore-exclusive-property-preview", wait_until="networkidle")
        expect(page.get_by_role("heading", name="Singapore Exclusive Property Preview")).to_be_visible()
        expect(page.get_by_text("VOCO Orchard").first).to_be_visible()
        expect(page.get_by_text("Le Pont Residences", exact=False).first).to_be_visible()

        page.goto(f"{BASE}/careers", wait_until="networkidle")
        expect(page.get_by_role("heading", name="Join Global CRF Amazing")).to_be_visible()
        expect(page.get_by_role("heading", name="Apply to join")).to_be_visible()
        shot(page, "careers-desktop.png")

        page.goto(f"{BASE}/contact", wait_until="networkidle")
        expect(page.get_by_role("heading", name="Contact Crystal")).to_be_visible()
        expect(page.get_by_role("heading", name="Send an inquiry")).to_be_visible()

        # Inline validation, no network
        page.get_by_role("button", name="Send inquiry").click()
        if page.locator("#lead-form [aria-invalid='true']").count() < 1:
            ISSUES.append("Contact: expected validation errors on empty submit")

        posted = {}
        def handle_formsubmit(route):
            posted["url"] = route.request.url
            posted["data"] = route.request.post_data_json or {}
            route.fulfill(
                status=200,
                content_type="application/json",
                body='{"success":"true","message":"Email sent"}',
            )
        page.route("https://formsubmit.co/ajax/**", handle_formsubmit)

        page.fill("#lead-form-name", "Test Buyer")
        page.fill("#lead-form-email", "testbuyer@example.com")
        page.fill("#lead-form-phone", "09171234567")
        page.get_by_role("radio", name="Both").check()
        page.select_option("#lead-form-project", "Aurora Escalades")
        page.fill("#lead-form-message", "I would like a unit walkthrough.")
        page.get_by_role("button", name="Send inquiry").click()
        page.wait_for_selector(".form-success.is-visible, .form-wrap.is-sent", timeout=5000)
        if "formsubmit.co/ajax/cuagdanchad@gmail.com" not in posted.get("url", ""):
            ISSUES.append(f"Contact: FormSubmit endpoint unexpected: {posted.get('url')}")
        data = posted.get("data") or {}
        if data.get("_cc") != "crystalflores.rpmmc@gmail.com":
            ISSUES.append(f"Contact: _cc unexpected: {data.get('_cc')}")
        if data.get("_replyto") != "testbuyer@example.com":
            ISSUES.append(f"Contact: _replyto unexpected: {data.get('_replyto')}")
        if data.get("_subject") != "New website inquiry – Aurora Escalades":
            ISSUES.append(f"Contact: _subject unexpected: {data.get('_subject')}")
        if data.get("_template") != "table" or str(data.get("_captcha")) != "false":
            ISSUES.append(f"Contact: template/captcha unexpected: {data}")
        if "Thank you" not in page.locator(".form-success").inner_text():
            ISSUES.append("Contact: missing success state")
        else:
            print("contact form mock ok", data.get("_subject"))
        shot(page, "contact-desktop.png")

        # Careers application, mocked — error then success
        page.goto(f"{BASE}/careers", wait_until="networkidle")
        posted.clear()
        def handle_careers(route):
            posted["url"] = route.request.url
            posted["data"] = route.request.post_data_json or {}
            route.fulfill(
                status=200,
                content_type="application/json",
                body='{"success":"true","message":"Email sent"}',
            )
        page.route("https://formsubmit.co/ajax/**", handle_careers)
        page.fill("#careers-form-name", "Ana Santos")
        page.fill("#careers-form-email", "ana@example.com")
        page.fill("#careers-form-phone", "+971501234567")
        page.fill("#careers-form-location", "Dubai")
        page.select_option("#careers-form-role", "Global Marketing Partner")
        page.select_option("#careers-form-experience", "1–3 years")
        page.fill("#careers-form-message", "I have been helping OFW buyers from the UAE.")
        page.get_by_role("button", name="Send application").click()
        page.wait_for_selector(".form-success.is-visible, .form-wrap.is-sent", timeout=5000)
        if (posted.get("data") or {}).get("_subject") != "New careers application – Global Marketing Partner":
            ISSUES.append(f"Careers: _subject unexpected: {(posted.get('data') or {}).get('_subject')}")
        if (posted.get("data") or {}).get("_cc") != "crystalflores.rpmmc@gmail.com":
            ISSUES.append(f"Careers: _cc unexpected: {(posted.get('data') or {}).get('_cc')}")
        else:
            print("careers form mock ok", (posted.get("data") or {}).get("_subject"))

        page.goto(f"{BASE}/admin/index.html", wait_until="networkidle")
        expect(page.get_by_role("heading", name="Site editor")).to_be_visible()
        expect(page.locator("#username")).to_be_visible()
        expect(page.locator("#password")).to_be_visible()
        expect(page.get_by_role("button", name="Sign in", exact=True)).to_be_visible()
        expect(page.get_by_role("button", name="Sign in with GitHub")).to_be_visible()
        shot(page, "admin-login-desktop.png")
        desktop.close()

        # Mobile Home + sticky
        mobile = browser.new_context(
            viewport={"width": 390, "height": 844},
            is_mobile=True,
            user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
            has_touch=True,
        )
        m = mobile.new_page()
        m.goto(f"{BASE}/", wait_until="networkidle")
        expect(m.get_by_role("button", name="Contact Crystal")).to_be_visible()
        # sticky should be visible; header call buttons hidden
        if m.locator(".header-actions").is_visible():
            ISSUES.append("Mobile: header-actions still visible (should hide under 720px)")
        m.locator("#sticky-toggle").click(force=True)
        expect(m.locator("#sticky-panel").get_by_role("link", name="Viber")).to_be_visible()
        collect_a11y_issues(m, "Home mobile")
        shot(m, "home-mobile.png")
        m.screenshot(path=str(SHOTS / "home-mobile-fold.png"), full_page=False)

        m.goto(f"{BASE}/contact", wait_until="networkidle")
        shot(m, "contact-mobile.png")
        m.goto(f"{BASE}/careers", wait_until="networkidle")
        shot(m, "careers-mobile.png")
        m.goto(f"{BASE}/news", wait_until="networkidle")
        shot(m, "news-mobile.png")
        m.goto(f"{BASE}/team", wait_until="networkidle")
        shot(m, "team-mobile.png")
        m.goto(f"{BASE}/admin/index.html", wait_until="networkidle")
        if m.locator("#password-form").count() < 1:
            ISSUES.append("Admin mobile: missing password login form")
        shot(m, "admin-login-mobile.png")

        m.goto(f"{BASE}/projects", wait_until="networkidle")
        shot(m, "projects-mobile.png")
        m.goto(f"{BASE}/projects/aurora-escalades", wait_until="networkidle")
        shot(m, "project-aurora-escalades-mobile.png")
        mobile.close()
        browser.close()

    report = SHOTS / "qa-report.txt"
    text = "ISSUES:\n" + ("\n".join(ISSUES) if ISSUES else "none")
    report.write_text(text)
    print(text)
    if ISSUES:
        raise SystemExit(1)

if __name__ == "__main__":
    run()
