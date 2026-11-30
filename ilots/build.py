#!/usr/bin/env python3
"""Génère index.html (autonome, compatible Safari 12 / iPhone 8) à partir de source.html.
Prérequis : npm install (installe esbuild et qrcode-generator)."""
import base64, pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent
TMP = ROOT / ".build"
TMP.mkdir(exist_ok=True)
src = (ROOT / "source.html").read_text(encoding="utf-8")

def esbuild(args):
    exe = ROOT / "node_modules" / ".bin" / "esbuild"
    cmd = [str(exe)] if exe.exists() else ["npx", "--yes", "esbuild"]
    subprocess.run(cmd + args, check=True, cwd=ROOT)

# JavaScript
m = re.search(r'<script type="module" id="app-js">(.*?)</script>', src, re.S)
if not m:
    sys.exit("Script introuvable dans source.html")
(TMP / "app.js").write_text(m.group(1), encoding="utf-8")
esbuild([str(TMP / "app.js"), "--bundle", "--minify", "--format=iife", "--target=safari12", "--outfile=" + str(TMP / "app.min.js"), "--log-level=warning"])
js = (TMP / "app.min.js").read_text(encoding="utf-8").replace("</script", "<\\/script")

# CSS
c = re.search(r'<style id="css">(.*?)</style>', src, re.S)
(TMP / "app.css").write_text(c.group(1), encoding="utf-8")
esbuild([str(TMP / "app.css"), "--minify", "--target=safari12", "--outfile=" + str(TMP / "app.min.css"), "--log-level=warning"])
css = (TMP / "app.min.css").read_text(encoding="utf-8")

out = src[:c.start()] + "<style>" + css + "</style>" + src[c.end():m.start()] + "<script>" + js + "</script>" + src[m.end():]

# Icône d'écran d'accueil (iPhone)
icon = ROOT / "icon-180.png"
if icon.exists():
    b64 = base64.b64encode(icon.read_bytes()).decode()
    out = out.replace("<!--APPLE_ICON-->", '<link rel="apple-touch-icon" href="data:image/png;base64,' + b64 + '">')

(ROOT / "index.html").write_text(out, encoding="utf-8")
print("index.html généré (%d Ko)" % (len(out.encode()) // 1024))
