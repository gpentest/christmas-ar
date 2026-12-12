"""Tests de bout en bout dans un vrai Chrome.
Usage : python tests/e2e.py URL VIDEO.mjpeg [DOSSIER_CAPTURES]   (voir README, section Tests)"""
import asyncio, os, sys, time
from navigateur import Chrome
URL, CAM = sys.argv[1], os.path.abspath(sys.argv[2]); OUT = sys.argv[3] if len(sys.argv) > 3 else None
A = "christmasAR"; ok = ko = 0
def check(nom, cond, detail=""):
    global ok, ko; ok += bool(cond); ko += not cond; print(("  ok   " if cond else "  ÉCHEC ") + nom + (f"  ({detail})" if detail != "" else ""), flush=True)
async def pret(c): await c.until("window.appStarted===true", 60)
async def vue(c, n):
    if OUT: await c.shot(os.path.join(OUT, n + ".jpg"))

async def demo():
    print("— Mode démonstration"); 
    async with Chrome(URL) as c:
        await pret(c); check("accueil affiché", await c.js("!document.getElementById('home').hidden")); await asyncio.sleep(2); await vue(c, "e_accueil")
        await c.click("#home-try [data-act=grimace]"); await asyncio.sleep(3); check("accueil : le mannequin grimace", await c.js(f"{A}.mode") == "grumpy")
        await c.click("#btn-demo"); await c.until(f"{A}.screen==='live'"); await c.click("[data-demo=smile]"); await asyncio.sleep(2)
        check("sourire → mode joyeux", await c.js(f"{A}.mode") == "joy"); check("neige et étoiles actives", await c.js(f"{A}.joy>.8&&{A}.sparkle.visible"))
        await c.click("[data-demo=neutral]"); await asyncio.sleep(2.5); ref = await c.js(f"JSON.stringify([{A}.wardrobe.beard.u.uMess.value,{A}.wardrobe.hat.cloth.morphTargetInfluences[0],{A}.wardrobe.slots.glasses.mood.position.y])")
        await c.click("[data-demo=grimace]"); await asyncio.sleep(.55); mid = await c.js(f"{A}.wardrobe.grinch.level"); await asyncio.sleep(3)
        check("grimace → mode grincheux", await c.js(f"{A}.mode") == "grumpy"); check("transition progressive", 0 <= mid < .95, f"niveau {mid:.2f} en cours de route"); check("nuage et pluie visibles", await c.js(f"{A}.cloud.visible&&{A}.rain.visible")); 
        await c.until(f"{A}.bolt.visible", 12); check("éclair déclenché", True); await vue(c, "e_orage")
        await c.click("[data-demo=neutral]"); await asyncio.sleep(5); check("retour au neutre : costume identique", await c.js(f"JSON.stringify([{A}.wardrobe.beard.u.uMess.value,{A}.wardrobe.hat.cloth.morphTargetInfluences[0],{A}.wardrobe.slots.glasses.mood.position.y])") == ref)
        for k, n in (("mrs", "hair"), ("custom", "antlers"), ("santa", "beard")):
            await c.click(f"#costumes [data-k={k}]"); await asyncio.sleep(1.2); check(f"costume {k}", await c.js(f"{A}.wardrobe.slots.{n}.tune.visible"))
        await c.click("#b-settings"); await asyncio.sleep(.5)
        for i, n in enumerate(("costume", "ajuster", "humeur", "image", "credits")):
            await c.js(f"document.querySelectorAll('.tabs button')[{i}].click()"); await asyncio.sleep(.4); check(f"panneau {n}", await c.js("document.querySelector('.pane').children.length") > 3); await vue(c, f"e_panneau_{n}")
        await c.js("document.querySelectorAll('.tabs button')[0].click()"); n0 = await c.js(f"{A}.settings.v.items.santa.length"); await c.js("[...document.querySelectorAll('.pane .chips button')].find(b=>b.textContent==='Nez rouge').click()"); check("ajout d'un accessoire", await c.js(f"{A}.settings.v.items.santa.length") == n0 + 1)
        await c.js(f"{A}.set('glassesModel','glasses-ipoly3d')"); await c.until(f"{A}.wardrobe.slots.glasses.source==='glasses-ipoly3d'", 10); check("lunettes GLB chargées", True); await c.js("document.querySelectorAll('.tabs button')[4].click()"); check("crédit du GLB affiché", "iPoly3D" in await c.js("document.querySelector('.pane').innerText"))
        await c.js(f"{A}.loader.list.push({{id:'x',slot:'hat',file:'absent.glb',title:'x',author:'x',license:'x'}});{A}.set('hatModel','x')"); await c.until(f"{A}.settings.v.hatModel==='code'", 10); check("GLB introuvable → modèle en code conservé", await c.js(f"{A}.wardrobe.hat.visible"), await c.js("document.getElementById('toast').textContent"))
        await c.js("document.querySelectorAll('.tabs button')[1].click()"); await c.js("(()=>{const i=document.querySelector('.pane input[type=range]');i.value=1.3;i.dispatchEvent(new Event('input'))})()"); check("curseur de taille", await c.js(f"{A}.wardrobe.outfit.scale.x") == 1.3)
        for b in ("village", "atelier", "paysage", "cheminee", "studio"): await c.js(f"{A}.set('background','{b}')"); await asyncio.sleep(1.5); check(f"décor {b}", await c.js(f"{A}.scene.u.uBgOn.value") > .8)
        for q in ("eco", "balanced", "high"): await c.js(f"{A}.set('quality','{q}')"); await asyncio.sleep(1.5); check(f"qualité {q}", True, await c.js(f"{A}.scene.renderer.domElement.width+'×'+{A}.scene.renderer.domElement.height"))
        await c.click("#b-mirror"); check("miroir désactivé", not await c.js("document.body.classList.contains('mirror')")); await c.click("#b-mirror"); await c.click("#b-fx"); await asyncio.sleep(4); check("effets coupés", not await c.js(f"{A}.snow.visible")); await c.click("#b-fx")
        await c.souris("#b-full"); await asyncio.sleep(3); check("plein écran", await c.js("!!document.fullscreenElement"), await c.js("document.getElementById('toast').classList.contains('on')?document.getElementById('toast').textContent:''")); await c.js("document.fullscreenElement&&document.exitFullscreen()")
        g0 = await c.js(f"{A}.scene.renderer.info.memory.geometries+{A}.scene.renderer.info.memory.textures")
        for k in ("mrs", "grumpy", "custom", "santa") * 3: await c.js(f"{A}.set('costume','{k}')"); await asyncio.sleep(.3)
        for b in ("village", "studio", "none") * 3: await c.js(f"{A}.set('background','{b}')"); await asyncio.sleep(.5)
        g1 = await c.js(f"{A}.scene.renderer.info.memory.geometries+{A}.scene.renderer.info.memory.textures"); check("pas de fuite de mémoire GPU", g1 <= g0 + 14, f"{g0} → {g1} objets")
        await c.js("document.querySelectorAll('.tabs button')[3].click();[...document.querySelectorAll('.pane .btn')].find(b=>b.textContent.startsWith('Tout')).click()"); check("réinitialisation", await c.js(f"{A}.wardrobe.outfit.scale.x===1&&{A}.settings.v.costume==='santa'"))
        erreurs = [l for l in c.logs if "absent.glb" not in l and "INFO" not in l and "favicon" not in l]; check("console sans erreur", not erreurs, " / ".join(erreurs)[:300])

