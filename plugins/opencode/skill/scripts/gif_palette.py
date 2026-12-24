"""Palette of a GIF (TASK-182.5): the page's own accent colours first, the rest by median cut over frames sampled from the
whole loop. Only Pillow is needed, so the module is tested without a browser; gif.py calls build_palette."""
from PIL import Image

SIZE = 64    # entries of the palette: the most one GIF frame set can use here
SAMPLE = 12  # frames the median cut reads, spread evenly over the loop


def build_palette(frames, accents, size=SIZE):
    """A palette image of at most `size` entries that holds every accent colour (rgb tuples; duplicates dropped, the order
    of the list does not matter), and fills the rest with median-cut colours of up to SAMPLE frames spread over the loop.
    The same frames and accents always give the same palette. Each frame must have the same width."""
    # When there are more accents than entries, the most saturated (largest max-min) are kept and the greys go first.
    accent = sorted(set(tuple(c) for c in accents), key=lambda c: (-(max(c) - min(c)), c))[:size]
    fill = size - len(accent)
    picks = frames if len(frames) <= SAMPLE else [frames[round(k * (len(frames) - 1) / (SAMPLE - 1))] for k in range(SAMPLE)]
    colours = []
    if fill > 0 and picks:
        strip = Image.new('RGB', (picks[0].width, sum(f.height for f in picks)))
        y = 0
        for f in picks:
            strip.paste(f.convert('RGB'), (0, y))
            y += f.height
        raw = strip.quantize(fill, method=Image.Quantize.MEDIANCUT).getpalette()[:3 * fill]
        colours = [tuple(raw[k:k + 3]) for k in range(0, len(raw), 3)]
    entries = list(dict.fromkeys(accent + colours))
    img = Image.new('P', (1, 1))
    img.putpalette([c for rgb in entries for c in rgb])
    return img
