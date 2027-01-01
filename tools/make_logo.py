"""Draw the cfast logo and every icon made from it.

Needs: pip install playwright fonttools. Run: python3 tools/make_logo.py
"""

from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
IMAGES = ROOT / "docs/images"
ICONS = ROOT / "cfast/extension/icons"
FONT = ROOT / "website/dist/assets/geist-700.ttf"

DEFS = """<defs>
    <linearGradient id="screen" x2="0" y2="1"><stop stop-color="#2c394f"/><stop offset="1" stop-color="#111a2b"/></linearGradient>
    <linearGradient id="bar" x2="0" y2="1"><stop stop-color="#5b6b85"/><stop offset="1" stop-color="#3f4d66"/></linearGradient>
    <linearGradient id="edge" x2="0" y2="1"><stop stop-color="#b4c0d4"/><stop offset=".3" stop-color="#66758f"/><stop offset="1" stop-color="#46546d"/></linearGradient>
    <linearGradient id="tick" x2="0" y2="1"><stop stop-color="#74eba6"/><stop offset="1" stop-color="#18a850"/></linearGradient>
    <filter id="shadow" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dy="5" stdDeviation="4.5" flood-opacity=".5"/></filter>
    <clipPath id="window"><rect x="8" y="20" width="240" height="216" rx="40"/></clipPath>
  </defs>"""

WINDOW = """<g clip-path="url(#window)">
    <path fill="url(#screen)" d="M8 20h240v216H8z"/><path fill="url(#bar)" d="M8 20h240v{bar}H8z"/>
  </g>
  <rect x="10.5" y="22.5" width="235" height="211" rx="37.5" fill="none" stroke="url(#edge)" stroke-width="5"/>"""

LIGHTS = """
  <circle cx="44" cy="46" r="8" fill="#ff6159"/><circle cx="70" cy="46" r="8" fill="#ffbd2e"/><circle cx="96" cy="46" r="8" fill="#2bcb45"/>"""

STROKES = '<g filter="url(#shadow)" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="{width}">'

# The full logo: a terminal whose command ends in an accepted tick.
MARK = f"""{DEFS}
  {WINDOW.format(bar=52)}{LIGHTS}
  {STROKES.format(width=23)}
    <path stroke="#f4f7fb" d="m52 116 37 36-37 36"/><path stroke="url(#tick)" d="m124 156 29 31 55-73"/>
  </g>"""

# For the browser toolbar, where the tick must mean "samples are ready".
TOOLBAR = f"""{DEFS}
  {WINDOW.format(bar=40)}
  {STROKES.format(width=30)}
    <path stroke="#fff" d="m58 98 46 42-46 42"/><path stroke="#5fe39a" d="M138 184h56"/>
  </g>"""


def svg(body, width=256, height=256, extra=""):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width:g} {height:g}"{extra}>\n  {body}\n</svg>\n'


def word(text, left, baseline, size):
    """Text as one path, so it looks the same without the font. Returns (path, right edge)."""
    font = TTFont(FONT)
    glyphs, names = font.getGlyphSet(), font.getBestCmap()
    scale = size / font["head"].unitsPerEm
    path = ""
    for letter in text:
        glyph = glyphs[names[ord(letter)]]
        pen = SVGPathPen(glyphs, ntos=lambda value: f"{value:.1f}".rstrip("0").rstrip("."))
        glyph.draw(TransformPen(pen, (scale, 0, 0, -scale, left, baseline)))
        path += pen.getCommands()
        left += glyph.width * scale - size * 0.02
    return path, left


def main():
    (IMAGES / "icon.svg").write_text(svg(MARK))
    letters, right = word("cfast", 288, 199, 214)
    for theme, color in (("light", "#111a2b"), ("dark", "#f4f7fb")):
        body = f'{MARK}\n  <path fill="{color}" d="{letters}"/>'
        (IMAGES / f"logo-{theme}.svg").write_text(svg(body, right + 6, 256, ' role="img" aria-label="cfast"'))
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        for name, body, size in [("toolbar-16", TOOLBAR, 16), ("toolbar-32", TOOLBAR, 32),
                                 ("16", TOOLBAR, 16), ("48", MARK, 48), ("128", MARK, 128)]:
            page = browser.new_page(viewport={"width": size, "height": size})
            page.set_content(f'<style>body{{margin:0}}svg{{display:block;width:{size}px}}</style>{svg(body)}')
            page.screenshot(path=ICONS / f"{name}.png", omit_background=True)
        browser.close()


if __name__ == "__main__":
    main()
