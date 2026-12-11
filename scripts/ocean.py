"""Bake seamless aerial sea surfaces: python scripts/ocean.py (NumPy, Pillow, SciPy)."""

from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

DEST = Path(__file__).resolve().parents[1] / "public/assets/watercolour/ocean"
SIZE = 1536

# Deep water, lit water, reflection, swell contrast and sparkle. Each surface
# also has its own wind, wave spectrum, and pattern of illumination below.
PALETTES = {
    "lagoon": ("087c89", "58ccbd", "cef3df", 0.36, 0.24),
    "trades": ("084954", "35a4a8", "bce9de", 0.83, 0.54),
    "reef": ("139399", "a7dfb5", "f3f8d3", 0.30, 0.18),
    "cobalt": ("062c58", "256694", "8dc2e0", 0.90, 0.52),
    "glass": ("3d8f90", "a3d4c8", "e9eee2", 0.23, 0.36),
    "silver": ("24475b", "568797", "e5f5f1", 0.83, 0.92),
    "indigo": ("15214b", "36547c", "bcb9d1", 0.73, 0.45),
    "jade": ("09565e", "56b19d", "cbe6c1", 0.49, 0.36),
    "gold": ("062c48", "31596a", "ffcf8d", 0.86, 0.99),
    "moon": ("091a35", "264464", "ccdcf3", 0.60, 0.82),
}
# Dominant wind angle, number of wave groups per tile, directional spread.
WINDS = {
    "lagoon": (19, 36, 0.36),
    "trades": (-26, 60, 0.18),
    "reef": (38, 44, 0.46),
    "cobalt": (-32, 28, 0.25),
    "glass": (8, 66, 0.20),
    "silver": (29, 48, 0.21),
    "indigo": (-16, 33, 0.32),
    "jade": (51, 45, 0.26),
    "gold": (25, 53, 0.17),
    "moon": (-8, 48, 0.19),
}


def rgb(value):
    return np.array(list(bytes.fromhex(value)), dtype=np.float32)


def mix(a, b, strength):
    return a + (b - a) * np.clip(strength, 0, 1)[..., None]


def saturate(a):
    return np.clip(a, 0, 1)


def smoothstep(x):
    x = saturate(x)
    return x * x * (3 - 2 * x)


def sunlight_path(u, v):
    # With the archipelago's projected coordinates this ribbon reaches in
    # from the northeast, in the same direction as the Golden Hour light.
    x = 0.91 - 0.11 * np.sin(2 * np.pi * v) - 0.025 * np.sin(4 * np.pi * v + 0.8)
    dx = (u - x + 0.5) % 1 - 0.5
    return np.exp(-((dx / 0.105) ** 2))


class Surface:
    """Periodic band-limited fields: the last texel flows into the first."""

    def __init__(self, size, seed):
        self.size = size
        self.rng = np.random.default_rng(seed)
        self.fy = (np.fft.fftfreq(size) * size).astype("f")[:, None]
        self.fx = (np.fft.rfftfreq(size) * size).astype("f")[None, :]
        self.y, self.x = np.indices((size, size), dtype=np.float32)

    def field(self, weights):
        spectrum = np.fft.rfft2(
            self.rng.standard_normal((self.size, self.size), dtype="f")
        )
        weights[0, 0] = 0
        out = np.fft.irfft2(spectrum * weights).astype("f")
        return out / max(1e-8, out.std())

    def wash(self, frequency):
        radial = np.hypot(self.fx, self.fy) / frequency
        return self.field(radial * np.exp(-(radial**2)))

    def waves(self, angle, frequency, spread):
        angle = np.deg2rad(angle)
        along = self.fx * np.cos(angle) + self.fy * np.sin(angle)
        across = self.fy * np.cos(angle) - self.fx * np.sin(angle)
        weights = np.exp(
            -0.5
            * (
                (along / (spread * frequency)) ** 2
                + ((np.abs(across) - frequency) / (0.30 * frequency)) ** 2
            )
        )
        return self.field(weights)

    def warped(self, field, bend):
        return map_coordinates(
            field,
            (self.y + bend, self.x + 0.4 * bend),
            order=1,
            mode="grid-wrap",
            prefilter=False,
        )


