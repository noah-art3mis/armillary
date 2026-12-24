// Keys are Hipparcos IDs. Bayer, B−V, and the corresponding D3-Celestial bvcolor swatch.
// https://github.com/ofrohn/d3-celestial/blob/master/src/config.js
export const catalog: Record<number, [string, number, string]> = {
  746: ["β Cas", 0.38, "#f3f2ff"],
  3179: ["α Cas", 1.17, "#ffd7b1"],
  4427: ["γ Cas", -0.046, "#c9d9ff"],
  6686: ["δ Cas", 0.16, "#e0e7ff"],
  8886: ["ε Cas", -0.15, "#b7ceff"],
  24436: ["β Ori", -0.03, "#d3e0ff"],
  25336: ["γ Ori", -0.224, "#a9c5ff"],
  25930: ["δ Ori", -0.175, "#afc9ff"],
  26311: ["ε Ori", -0.184, "#afc9ff"],
  26727: ["ζ Ori", -0.199, "#a9c5ff"],
  27366: ["κ Ori", -0.168, "#afc9ff"],
  27989: ["α Ori", 1.5, "#ffc489"],
  53910: ["β UMa", 0.033, "#d9e3ff"],
  54061: ["α UMa", 1.061, "#ffddbe"],
  58001: ["γ UMa", 0.044, "#d9e3ff"],
  59747: ["δ Cru", -0.193, "#a9c5ff"],
  59774: ["δ UMa", 0.077, "#dce5ff"],
  60718: ["α¹ Cru", -0.243, "#a4c2ff"],
  61084: ["γ Cru", 1.6, "#ffbb78"],
  62434: ["β Cru", -0.238, "#a4c2ff"],
  62956: ["ε UMa", -0.022, "#d3e0ff"],
  65378: ["ζ UMa", 0.057, "#d9e3ff"],
  67301: ["η UMa", -0.099, "#bfd3ff"],
};

// Class, observation source and translation key.
export const observations: Record<
  number,
  [string, keyof typeof sources, string]
> = {
  746: [
    "Giant",
    "caph",
    "This fast-spinning star pulsates and has a complex magnetic field.",
  ],
  3179: [
    "Orange giant",
    "tess",
    "TESS detected Sun-like oscillations in this giant star.",
  ],
  4427: [
    "Subgiant",
    "xrism",
    "Gas falling onto a white dwarf companion produces the system’s unusual X-rays.",
  ],
  6686: [
    "Main sequence",
    "tess",
    "The TESS telescope detected pulsations in Ruchbah’s light.",
  ],
  8886: [
    "Spectral type",
    "hyg",
    "Segin is approaching the Sun at about 8 km/s.",
  ],
  24436: [
    "Blue supergiant",
    "rigel",
    "Rigel’s light illuminates the Witch Head Nebula.",
  ],
  25336: [
    "Blue giant",
    "d3",
    "Of the seven Orion stars shown here, Bellatrix has the bluest color index.",
  ],
  25930: [
    "Bright giant",
    "mintaka",
    "Seen from Earth, two stars in the Mintaka system eclipse each other.",
  ],
  26311: [
    "Blue supergiant",
    "belt",
    "Models put the surface temperature of this middle star of Orion’s Belt near 25,000 K.",
  ],
  26727: [
    "Blue supergiant",
    "flame",
    "Light from Alnitak helps the hydrogen in the Flame Nebula glow.",
  ],
  27366: [
    "Blue supergiant",
    "hyg",
    "Saiph is moving away from the Sun at about 21 km/s.",
  ],
  27989: [
    "Red supergiant",
    "betel",
    "Dust from material ejected by Betelgeuse partly obscured the star in 2019 and 2020.",
  ],
  53910: [
    "Main sequence",
    "merak",
    "Astronomers used Merak’s apparent diameter to estimate its age at 390 million years.",
  ],
  54061: [
    "Orange giant",
    "dubhe",
    "A line from Merak through Dubhe points toward Polaris.",
  ],
  58001: [
    "Main sequence",
    "chara",
    "From Earth, we see Phecda closer to pole-on than equator-on.",
  ],
  59747: [
    "Subgiant",
    "d3",
    "Imai is the faintest of the four stars that trace the Southern Cross here.",
  ],
  59774: [
    "Main sequence",
    "chara",
    "Megrez’s projected rotation speed at the equator is about 233 km/s.",
  ],
  60718: [
    "Subgiant",
    "crux",
    "Acrux marks the foot of the Southern Cross and is a multiple star system.",
  ],
  61084: [
    "Red giant",
    "crux",
    "This red giant marks the top of the Southern Cross.",
  ],
  62434: [
    "Blue giant",
    "mimosa",
    "Mimosa’s pulsations helped astronomers estimate its mass at about 14.5 times the Sun’s.",
  ],
  62956: [
    "Spectral type",
    "alioth",
    "Astronomers mapped iron, chromium and three other elements on Alioth’s surface.",
  ],
  65378: [
    "Main sequence",
    "mizar",
    "Mizar looks like one star but contains two pairs of stars.",
  ],
  67301: [
    "Main sequence",
    "fiu",
    "Start at Alkaid and look toward Cor Caroli to find the Whirlpool Galaxy.",
  ],
};

