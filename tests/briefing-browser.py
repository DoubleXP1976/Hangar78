"""Run against the static app served on port 3000. Requires Playwright and Chromium."""
import os
APP_URL=os.environ.get("H78_TEST_URL","http://localhost:3000/")
from playwright.sync_api import sync_playwright

with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
    for width in (320, 390, 1280):
        page = browser.new_page(viewport={"width": width, "height": 840})
        errors, external = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        def route(request):
            if request.request.url.startswith(APP_URL):
                request.continue_()
            else:
                external.append(request.request.url)
                request.abort()
        page.route("**/*", route)
        page.goto(APP_URL)
        assert page.get_by_role("heading", name="Daily Pulse").is_visible()
        page.keyboard.press("Tab")
        assert page.locator(":focus").count()
        for name in ["Weekly Debrief","Posts","Earn","Stats · snapshots & traffic","Daily Pulse"]:
            page.get_by_role("button",name=name,exact=True).click()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), (width,name)
        page.get_by_role("button",name="Posts",exact=True).click()
        assert "150 first-day impressions versus 110" in page.locator("#postsSummary").inner_text()
        page.locator("#postsEnd").fill("2026-11-30")
        assert "averaged" not in page.locator("#postsSummary").inner_text()
        page.get_by_label("Publication date").fill("2026-11-30")
        page.get_by_label("Post name").fill("Mobile sample")
        page.get_by_label("Reactions",exact=True).fill("0")
        page.locator("[name=firstDay]").check()
        page.get_by_role("button",name="Save post").click()
        assert "Mobile sample · Text · impressions — · reactions 0" in page.locator("#postsHistory").inner_text()
        assert page.evaluate("localStorage.length")==0
        csv=page.locator("#postCsv")
        header=b"date,name,type,window,impressions,reactions,poll_votes\n"
        def upload_csv(data):
            csv.set_input_files({"name":"selected.csv","mimeType":"text/csv","buffer":header+data})
        upload_csv(b"2026-11-22,Imported sample,Poll,first_24h,0,,5")
        page.get_by_text("Imported 1 first-day records",exact=False).wait_for()
        before=page.locator("#postsHistory").inner_text()
        assert "Imported sample" in before
        upload_csv(b"2026-11-22,Ignore me,Poll,first_24h,0,,5\n2026-11-21,Invalid window,Poll,lifetime,100,,")
        page.get_by_text("Import failed.",exact=False).wait_for()
        assert page.locator("#postsHistory").inner_text()==before
        page.get_by_role("button",name="Daily Pulse",exact=True).click()
        assert page.locator("#briefPanel h2").all_text_contents()[:3]==["KPI scorecard","Why it matters","Test the packaging"]
        assert page.locator("#briefPanel h2").last.bounding_box()["y"] < page.locator("#briefPanel figure").bounding_box()["y"]
        page.get_by_text("Reach CSV and video retention",exact=True).click()
        page.get_by_role("button",name="Load retention curve").click()
        page.get_by_role("img",name="Audience watch ratio by elapsed video fraction").wait_for()
        assert "At 10% elapsed" in page.locator("#curveOutput").inner_text()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        drill=page.get_by_role("button",name="Compare traffic and videos")
        drill.focus()
        page.keyboard.press("Enter")
        page.locator("#drillResult").get_by_text("Weathering guide",exact=False).first.wait_for()
        assert "YouTube search" in page.locator("#drillResult").inner_text()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.get_by_text("Sources / How we know",exact=True).click()
        assert page.get_by_role("link",name="Metric definitions and video-attributed subscribers").is_visible()
        assert external==[]
        page.get_by_role("button",name="Connect read-only channel").click()
        page.get_by_role("button",name="Retry Google connection").wait_for()
        assert page.get_by_text("Google sign-in could not load.",exact=False).is_visible()
        assert not errors,errors
        page.close()
    page = browser.new_page(viewport={"width":320,"height":840})
    page.goto(APP_URL)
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
    page.evaluate("""() => {
      const query=gapi.client.youtubeAnalytics.reports.query;
      gapi.client.youtubeAnalytics.reports.query=async q=>{
        if(q.dimensions==="elapsedVideoTimeRatio"){
          if(q.filters!=="video==abcdefghijk"||q.metrics!=="audienceWatchRatio")throw Error("Invalid retention query");
          if(q.startDate==="2026-12-04")throw Error("Suppressed prior");
          return {result:{columnHeaders:[{name:"elapsedVideoTimeRatio"},{name:"audienceWatchRatio"}],rows:[[0.1,0.71],[0.2,0.62]]}};
        }
        if(q.dimensions==="insightTrafficSourceType")throw Error("Synthetic unavailable");
        if(q.dimensions==="video,creatorContentType"){
          if(window.pauseItem)await new Promise(done=>{window.finishItem=done});
          return {result:{columnHeaders:["video","creatorContentType","views","estimatedMinutesWatched","subscribersGained"].map(name=>({name})),rows:[["abcdefghijk","VIDEO_ON_DEMAND",11,22,0]]}};
        }
        return query(q);
      };
    }""")
    page.get_by_text("Reach CSV and video retention",exact=True).click()
    raw=("date,channel_id,video_id,video_thumbnail_impressions,ctr_percent\n2026-12-11,UC"+"a"*22+",abcdefghijk,200,5.5%").encode()
    page.get_by_label("Reach CSV",exact=True).set_input_files({"name":"reach.csv","mimeType":"text/csv","buffer":raw})
    page.get_by_text("1 verified-format rows loaded locally.").wait_for()
    assert "5.5%" in page.locator("table.evidence").inner_text()
    page.get_by_role("button",name="Load retention curve").click()
    page.get_by_text("At 10% elapsed: 71% versus —.",exact=False).wait_for()
    page.get_by_role("button",name="Compare traffic and videos").click()
    page.get_by_text("Traffic report unavailable",exact=False).wait_for()
    page.locator("#drillResult").get_by_text("abcdefghijk",exact=False).first.wait_for()
    page.get_by_role("button",name="Weekly Debrief").click()
    page.evaluate("window.pauseItem=true")
    page.get_by_role("button",name="Compare traffic and videos").click()
    page.wait_for_function("typeof window.finishItem==='function'")
    page.get_by_role("button",name="Daily Pulse",exact=True).click()
    page.evaluate("window.finishItem()")
    assert page.locator("#drillResult").inner_text()==""
    page.get_by_role("button",name="Stats · snapshots & traffic").click()
    page.get_by_role("button",name="Custom Range",exact=False).click()
    assert page.locator("#customStartDate").is_visible()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.get_by_role("button",name="Earn",exact=True).click()
    for name,value in dict(date="2026-11-01",hours="12.5",shorts="55",subs="42").items():
        page.locator(f"#earnForm [name={name}]").fill(value)
    page.get_by_role("button",name="Save dated entry").click()
    assert "12.5 qualified hours" in page.locator("#earnHistory").inner_text()
    page.get_by_role("button",name="Posts",exact=True).click()
    assert "No posts recorded" in page.locator("#postsHistory").inner_text()
    page.get_by_label("Publication date").fill("2026-11-11")
    page.get_by_label("Post name").fill("Channel A synthetic")
    page.get_by_label("Post type").select_option("Poll")
    page.get_by_label("Poll votes").fill("0")
    page.locator("[name=firstDay]").check()
    page.get_by_role("button",name="Save post").click()
    with page.expect_download() as event:
        page.get_by_role("button",name="Backup",exact=False).click()
    import json
    with open(event.value.path()) as file:
        backup=json.load(file)
    assert backup["reach"][0]["pct"]==5.5
    assert backup["earn"][0]["hours"]==12.5 and "access_token" not in backup
    page.get_by_role("button",name="Sign Out").click()
    assert page.get_by_text("Synthetic demo",exact=True).is_visible()
    assert page.locator("#earnHistory").inner_text()==""
    assert backup["posts"]==[dict(date="2026-11-11",name="Channel A synthetic",kind="Poll",impressions=None,reactions=None,votes=0)]
    page.evaluate("""() => {
      gapi.client.youtube.channels.list=async()=>({result:{items:[{id:'UC'+'b'.repeat(22),snippet:{title:'Channel B'},statistics:{},contentDetails:{}}]}});
    }""")
    page.get_by_role("button",name="Sign in with Google").click()
    page.get_by_text("Connected channel",exact=True).wait_for()
    page.get_by_role("button",name="Posts",exact=True).click()
    assert "No posts recorded" in page.locator("#postsHistory").inner_text()
    page.locator("#restoreInput").set_input_files(str(event.value.path()))
    page.wait_for_function("document.getElementById('fetchStatus').textContent.includes('Restore rejected')")
    assert "Channel A synthetic" not in page.locator("#postsHistory").inner_text()
    page.get_by_role("button",name="Sign Out").click()
    page.evaluate("""() => {
      gapi.client.youtube.channels.list=async()=>({result:{items:[{id:'UC'+'a'.repeat(22),snippet:{title:'Channel A'},statistics:{},contentDetails:{}}]}});
    }""")
    page.get_by_role("button",name="Sign in with Google").click()
    page.get_by_text("Connected channel",exact=True).wait_for()
    page.get_by_role("button",name="Posts",exact=True).click()
    assert "Channel A synthetic" in page.locator("#postsHistory").inner_text()
    page.once("dialog", lambda dialog: dialog.accept())
    page.locator("#restoreInput").set_input_files(str(event.value.path()))
    page.wait_for_function("document.getElementById('fetchStatus').textContent.includes('Restored')")
    assert "votes 0" in page.locator("#postsHistory").inner_text()
    browser.close()
print("Chromium fixture navigation, mobile widths, focus and blocked Google passed")
