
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

def check_filters(page, label):
    items = page.locator("#project-dir .dir-item")
    all_count = items.count()
    print(f"{label} Projects all: {all_count}")
    if all_count != 18:
        ISSUES.append(f"{label} Projects: expected 18, got {all_count}")
        return False
    catalog = []
    for i in range(all_count):
        el = items.nth(i)
        catalog.append({
            "city": el.get_attribute("data-city") or "",
            "type": el.get_attribute("data-type") or "",
            "name": (el.locator(".dir-name").inner_text() if el.locator(".dir-name").count() else el.inner_text()).strip(),
        })
    cities = sorted({c["city"] for c in catalog if c["city"]})
    types = ["condo", "house-and-lot"]

    def apply_and_assert(city, typ):
        loc_nav = page.get_by_role("navigation", name="Filter by location")
        typ_nav = page.get_by_role("navigation", name="Filter by type")
        loc_nav.get_by_role("link", name="All locations" if city == "all" else city, exact=True).click()
        page.wait_for_timeout(150)
        typ_label = "All types" if typ == "all" else ("Condominiums" if typ == "condo" else "House and lot")
        typ_nav.get_by_role("link", name=typ_label, exact=True).click()
        page.wait_for_timeout(150)
        expected = [c for c in catalog if (city == "all" or c["city"] == city) and (typ == "all" or c["type"] == typ)]
        visible_els = page.locator("#project-dir .dir-item:not([hidden])")
        visible_n = visible_els.count()
        hidden_n = page.locator("#project-dir .dir-item[hidden]").count()
        count_txt = page.locator("#filter-count").inner_text()
        url = page.url
        ok = True
        if visible_n != len(expected):
            ISSUES.append(f"{label} filter {city}+{typ}: expected {len(expected)} visible, got {visible_n}")
            ok = False
        if hidden_n != all_count - len(expected):
            ISSUES.append(f"{label} filter {city}+{typ}: hidden count {hidden_n} expected {all_count - len(expected)}")
            ok = False
        word = "project" if len(expected) == 1 else "projects"
        if count_txt.strip() != f"{len(expected)} {word}":
            ISSUES.append(f"{label} filter {city}+{typ}: count text {count_txt!r} expected '{len(expected)} {word}'")
            ok = False
        if city != "all" and f"location={city.replace(' ', '%20')}" not in url and f"location={city}" not in url:
            # accept either raw or encoded
            from urllib.parse import unquote, urlparse, parse_qs
            q = parse_qs(urlparse(url).query)
            if q.get("location", [None])[0] != city:
                ISSUES.append(f"{label} filter {city}+{typ}: URL missing location, got {url}")
                ok = False
        if typ != "all" and f"type={typ}" not in url:
            from urllib.parse import urlparse, parse_qs
            q = parse_qs(urlparse(url).query)
            if q.get("type", [None])[0] != typ:
                ISSUES.append(f"{label} filter {city}+{typ}: URL missing type, got {url}")
                ok = False
        # Visual: hidden cards must not be visible; visible cards must match
        for i in range(all_count):
            el = items.nth(i)
            is_hidden = el.get_attribute("hidden") is not None
            shown = el.is_visible()
            name = catalog[i]["name"]
            if is_hidden and shown:
                ISSUES.append(f"{label} filter {city}+{typ}: {name} has [hidden] but is still visible")
                ok = False
            if (not is_hidden) and (not shown):
                ISSUES.append(f"{label} filter {city}+{typ}: {name} should be visible")
                ok = False
            if shown:
                if city != "all" and catalog[i]["city"] != city:
                    ISSUES.append(f"{label} filter {city}+{typ}: visible card {name} has city {catalog[i]['city']}")
                    ok = False
                if typ != "all" and catalog[i]["type"] != typ:
                    ISSUES.append(f"{label} filter {city}+{typ}: visible card {name} has type {catalog[i]['type']}")
                    ok = False
        return ok

    # Every location (all types), every type (all locations), plus Pasig + condo combo
    apply_and_assert("all", "all")
    for city in cities:
        apply_and_assert(city, "all")
    for typ in types:
        apply_and_assert("all", typ)
    if "Pasig City" in cities:
        apply_and_assert("Pasig City", "condo")
    print(f"{label} filter sweep done")
    return True