export const sources = {
  tess: ["MNRAS", "https://doi.org/10.1093/mnras/stag413"],
  xrism: [
    "ESA",
    "https://www.esa.int/ESA_Multimedia/Images/2026/03/The_secret_life_of_gamma-Cas_revealed",
  ],
  caph: ["Zwintz et al.", "https://arxiv.org/abs/2009.04784"],
  fiu: [
    "FIU",
    "https://case.fiu.edu/education-outreach/fiuhome/discover/the-universe/2020/discover-the-whirlpool-galaxy.html",
  ],
  mizar: ["NASA", "https://science.nasa.gov/resource/whats-up-april-2022/"],
  alioth: ["Lüftinger et al.", "https://arxiv.org/abs/astro-ph/9805244"],
  chara: ["CHARA", "https://www.chara.gsu.edu/files/papers/Paper123.pdf"],
  dubhe: [
    "NASA",
    "https://science.nasa.gov/image-article/apod-2017-april-7-castle-eye-view/",
  ],
  merak: ["VERITAS", "https://arxiv.org/abs/2401.01853"],
  crux: [
    "NASA",
    "https://science.nasa.gov/image-article/apod-2004-july-8-southern-cross-star-colors/",
  ],
  mimosa: ["Cotton et al.", "https://arxiv.org/abs/2205.11679"],
  betel: [
    "Hubble",
    "https://science.nasa.gov/missions/hubble/what-is-betelgeuse-inside-the-strange-volatile-star/",
  ],
  flame: [
    "NASA",
    "https://science.nasa.gov/image-article/apod-2021-april-12-alnitak-and-the-flame-nebula/",
  ],
  belt: ["VLTI", "https://arxiv.org/pdf/2507.02276#page=5"],
  mintaka: [
    "NASA",
    "https://science.nasa.gov/universe/stories/quick-reads/discovering-the-universe-through-the-constellation-orion/",
  ],
  rigel: [
    "NASA",
    "https://science.nasa.gov/image-article/apod-2006-december-11-ic-2118-the-witch-head-nebula/",
  ],
  pepsi: [
    "PEPSI",
    "https://pepsi.aip.de/wp-content/uploads/2018/05/pepsi_alfUMa_poster_www.pdf",
  ],
  hubble: [
    "NASA",
    "https://science.nasa.gov/missions/hubble/nasa-hubble-helps-detect-wake-of-betelgeuses-elusive-companion-star/",
  ],
  hyg: [
    "HYG v4.1",
    "https://github.com/astronexus/HYG-Database/tree/main/hyg/CURRENT",
  ],
  d3: [
    "D3-Celestial",
    "https://github.com/ofrohn/d3-celestial/tree/master/data",
  ],
};