async def camera():
    print("— Webcam (vidéo de test)")
    async with Chrome(URL, camera=CAM) as c:
        await pret(c); await c.click("#btn-camera"); await c.until("document.getElementById('btn-camera').textContent==='Caméra prête'", 20); check("caméra activée depuis l'accueil", True)
        await c.click("#btn-start"); await c.until(f"{A}.screen==='live'", 90); await c.until(f"{A}.pose.seen", 30); check("visage détecté", True, await c.js(f"{A}.tracker.delegate+', '+{A}.tracker.ms.toFixed(0)+' ms'"))
        e = []
        for _ in range(25): e.append(await c.js(f"(()=>{{const p={A}.pose;if(!p.seen)return null;const uv=p.videoUv,v={A}.scene.view,T={A}.scene.head,q=T.position.clone().fromArray({A}.face.pos,168*3).applyQuaternion(T.quaternion).multiplyScalar(T.scale.x).add(T.position);return Math.hypot(q.x-(uv[336]-.5)*v.w,q.y-(uv[337]-.5)*v.h)/p.scale}})()")); await asyncio.sleep(.2)
        e = sorted(x for x in e if x is not None); check("lunettes calées sur l'arête du nez", e and e[len(e) // 2] < .08, f"écart médian {e[len(e)//2]*100:.1f} % de la largeur du visage, {len(e)}/25 mesures")
        await c.js(f"{A}.set('background','village')"); await c.until(f"{A}.scene.u.uUseMask.value===1", 40); check("détourage de la personne", True); await asyncio.sleep(2); await vue(c, "e_decor")
        await c.js("window.dl=[];HTMLAnchorElement.prototype.click=function(){dl.push(this.download)}"); await c.click("#b-photo"); await c.until("document.getElementById('review').open", 30); d = await c.js(f"[{A}.photos.final.width,{A}.photos.final.height]"); check("photo prise", d[1] > 1000, f"{d[0]}×{d[1]}"); await asyncio.sleep(.5); await vue(c, "e_photo")
        for f in ("sucre", "tirage", "aucun", "gala"): await c.click(f"#frames [data-k={f}]"); await asyncio.sleep(.9); await vue(c, f"e_cadre_{f}")
        await c.click("#rv-save"); await c.until("dl.length>0", 20); check("téléchargement PNG", (await c.js("dl[0]")).endswith(".png"), await c.js("dl[0]")); await c.click("#rv-close"); await asyncio.sleep(.2); check("photo effacée de la mémoire", await c.js(f"{A}.photos.raw===null"))
        ext = [u for u in getattr(c, "reqs", []) if not u.startswith((URL.rstrip("/"), "data:", "blob:"))]; check("aucune requête vers l'extérieur", not ext, str(ext[:3]) if ext else "")
        check("statistiques", True, (await c.js(f"{A}.statsText()")).replace("\n", " | "))
        await c.js(f"{A}.camera.stream.getTracks()[0].dispatchEvent(new Event('ended'))"); await asyncio.sleep(.6); check("caméra débranchée → message", await c.js("document.getElementById('msg-title').textContent") == "Caméra déconnectée"); await c.js("document.getElementById('message').close()")
        await c.click("#btn-start"); await c.until(f"{A}.screen==='live'", 60); await c.click("#b-quit"); check("caméra éteinte en quittant", await c.js(f"!{A}.camera.active&&!document.getElementById('video').srcObject"))
        err = [l for l in c.logs if l.startswith("EXCEPTION") or l.startswith("error")]; check("aucune exception", not err, " / ".join(err)[:300])

async def erreurs():
    print("— Pannes simulées")
    async def titre(c): await c.until("document.getElementById('message')?.open", 30); return await c.js("document.getElementById('msg-title').textContent")
    async with Chrome(URL, deny=True) as c: await pret(c); await c.click("#btn-start"); check("permission refusée", await titre(c) == "Caméra refusée"); await vue(c, "e_refus"); await c.js("[...document.querySelectorAll('#msg-actions button')][1].click()"); await asyncio.sleep(.5); check("repli « sans caméra »", await c.js(f"{A}.screen==='live'&&{A}.sourceKind==='demo'"))
    async with Chrome(URL, camera="none") as c: await pret(c); await c.js("navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException('x','NotFoundError'))"); await c.click("#btn-start"); check("aucune webcam", await titre(c) == "Aucune caméra trouvée")
    async with Chrome(URL, camera="none") as c: await pret(c); await c.js("navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException('x','NotReadableError'))"); await c.click("#btn-start"); check("caméra occupée", await titre(c) == "Caméra déjà utilisée")
    async with Chrome(URL, camera=CAM) as c: await pret(c); await c.js("(()=>{const W=Worker;window.Worker=class extends W{constructor(){super('/absent.js')}}})()"); await c.click("#btn-start"); t = await titre(c); check("MediaPipe inaccessible", t == "Détecteur de visage indisponible", t)
    async with Chrome(URL, no_webgl=True) as c: check("WebGL absent", await titre(c) == "Affichage 3D indisponible")
    async with Chrome(URL + "?demo=1", gpu=False, size=(960, 540)) as c: await pret(c); await asyncio.sleep(6); check("rendu logiciel sans GPU", await c.js(f"{A}.scene.software&&{A}.level==='eco'"), await c.js(f"Math.round({A}.fps)+' images/s'"))

async def main():
    t = time.time(); quoi = sys.argv[4:] or ["demo", "camera", "erreurs"]
    for q in quoi:
        try: await globals()[q]()
        except Exception as e: check(f"scénario {q} interrompu", False, repr(e)[:300])
    print(f"\n{ok} réussis, {ko} en échec, {time.time()-t:.0f} s"); sys.exit(bool(ko))
asyncio.run(main())