def surface(style, seed):
    s = Surface(SIZE, seed)
    deep, lit, reflected, roughness, sparkle = PALETTES[style]
    heading, frequency, spread = WINDS[style]
    wide, wind, fleck = s.wash(4), s.wash(10), s.wash(24)
    bend = 12 * wide + 3 * wind + 0.6 * fleck
    swell = s.warped(s.waves(heading, frequency, spread), bend)
    chop = s.warped(s.waves(heading - 15, frequency * 2.5, spread * 1.2), bend)
    ripple = s.waves(heading + 9, frequency * 5.3, 0.38)
    facets = 0.50 * swell + 0.50 * chop + 0.43 * ripple
    grain = 0.75 * swell + 0.36 * chop
    windpatch = saturate(0.55 + 0.19 * wide + 0.27 * wind)
    water = 0.40 + 0.078 * wide + 0.04 * wind + 0.02 * fleck
    illumination = 0.22 + 0.38 * windpatch
    # At an archipelago scale, glints read as a path of light. Only the
    # favorably oriented wave facets within that path become very bright.
    u, v = s.x / SIZE, s.y / SIZE
    path = sunlight_path(u + 0.008 * wind, v)
    if style in {"silver", "gold", "moon"}:
        illumination = (0.12 + 0.88 * path) * (0.76 + 0.24 * windpatch)
    if style == "reef":
        # Mottled suspended colour rather than fictional features on the chart.
        pools = s.warped(s.wash(9), 95 * wide + 12 * wind)
        water = 0.45 + 0.24 * wide + 0.16 * pools + 0.047 * fleck
    elif style == "glass":
        calm = smoothstep(0.55 + 0.55 * wide)
        grain *= 1 - 0.88 * calm
        illumination = (1 - 0.9 * calm) * (0.30 + 0.34 * windpatch)
        water = 0.55 + 0.12 * wide + 0.047 * wind
    elif style == "jade":
        current = s.warped(s.waves(55, 8, 0.22), 82 * wide + 15 * wind)
        streak = np.exp(-(((current + 0.13 * fleck) / 0.38) ** 2))
        water = 0.40 + 0.11 * wide + 0.10 * current + 0.27 * streak * windpatch
    elif style == "trades":
        lanes = s.warped(s.waves(heading, 14, 0.13), 26 * wide + 4 * wind)
        water += 0.095 * lanes
        illumination += 0.24 * smoothstep((lanes - 0.4) / 1.3)
    elif style == "cobalt":
        water += 0.09 * s.warped(s.waves(heading, 8, 0.22), bend * 2)
    elif style == "indigo":
        water += 0.10 * np.cos(2 * np.pi * (v + 0.11 * wide))
    water += roughness * (0.105 * grain + 0.023 * ripple)
    sea = mix(rgb(deep), rgb(lit), water)
    shine = smoothstep((facets + 0.05) / 1.65)
    # Screen-scale soft radiance and smaller sharp highlights have different
    # bandwidths. Both survive mip filtering at the island overview.
    halo = 0.11 * illumination * smoothstep((grain + 0.9) / 2.3)
    specular = sparkle * illumination * (0.65 * shine**3 + 0.24 * shine)
    if style in {"gold", "silver", "moon"}:
        # At high zoom this texture represents extended groups of illuminated
        # waves. A separate, finer band supplies the sharp reflections.
        specular = 0.25 * specular + sparkle * path * (0.085 + 0.065 * shine)
    sea = mix(sea, rgb(reflected), halo + specular)
    return Image.fromarray(np.uint8(np.clip(sea, 0, 255)))


def build():
    DEST.mkdir(parents=True, exist_ok=True)
    for index, key in enumerate(PALETTES):
        surface(key, 721 + 31 * index).save(
            DEST / (key + ".webp"), quality=88, method=6
        )
    # A finer, geographically anchored band provides detail even when the
    # large pigment/glitter field is magnified. Shared by all ten surfaces.
    detail = Surface(512, 3913)
    bend = 1.2 * detail.wash(7) + 0.4 * detail.wash(19)
    waves = detail.warped(detail.waves(15, 75, 0.19), bend) + 0.5 * detail.waves(
        -14, 103, 0.41
    )
    sky = smoothstep((waves - 0.16) / 1.65)
    patch = smoothstep(0.6 + 0.32 * detail.wash(5))
    alpha = 255 * sky**2.6 * (0.30 + 0.70 * patch)
    rgba = np.zeros((512, 512, 4), dtype="uint8")
    rgba[:, :, :3] = [227, 244, 237]
    rgba[:, :, 3] = np.uint8(alpha)
    Image.fromarray(rgba).save(DEST / "facets.webp", quality=85, method=6)
    # Pre-colour the transparent glints so browsers composite an ordinary image
    # during a pan. The parent tile still masks the sun path independently.
    for style, colour in {"gold": "ffd59b", "silver": "e6f1ed", "moon": "cfddf5"}.items():
        tinted = rgba.copy()
        tinted[:, :, :3] = rgb(colour)
        Image.fromarray(tinted).save(DEST / f"facets-{style}.webp", lossless=True, method=6)
    # A zoom-independent illumination mask modulates the fine highlights.
    # Its period and origin match the big swell, even across Leaflet tiles.
    broad = sunlight_path(detail.x / 512, detail.y / 512)
    rgba[:, :, 3] = np.uint8(255 * (0.045 + 0.955 * broad))
    Image.fromarray(rgba).save(DEST / "sun-path.webp", quality=85, method=6)


if __name__ == "__main__":
    build()
