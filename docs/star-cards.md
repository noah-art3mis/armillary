# What to show in a star tooltip

Give each star a short observation about something a reader can see or wonder about. Keep the name and constellation prominent, place the Bayer designation beside the name, and make the HIP number available for catalog lookup. Fit the measurements on one line so the observation has room.

## What we can show for all 23 stars

Matching the 23 Hipparcos IDs in [Armillary’s sky](../local/web/constellations.js) against [D3-Celestial’s star and name catalogs](https://github.com/ofrohn/d3-celestial/tree/master/data) returns a Bayer designation and a B−V color index for every star. Both fields can live in the same offline data alongside the names, coordinates, HIP numbers and apparent magnitudes the app already stores.

A small color swatch can show the contrast between Rigel (B−V −0.03) and Betelgeuse (+1.50) in Orion. [B−V compares brightness through blue and visual filters](https://astronomy.nmsu.edu/geas/lectures/lecture19/slide06.html), with lower values meaning bluer light. Treat any screen swatch as an illustration, keep the catalog value available, and avoid inferring a precise temperature from color alone.

Label apparent magnitude as a catalog measurement. [Betelgeuse dimmed dramatically in 2019 and 2020](https://science.nasa.gov/missions/hubble/what-is-betelgeuse-inside-the-strange-volatile-star/), so a single number cannot tell readers how bright it looks tonight.

## Observations to try in each constellation

- **Cassiopeia – γ Cassiopeiae (Navi).** [XRISM observations](https://www.esa.int/ESA_Multimedia/Images/2026/03/The_secret_life_of_gamma-Cas_revealed) traced its unusual X-rays to matter falling onto a white dwarf companion.
- **Ursa Major – Mizar.** [Mizar contains four stars in two orbiting pairs](https://science.nasa.gov/resource/whats-up-april-2022/). Nearby Alcor is a separate pair.
- **Crux – Mimosa.** [Astronomers measured the star’s pulsations](https://arxiv.org/abs/2205.11679) and estimated its mass at 14.5 ± 0.5 times the Sun’s.
- **Orion – Rigel.** [Rigel is a blue supergiant about 860 light-years away](https://science.nasa.gov/universe/stories/quick-reads/discovering-the-universe-through-the-constellation-orion/), so its light takes that long to reach us.

Keep a source with each observation. For multiple systems, check which component a measurement describes. Present distances as estimates and omit a value if available measurements disagree substantially. Each tooltip still needs to fit near the edge of a phone screen.
