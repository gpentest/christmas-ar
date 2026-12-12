"""Régénère assets/icons/costume-*.jpg à partir du vrai rendu 3D. Usage : python tests/vignettes.py [url] [dossier d'aperçus]"""
import asyncio, base64, os, sys
from navigateur import Chrome
url = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000/"; apercu = sys.argv[2] if len(sys.argv) > 2 else None
ici = os.path.join(os.path.dirname(__file__), "..", "assets", "icons")
async def main():
    async with Chrome(url + "?demo=1", size=(1280, 720)) as c:
        await c.until("window.appStarted===true", 60); A = "christmasAR"
        await c.js(f"{A}.set('quality','high');{A}.set('fx',false);{A}.demo.setMode('neutral');{A}.layoutDemo=()=>{{}};{A}.demo.offset.set(0,-.3);{A}.demo.size=2.5;{A}.demo.follow={{x:-.12,y:.05}}")
        for k, m in (("santa", "smile"), ("mrs", "smile"), ("grumpy", "grimace"), ("custom", "smile")):
            await c.js(f"{A}.set('costume','{k}');{A}.demo.setMode('{m}')"); await asyncio.sleep(7)
            for nom, px, dossier in ((f"costume-{k}.jpg", 160, ici), (f"{k}.jpg", 1100, apercu)):
                if not dossier: continue
                d = await c.js(f"(()=>{{const s={A}.scene.capture(1100),o=document.createElement('canvas');o.width=o.height={px};const x=o.getContext('2d');x.translate({px},0);x.scale(-1,1);const w=s.height*{.72 if px<200 else 1},y=s.height*{.06 if px<200 else 0};x.drawImage(s,(s.width-w)/2,y,w,w,0,0,{px},{px});return o.toDataURL('image/jpeg',.86)}})()")
                open(os.path.join(dossier, nom), "wb").write(base64.b64decode(d.split(",")[1]))
        print("\n".join(l for l in c.logs if "costume-" not in l) or "vignettes créées")
asyncio.run(main())