def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)

        # Desktop Home
        desktop = browser.new_context(viewport={"width": 1440, "height": 900})
        page = desktop.new_page()
        page.goto(f"{BASE}/", wait_until="networkidle")
        expect(page.get_by_role("heading", name="SYNC", exact=True)).to_be_visible()
        expect(page.get_by_role("heading", name="Crystal Flores")).to_be_visible()
        expect(page.get_by_text("Meet your agent")).to_be_visible()
        expect(page.get_by_role("heading", name="Handover day at Gateway Regency Studios")).to_be_visible()
        expect(page.get_by_role("heading", name="Projects by location")).to_be_visible()
        expect(page.get_by_role("link", name="Browse projects")).to_be_visible()
        hero = page.locator(".hero-showcase")
        if hero.count() < 1:
            ISSUES.append("Home: missing project showcase hero")
        else:
            htext_hero = hero.inner_text()
            if "0977" in htext_hero or "682 1438" in htext_hero or "+63977" in htext_hero:
                ISSUES.append("Home: phone number still appears in the hero")
            for label in ("Call", "Viber", "WhatsApp", "Email"):
                if hero.get_by_role("link", name=label, exact=True).count() > 0:
                    ISSUES.append(f"Home: hero still has a {label} button")
            if hero.get_by_role("link", name="Inquire this project").count() < 1:
                ISSUES.append("Home: hero missing Inquire this project")
            if hero.get_by_role("link", name="View details").count() < 1:
                ISSUES.append("Home: hero missing View details")
            if page.locator(".hero-side, .hero-side-card, .hero-dots, .hero-dot").count() > 0:
                ISSUES.append("Home: hero should not show a side-card or thumbnail list")
            if hero.get_by_role("button", name="Previous project").count() < 1 or hero.get_by_role("button", name="Next project").count() < 1:
                ISSUES.append("Home: hero missing Previous/Next arrow buttons")
            visible_slides = page.locator(".hero-feature:not([hidden])")
            if visible_slides.count() != 1:
                ISSUES.append(f"Home: expected one visible hero slide, got {visible_slides.count()}")
            first_name = visible_slides.locator("h1").inner_text().strip()
            hero.get_by_role("button", name="Next project").click()
            page.wait_for_timeout(250)
            after = page.locator(".hero-feature:not([hidden]) h1").inner_text().strip()
            if after == first_name:
                ISSUES.append("Home: Next arrow did not change the hero slide")
            hero.get_by_role("button", name="Previous project").click()
            page.wait_for_timeout(250)
            back = page.locator(".hero-feature:not([hidden]) h1").inner_text().strip()
            if back != first_name:
                ISSUES.append(f"Home: Previous arrow did not return to {first_name!r}, got {back!r}")
        if page.locator(".hero-showcase a[href*='tel:']").count() > 0:
            ISSUES.append("Home: tel: link in the hero")
        if page.get_by_role("heading", name="Global CRF teams").count() > 0:
            ISSUES.append("Home: old Global CRF teams block should have been removed")
        if page.locator("main").get_by_role("heading", name="Talk to Crystal").count() > 0:
            ISSUES.append("Home: Talk to Crystal block should have been removed")
        portrait = page.locator(".agent-portrait img")
        if portrait.count() < 1 or "crystal-flores-portrait" not in (portrait.first.get_attribute("src") or ""):
            ISSUES.append("Home: missing Crystal portrait in Meet your agent")
        logo = page.locator(".site-header .brand-logo")
        if logo.count() < 1:
            ISSUES.append("Home: header logo missing")
        else:
            src = logo.first.get_attribute("src") or logo.first.get_attribute("srcset") or ""
            if "rlc-logo-colored" not in src:
                ISSUES.append(f"Home: unexpected header logo src {src}")
        if page.locator(".site-header .brand-subtitle", has_text="Authorized Seller").count() < 1:
            ISSUES.append("Home: missing authorized-seller subtitle in the header")
        if "not the official RLC website" not in page.locator("footer").inner_text():
            ISSUES.append("Home: footer missing authorized-seller disclaimer")
        editor = page.locator("footer").get_by_role("link", name="Editor login")
        if editor.count() < 1:
            ISSUES.append("Home: footer missing Editor login link")
        else:
            href = editor.first.get_attribute("href") or ""
            if "/crf-amazing-group/admin" not in href:
                ISSUES.append(f"Home: Editor login href unexpected: {href}")
        page.screenshot(path=str(SHOTS / "home-desktop-fold.png"), full_page=False)
        page.locator(".hero-showcase").screenshot(path=str(SHOTS / "home-hero-desktop.png"))
        page.locator("footer").scroll_into_view_if_needed()
        page.wait_for_timeout(150)
        page.locator("footer").screenshot(path=str(SHOTS / "footer-desktop.png"))
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(150)
        rfo = page.locator(".handover-feature")
        count = rfo.count()
        print(f"Handover cards: {count}")
        if count != 1:
            ISSUES.append(f"Home: expected one sample handover card, got {count}")
        handover = page.locator("section.handover-block")
        htext = handover.inner_text()
        if "sample" not in htext.lower() or "Gateway Regency Studios" not in htext:
            ISSUES.append("Home: sample handover is missing the Sample badge or Gateway Regency Studios")
        note_ok = (
            "sample entry" in htext.lower()
            or "replace with your first handover" in htext.lower()
            or "replace this entry with your first confirmed handover" in htext.lower()
        )
        if not note_ok:
            ISSUES.append("Home: sample handover missing the replace-with-your-first note")
        if "AmiSa" in htext or "Aurora Escalades" in htext or "Trion" in htext:
            ISSUES.append("Home: auto-filled project names still appear in Handovers")
        if "invented" in htext.lower() or "as published" in htext.lower() or "[to complete]" in htext.lower():
            ISSUES.append("Home: internal wording still in handover section")
        if handover.get_by_role("link", name="Ask about your turnover").count() < 1:
            ISSUES.append("Home: handover missing Ask about your turnover")
        if handover.get_by_role("link", name="Viber").count() > 0 or handover.get_by_role("link", name="WhatsApp").count() > 0:
            ISSUES.append("Home: handover should not use Viber/WhatsApp CTAs")
        forbidden = ["irene jen", "domingo schiller"]
        body_l = page.inner_text("body").lower()
        if any(tok in body_l for tok in forbidden):
            ISSUES.append("Home: buyer name from the easel photo is visible in the page text")
        # News teaser + nav
        if page.locator("nav[aria-label='Primary'] a", has_text="News").count() < 1:
            ISSUES.append("Home: missing News & Events nav item")
        if page.locator("nav[aria-label='Primary'] a", has_text="Find your project").count() < 1:
            ISSUES.append("Home: missing Find your project nav item")
        if page.get_by_role("heading", name="News & Events").count() < 1:
            ISSUES.append("Home: missing News & Events teaser")
        if page.get_by_role("link", name="Singapore Exclusive Property Preview").count() < 1:
            ISSUES.append("Home: news teaser missing the Singapore preview article")
        if "ofw" in page.inner_text("body").lower():
            ISSUES.append("Home: contains the word OFW")
        check_contacts(page, "Home")
        collect_a11y_issues(page, "Home desktop")
        shot(page, "home-desktop.png")

        # Projects + exhaustive filters
        page.goto(f"{BASE}/projects", wait_until="networkidle")
        expect(page.get_by_role("heading", name="Projects")).to_be_visible()
        if not check_filters(page, "desktop"):
            pass
        # Filtered screenshot: Pasig City + Condominiums
        page.get_by_role("navigation", name="Filter by location").get_by_role("link", name="Pasig City").click()
        page.wait_for_timeout(200)
        page.get_by_role("navigation", name="Filter by type").get_by_role("link", name="Condominiums").click()
        page.wait_for_timeout(200)
        shot(page, "projects-filtered-desktop.png")
        page.get_by_role("navigation", name="Filter by location").get_by_role("link", name="All locations").click()
        page.get_by_role("navigation", name="Filter by type").get_by_role("link", name="All types").click()
        page.wait_for_timeout(200)
        shot(page, "projects-desktop.png")

        # Project page (rich + decluttered contact)
        page.goto(f"{BASE}/projects/aurora-escalades", wait_until="networkidle")
        expect(page.get_by_role("heading", name="Aurora Escalades", exact=True)).to_be_visible()
        expect(page.get_by_role("heading", name="Gallery")).to_be_visible()
        if page.get_by_role("link", name="Inquire on WhatsApp").count() > 0:
            ISSUES.append("Project: large Inquire on WhatsApp button should have been removed")
        expect(page.get_by_role("link", name="Ask about this project")).to_be_visible()
        expect(page.locator("#inquire")).to_be_visible()
        expect(page.get_by_role("heading", name="Why invest here")).to_be_visible()
        expect(page.get_by_role("heading", name="Location")).to_be_visible()
        if page.locator("iframe[title='Map of Aurora Escalades']").count() < 1:
            ISSUES.append("Project: missing map embed")
        if page.get_by_role("link", name="Open in Google Maps").count() < 1:
            ISSUES.append("Project: missing Open in Google Maps link")
        if "Prices are estimates for reference only" not in page.inner_text("article"):
            ISSUES.append("Project: missing price disclaimer")
        check_contacts(page, "Project")
        selected = page.locator("#project-lead-form-project").input_value()
        if selected != "Aurora Escalades":
            ISSUES.append(f"Project form preselect expected Aurora Escalades, got {selected!r}")
        else:
            print("project form preselect ok")
        loc = page.locator("#project-lead-form-project-location").input_value()
        if not loc:
            ISSUES.append("Project form: project_location is empty")
        msg = page.locator("#project-lead-form-message").input_value()
        if "Aurora Escalades" not in msg:
            ISSUES.append(f"Project form message not prefilled: {msg!r}")
        shot(page, "project-aurora-escalades-desktop.png")

        page.goto(f"{BASE}/projects/sync", wait_until="networkidle")
        expect(page.get_by_role("heading", name="SYNC", exact=True)).to_be_visible()
        expect(page.get_by_role("heading", name="Amenities")).to_be_visible()
        amenity_icons = page.locator(".amenity-list .amenity-icon")
        if amenity_icons.count() < 1:
            ISSUES.append("Project: amenities missing icons")
        page.locator("#amenities-title").scroll_into_view_if_needed()
        page.locator(".amenity-list").screenshot(path=str(SHOTS / "project-sync-amenities-desktop.png"))
        shot(page, "project-sync-desktop.png")
        fab = page.locator(".inquire-fab")
        if fab.count() < 1:
            ISSUES.append("Project desktop: missing Inquire this project floating button")

        # Finder
        page.goto(f"{BASE}/finder", wait_until="networkidle")
        expect(page.get_by_role("heading", name="Find your project")).to_be_visible()
        if "ofw" in page.inner_text("body").lower():
            ISSUES.append("Finder: contains the word OFW")
        expect(page.get_by_text("Where are you based now?", exact=False)).to_be_visible()
        expect(page.get_by_text("Philippines", exact=True).first).to_be_visible()
        def finder_step_visible(n):
            step = page.locator(f'.finder-step[data-step="{n}"]')
            if step.count() < 1 or not step.first.is_visible():
                ISSUES.append(f"Finder: step {n} is not visible")
                return False
            return True

        def click_next():
            nxt = page.get_by_role("button", name="Next")
            if nxt.count() < 1 or not nxt.first.is_visible():
                ISSUES.append("Finder: Next button missing or hidden before the last step")
                return
            nxt.click()
            page.wait_for_timeout(80)

        page.locator('input[name="base"][value="Philippines"]').check()
        click_next()
        finder_step_visible(2)
        # Back from step 2 should return to step 1
        page.get_by_role("button", name="Back").click()
        page.wait_for_timeout(80)
        finder_step_visible(1)
        click_next()
        page.locator('input[name="purpose"][value="live"]').check()
        click_next()
        finder_step_visible(3)
        page.locator('input[name="region"][value="metro-manila"]').check()
        click_next()
        finder_step_visible(4)
        page.locator('input[name="type"][value="condo"]').check()
        click_next()
        finder_step_visible(5)
        page.locator('input[name="budget"][value="5to10"]').check()
        click_next()
        finder_step_visible(6)
        page.locator('input[name="timing"][value="preok"]').check()
        click_next()
        finder_step_visible(7)
        if page.get_by_role("button", name="Next").count() and page.get_by_role("button", name="Next").first.is_visible():
            ISSUES.append("Finder: last step should not show a Next button")
        see = page.get_by_role("button", name="See matching projects")
        if see.count() < 1 or not see.first.is_visible():
            ISSUES.append("Finder: last step missing See matching projects")
        page.locator('input[name="priority"][value="malls"]').check()
        see.click()
        page.wait_for_timeout(400)
        results = page.locator("#finder-results-wrap")
        if results.count() < 1 or results.is_hidden() or page.locator(".finder-card").count() < 1:
            ISSUES.append("Finder: no result cards after completing the quiz")
        else:
            if results.get_by_role("link", name="View details").count() < 1:
                ISSUES.append("Finder: results missing View details")
            inquire = results.get_by_role("link", name="Inquire this project")
            if inquire.count() < 1:
                ISSUES.append("Finder: results missing Inquire this project")
            else:
                href = inquire.first.get_attribute("href") or ""
                if "#inquire" not in href:
                    ISSUES.append(f"Finder: inquire link should target #inquire, got {href}")
            top = page.evaluate("() => document.getElementById('finder-results-wrap')?.getBoundingClientRect().top")
            if top is not None and top > 240:
                ISSUES.append(f"Finder: results did not scroll into view (top={top})")
        expect(page.get_by_role("heading", name="Buying guide")).to_be_visible()
        expect(page.get_by_role("heading", name="If you’re buying from abroad")).to_be_visible()
        shot(page, "finder-desktop.png")
        if page.locator("#finder-results-wrap").count():
            page.locator("#finder-results-wrap").screenshot(path=str(SHOTS / "finder-results-desktop.png"))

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
        page.wait_for_timeout(200)
        unit_field = page.locator("#lead-form-unit-field")
        if unit_field.count() < 1 or unit_field.is_hidden():
            ISSUES.append("Contact: unit type field should appear after a project is chosen")
        else:
            page.select_option("#lead-form-unit", "Not sure yet")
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
        page.fill("#careers-form-message", "I have been helping buyers from the UAE.")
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
        fab = m.get_by_role("link", name="Message Global CRF on Messenger")
        expect(fab).to_be_visible()
        href = fab.get_attribute("href") or ""
        if "m.me/61584395771310" not in href:
            ISSUES.append(f"Mobile: Messenger href unexpected: {href}")
        if m.locator(".header-actions").is_visible():
            ISSUES.append("Mobile: header-actions still visible (should hide under 720px)")
        collect_a11y_issues(m, "Home mobile")
        m.evaluate("() => window.scrollTo(0, 0)")
        m.wait_for_timeout(150)
        shot(m, "home-mobile.png")
        m.screenshot(path=str(SHOTS / "home-mobile-fold.png"), full_page=False)
        if m.locator(".hero-showcase").count():
            m.locator(".hero-showcase").screenshot(path=str(SHOTS / "home-hero-mobile.png"))
        handover = m.locator(".handover-feature")
        if handover.count() > 0:
            handover.first.scroll_into_view_if_needed()
            m.wait_for_timeout(200)
            m.locator(".handover-block").screenshot(path=str(SHOTS / "home-handover-mobile.png"))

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
        check_filters(m, "mobile")
        m.get_by_role("navigation", name="Filter by location").get_by_role("link", name="Pasig City").click()
        m.wait_for_timeout(200)
        m.get_by_role("navigation", name="Filter by type").get_by_role("link", name="Condominiums").click()
        m.wait_for_timeout(200)
        shot(m, "projects-filtered-mobile.png")
        shot(m, "projects-mobile.png")
        m.goto(f"{BASE}/projects/aurora-escalades", wait_until="networkidle")
        shot(m, "project-aurora-escalades-mobile.png")
        m.goto(f"{BASE}/projects/sync", wait_until="networkidle")
        inquire_fab = m.locator(".inquire-fab")
        messenger = m.get_by_role("link", name="Message Global CRF on Messenger")
        expect(inquire_fab).to_be_visible()
        expect(messenger).to_be_visible()
        fab_box = inquire_fab.bounding_box()
        msg_box = messenger.bounding_box()
        if fab_box and msg_box:
            overlap = not (
                fab_box["x"] + fab_box["width"] <= msg_box["x"]
                or msg_box["x"] + msg_box["width"] <= fab_box["x"]
                or fab_box["y"] + fab_box["height"] <= msg_box["y"]
                or msg_box["y"] + msg_box["height"] <= fab_box["y"]
            )
            if overlap:
                ISSUES.append("Mobile project: Inquire FAB overlaps Messenger FAB")
        m.screenshot(path=str(SHOTS / "project-sync-mobile-fab.png"), full_page=False)
        unit_link = m.locator(".inquire-unit").first
        if unit_link.count() > 0:
            unit_name = unit_link.get_attribute("data-unit") or ""
            unit_link.scroll_into_view_if_needed()
            unit_link.click()
            try:
                m.wait_for_function(
                    "() => { const el = document.getElementById('inquire'); return el && el.getBoundingClientRect().top < 220; }",
                    timeout=8000,
                )
            except Exception:
                form_top = m.evaluate("() => document.getElementById('inquire')?.getBoundingClientRect().top")
                ISSUES.append(f"Mobile project: did not smooth-scroll to #inquire (top={form_top})")
            chosen = m.locator("#project-lead-form-unit").input_value()
            if unit_name and chosen != unit_name:
                ISSUES.append(f"Mobile project: unit prefill expected {unit_name!r}, got {chosen!r}")
        else:
            inquire_fab.click()
            try:
                m.wait_for_function(
                    "() => { const el = document.getElementById('inquire'); return el && el.getBoundingClientRect().top < 220; }",
                    timeout=8000,
                )
            except Exception:
                form_top = m.evaluate("() => document.getElementById('inquire')?.getBoundingClientRect().top")
                ISSUES.append(f"Mobile project: did not scroll to #inquire via FAB (top={form_top})")
        prefill = m.locator("#project-lead-form-message").input_value()
        if "SYNC" not in prefill:
            ISSUES.append(f"Mobile project: inquiry message not prefilled with SYNC: {prefill!r}")
        loc = m.locator("#project-lead-form-project-location").input_value()
        if not loc:
            ISSUES.append("Mobile project: project_location empty")
        shot(m, "project-sync-mobile.png")
        m.locator("#inquire").screenshot(path=str(SHOTS / "project-sync-mobile-form.png"))
        m.goto(f"{BASE}/finder", wait_until="networkidle")
        expect(m.get_by_role("heading", name="Find your project")).to_be_visible()
        m.locator('input[name="base"][value="Philippines"]').check()
        m.get_by_role("button", name="Next").click()
        m.locator('input[name="purpose"][value="live"]').check()
        m.get_by_role("button", name="Next").click()
        m.locator('input[name="region"][value="metro-manila"]').check()
        m.get_by_role("button", name="Next").click()
        m.locator('input[name="type"][value="condo"]').check()
        m.get_by_role("button", name="Next").click()
        m.locator('input[name="budget"][value="5to10"]').check()
        m.get_by_role("button", name="Next").click()
        m.locator('input[name="timing"][value="preok"]').check()
        m.get_by_role("button", name="Next").click()
        if m.get_by_role("button", name="Next").count() and m.get_by_role("button", name="Next").first.is_visible():
            ISSUES.append("Finder mobile: last step should not show a Next button")
        m.locator('input[name="priority"][value="malls"]').check()
        m.get_by_role("button", name="See matching projects").click()
        m.wait_for_timeout(400)
        if m.locator(".finder-card").count() < 1:
            ISSUES.append("Finder mobile: no result cards after completing the quiz")
        if m.locator("#finder-results-wrap").get_by_role("link", name="View details").count() < 1:
            ISSUES.append("Finder mobile: results missing View details")
        if m.locator("#finder-results-wrap").get_by_role("link", name="Inquire this project").count() < 1:
            ISSUES.append("Finder mobile: results missing Inquire this project")
        shot(m, "finder-mobile.png")
        if m.locator("#finder-results-wrap").count():
            m.locator("#finder-results-wrap").scroll_into_view_if_needed()
            m.wait_for_timeout(150)
            m.locator("#finder-results-wrap").screenshot(path=str(SHOTS / "finder-results-mobile.png"))
        m.goto(f"{BASE}/", wait_until="networkidle")
        m.locator("footer").scroll_into_view_if_needed()
        m.wait_for_timeout(150)
        if m.locator("footer").get_by_role("link", name="Editor login").count() < 1:
            ISSUES.append("Mobile: footer missing Editor login")
        m.locator("footer").screenshot(path=str(SHOTS / "footer-mobile.png"))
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
