#!/usr/bin/env python3
# 生成单文件内联版 index.standalone.html —— 从 index.html 自动内联 css 与所有 js 脚本
# 适用于 file:// 直接打开 / 预览面板 / 单文件分享
import os, re

ROOT = "/Users/kittycai/WorkBuddy/2026-08-31-10-00-47/chinese-reader-pwa"

def read(p):
    with open(os.path.join(ROOT, p), encoding="utf-8") as f:
        return f.read()

html = read("index.html")

# 内联 CSS: <link rel="stylesheet" href="css/style.css" /> -> <style>...</style>
def inline_css(m):
    href = m.group(1)
    css = read(href)
    return f"<style>{css}</style>"

html = re.sub(r'<link[^>]+href="([^"]+\.css)"[^>]*/>', inline_css, html)

# 内联 JS: <script src="js/x.js"></script> -> <script>...</script>
def inline_js(m):
    src = m.group(1)
    js = read(src)
    js = js.replace("</script", "<\\/script")
    return f"<script>{js}</script>"

html = re.sub(r'<script src="([^"]+\.js)"></script>', inline_js, html)

out = os.path.join(ROOT, "index.standalone.html")
with open(out, "w", encoding="utf-8") as f:
    f.write(html)
print("wrote", out, os.path.getsize(out), "bytes")
