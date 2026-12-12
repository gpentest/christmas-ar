"""Pilote minimal de Chrome (protocole DevTools) pour les tests. Dépendance : pip install websockets"""
import asyncio, base64, json, subprocess, tempfile, time, urllib.request, websockets

class Chrome:
    def __init__(self, url, camera=None, size=(1440, 810), deny=False, gpu=True, port=9333, no_webgl=False):
        self.url, self.camera, self.size, self.deny, self.gpu, self.port, self.no_webgl = url, camera, size, deny, gpu, port, no_webgl
        self.logs, self.n, self.wait = [], 0, {}
    async def __aenter__(self):
        self.tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        a = ["google-chrome", "--headless=new", f"--remote-debugging-port={self.port}", f"--user-data-dir={self.tmp.name}", "--no-first-run", "--mute-audio", f"--window-size={self.size[0]},{self.size[1]}", "--hide-scrollbars", "--autoplay-policy=no-user-gesture-required"]
        a += ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist"] if self.gpu else ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
        if self.no_webgl: a += ["--disable-3d-apis"]
        if self.camera != "none": a += ["--use-fake-device-for-media-stream"]
        if self.camera and self.camera != "none": a += [f"--use-file-for-fake-video-capture={self.camera}"]
        a += ["--deny-permission-prompts"] if self.deny else ["--use-fake-ui-for-media-stream"]
        self.p = subprocess.Popen(a + ["about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(60):
            try:
                t = [x for x in json.load(urllib.request.urlopen(f"http://127.0.0.1:{self.port}/json")) if x["type"] == "page"][0]; break
            except Exception: await asyncio.sleep(.25)
        self.ws = await websockets.connect(t["webSocketDebuggerUrl"], max_size=None); self.task = asyncio.create_task(self.read())
        for m in ("Runtime", "Page", "Log", "Network"): await self.cmd(m + ".enable")
        await self.cmd("Emulation.setDeviceMetricsOverride", width=self.size[0], height=self.size[1], deviceScaleFactor=1, mobile=False)
        await self.cmd("Page.navigate", url=self.url); return self
    async def read(self):
        async for raw in self.ws:
            m = json.loads(raw)
            if "id" in m: self.wait.pop(m["id"]).set_result(m)
            elif m["method"] == "Runtime.exceptionThrown": d = m["params"]["exceptionDetails"]; self.logs.append("EXCEPTION " + d["text"] + " " + d.get("exception", {}).get("description", ""))
            elif m["method"] == "Runtime.consoleAPICalled" and m["params"]["type"] in ("error", "warning"): self.logs.append(m["params"]["type"] + " " + " ".join(str(a.get("value", a.get("description", "")))[:900] for a in m["params"]["args"]))
            elif m["method"] == "Log.entryAdded" and m["params"]["entry"]["level"] == "error": self.logs.append("log " + m["params"]["entry"]["text"] + " " + m["params"]["entry"].get("url", ""))
            elif m["method"] == "Network.requestWillBeSent": self.reqs = getattr(self, "reqs", []) + [m["params"]["request"]["url"]]
    async def cmd(self, method, **p):
        self.n += 1; f = asyncio.get_running_loop().create_future(); self.wait[self.n] = f
        await self.ws.send(json.dumps({"id": self.n, "method": method, "params": p})); r = await asyncio.wait_for(f, 90)
        if "error" in r: raise RuntimeError(f"{method}: {r['error']}")
        return r["result"]
    async def js(self, code):
        r = await self.cmd("Runtime.evaluate", expression=code, awaitPromise=True, returnByValue=True, userGesture=True)
        if "exceptionDetails" in r: raise RuntimeError(r["exceptionDetails"].get("exception", {}).get("description", str(r)))
        return r["result"].get("value")
    async def until(self, code, t=40):
        e = time.time() + t
        while time.time() < e:
            if await self.js(code): return True
            await asyncio.sleep(.15)
        raise TimeoutError(code)
    async def click(self, sel): return await self.js(f"document.querySelector({json.dumps(sel)}).click()")
    async def souris(self, sel):
        x, y = await self.js(f"(()=>{{const b=document.querySelector({json.dumps(sel)}).getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]}})()")
        for t in ("mousePressed", "mouseReleased"): await self.cmd("Input.dispatchMouseEvent", type=t, x=x, y=y, button="left", clickCount=1)
    async def shot(self, path, clip=None):
        r = await self.cmd("Page.captureScreenshot", format="jpeg", quality=88, **({"clip": {**clip, "scale": 1}} if clip else {})); open(path, "wb").write(base64.b64decode(r["data"]))
    async def __aexit__(self, *a):
        self.task.cancel(); await self.ws.close(); self.p.terminate()
        try: self.p.wait(5)
        except Exception: self.p.kill()
        self.tmp.cleanup()
