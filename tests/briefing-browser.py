"""Run against the static app served on port 3000. Requires Playwright and Chromium."""
from playwright.sync_api import sync_playwright

with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
    for width in (320, 390, 1280):
        page = browser.new_page(viewport={"width": width, "height": 840})
        errors, external = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        def route(request):
            if request.request.url.startswith("http://localhost:3000/"):
                request.continue_()
            else:
                external.append(request.request.url)
                request.abort()
        page.route("**/*", route)
        page.goto("http://localhost:3000/")
        assert page.get_by_role("heading", name="Daily Pulse").is_visible()
        page.keyboard.press("Tab")
        assert page.locator(":focus").count()
        for name in ["Weekly Debrief","Earn","Snapshots & traffic","Daily Pulse"]:
            page.get_by_role("button",name=name,exact=True).click()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), (width,name)
        assert external==[]
        page.get_by_role("button",name="Connect read-only channel").click()
        page.get_by_role("button",name="Retry Google connection").wait_for()
        assert page.get_by_text("Google sign-in could not load.",exact=False).is_visible()
        assert not errors,errors
        page.close()
    page = browser.new_page(viewport={"width":320,"height":840})
    page.goto("http://localhost:3000/")
    page.evaluate("""() => {
      window.google={accounts:{oauth2:{initTokenClient:opts=>({requestAccessToken:()=>opts.callback({access_token:'fixture'})}),revoke(){}}}};
      const fixture=Briefing.fixture();
      window.requests=[];
      window.gapi={load:(name,cb)=>cb(),client:{init:async()=>{},load:async()=>{},setToken(){},
        youtube:{channels:{list:async()=>({result:{items:[{id:'UC'+'a'.repeat(22),snippet:{title:'Synthetic account'},statistics:{subscriberCount:'2'},contentDetails:{}}]}})}},
        youtubeAnalytics:{reports:{query:async q=>{
          requests.push(q);
          const data=q.dimensions==='day'?fixture.days.map(d=>({day:d.date,views:d.views,estimatedMinutesWatched:d.watchTimeHours*60})):fixture.rows;
          const keys=Object.keys(data[0]);
          return {result:{columnHeaders:keys.map(name=>({name})),rows:data.map(d=>keys.map(k=>d[k]))}};
        }}}}};
    }""")
    page.get_by_role("button",name="Connect read-only channel").click()
    page.get_by_role("button",name="Sign in with Google").click()
    page.get_by_text("Connected channel",exact=True).wait_for()
    page.get_by_text("Reported through",exact=False).wait_for()
    assert page.evaluate("requests.map(q=>q.dimensions)")==["day","day,creatorContentType"]
    page.get_by_role("button",name="Snapshots & traffic").click()
    page.get_by_role("button",name="Custom Range",exact=False).click()
    assert page.locator("#customStartDate").is_visible()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.get_by_role("button",name="Earn",exact=True).click()
    for name,value in dict(date="2026-11-01",hours="12.5",shorts="55",subs="42").items():
        page.locator(f"#earnForm [name={name}]").fill(value)
    page.get_by_role("button",name="Save dated entry").click()
    assert "12.5 qualified hours" in page.locator("#earnHistory").inner_text()
    with page.expect_download() as event:
        page.get_by_role("button",name="Backup",exact=False).click()
    import json
    with open(event.value.path()) as file:
        backup=json.load(file)
    assert backup["earn"][0]["hours"]==12.5 and "access_token" not in backup
    page.get_by_role("button",name="Sign Out").click()
    assert page.get_by_text("Synthetic demo",exact=True).is_visible()
    assert page.locator("#earnHistory").inner_text()==""
    browser.close()
print("Chromium fixture navigation, mobile widths, focus and blocked Google passed")
