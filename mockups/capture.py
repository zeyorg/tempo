import time, os
from PIL import ImageGrab

TAILWIND = "C:/Users/ZEY/Downloads/tempo/mobile/tailwind.config.js"
OUT_LIGHT = "C:/Users/ZEY/Downloads/tempo/mockups/light"
OUT_DARK  = "C:/Users/ZEY/Downloads/tempo/mockups/dark"

TEMPLATE = (
    "/** @type {import('tailwindcss').Config} */\n"
    "module.exports = {\n"
    "  content: ['./App.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],\n"
    "  presets: [require('nativewind/preset')],\n"
    "  theme: {\n"
    "    extend: {\n"
    "      colors: {\n"
    "        paper: '{paper}',\n"
    "        'paper-lift': '{paper_lift}',\n"
    "        ink: '{ink}',\n"
    "        'ink-mute': '{ink_mute}',\n"
    "        'ink-faint': '{ink_faint}',\n"
    "        rule: '{rule}',\n"
    "        ember: '{ember}',\n"
    "        'ember-deep': '{ember_deep}',\n"
    "        sage: '#5c8567',\n"
    "        clay: '#a37a4f',\n"
    "        rust: '#b04a2a',\n"
    "      },\n"
    "      fontFamily: {\n"
    "        sans: ['System'],\n"
    "        mono: ['Menlo'],\n"
    "        serif: ['Georgia'],\n"
    "      },\n"
    "    },\n"
    "  },\n"
    "  plugins: [],\n"
    "};\n"
)

SCHEMES = [
    ("A-training-buff-claret.png", OUT_LIGHT, dict(
        paper='#f8f2e6', paper_lift='#fdf8f0', ink='#1e1714',
        ink_mute='#6b5f55', ink_faint='#8a7e74', rule='#ddd4c4',
        ember='#9b2335', ember_deep='#7a1a28')),
    ("B-mineral-electric-amber.png", OUT_LIGHT, dict(
        paper='#f1f3f0', paper_lift='#f8f9f7', ink='#1b1f1a',
        ink_mute='#5e6660', ink_faint='#7e8880', rule='#cdd1cc',
        ember='#e8820c', ember_deep='#c56b08')),
    ("C-warm-parchment-teal.png", OUT_LIGHT, dict(
        paper='#f5f0e6', paper_lift='#faf7f0', ink='#1a1814',
        ink_mute='#635d52', ink_faint='#847e72', rule='#d8d0c0',
        ember='#1a6b5a', ember_deep='#135248')),
    ("D-sand-wash-ember.png", OUT_LIGHT, dict(
        paper='#f5ecd8', paper_lift='#faf4e8', ink='#201a12',
        ink_mute='#6b6050', ink_faint='#8a7e6e', rule='#d9cdb8',
        ember='#c75a2c', ember_deep='#a8431f')),
    ("E-chalk-burgundy.png", OUT_LIGHT, dict(
        paper='#f6f4f1', paper_lift='#faf9f7', ink='#1c1a18',
        ink_mute='#635f5a', ink_faint='#837f7a', rule='#d4d0ca',
        ember='#7a2030', ember_deep='#5e1824')),
    ("graphite-ember.png", OUT_DARK, dict(
        paper='#1a1917', paper_lift='#232220', ink='#f0ede8',
        ink_mute='#9e9690', ink_faint='#6e6762', rule='#2e2c29',
        ember='#c75a2c', ember_deep='#a8431f')),
    ("forest-night-sage.png", OUT_DARK, dict(
        paper='#141a15', paper_lift='#1c241d', ink='#e8ede9',
        ink_mute='#7d9180', ink_faint='#5a7060', rule='#253027',
        ember='#c75a2c', ember_deep='#a8431f')),
]

def write_config(tokens):
    content = TEMPLATE
    for k, v in tokens.items():
        content = content.replace('{' + k + '}', v)
    with open(TAILWIND, 'w') as f:
        f.write(content)

os.makedirs(OUT_LIGHT, exist_ok=True)
os.makedirs(OUT_DARK,  exist_ok=True)

for filename, folder, tokens in SCHEMES:
    out = os.path.join(folder, filename)
    print("Capturing " + filename + "...")
    write_config(tokens)
    time.sleep(7)
    img = ImageGrab.grab()
    img.save(out)
    print("  Saved: " + out)

print("Restoring original config...")
write_config(dict(
    paper='#f7f4f0', paper_lift='#fbfaf7', ink='#2a2521',
    ink_mute='#6a635d', ink_faint='#867f78', rule='#d1cabf',
    ember='#c75a2c', ember_deep='#a8431f'
))
print("Done!")
