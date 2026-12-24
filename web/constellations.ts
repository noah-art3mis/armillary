export type Figure = {
  name: string;
  highlight: number;
  paths: number[][];
  stars: [hip: number, name: string, ra: number, dec: number, mag: number][];
};
export type Point = ReturnType<typeof chart>[number];
// D3-Celestial stars.6.json and starnames.json (see licenses/d3-celestial.txt).
// HIP, name, J2000 right ascension and declination in degrees, apparent magnitude.
export const figures: Figure[] = [
  {
    name: "Cassiopeia",
    highlight: 4427,
    paths: [[0, 1, 2, 3, 4]],
    stars: [
      [8886, "Segin", 28.5989, 63.6701, 3.35],
      [6686, "Ruchbah", 21.454, 60.2353, 2.66],
      [4427, "Navi", 14.1772, 60.7167, 2.15],
      [3179, "Schedar", 10.1268, 56.5373, 2.24],
      [746, "Caph", 2.2945, 59.1498, 2.28],
    ],
  },
  {
    name: "Ursa Major",
    highlight: 62956,
    paths: [[0, 1, 2, 3, 4, 5, 6, 3]],
    stars: [
      [67301, "Alkaid", -153.1148, 49.3133, 1.85],
      [65378, "Mizar", -159.0186, 54.9254, 2.23],
      [62956, "Alioth", -166.4927, 55.9598, 1.76],
      [59774, "Megrez", -176.1435, 57.0326, 3.32],
      [54061, "Dubhe", 165.932, 61.751, 1.81],
      [53910, "Merak", 165.4603, 56.3824, 2.34],
      [58001, "Phecda", 178.4577, 53.6948, 2.41],
    ],
  },
  {
    name: "Crux",
    highlight: 60718,
    paths: [
      [0, 1],
      [2, 3],
    ],
    stars: [
      [61084, "Gacrux", -172.2085, -57.1132, 1.59],
      [60718, "Acrux", -173.3504, -63.0991, 0.77],
      [62434, "Mimosa", -168.0697, -59.6888, 1.25],
      [59747, "Imai", -176.2137, -58.7489, 2.79],
    ],
  },
  {
    name: "Orion",
    highlight: 27989,
    paths: [
      [0, 2, 3, 4, 1],
      [5, 2],
      [4, 6],
    ],
    stars: [
      [27989, "Betelgeuse", 88.7929, 7.4071, 0.45],
      [25336, "Bellatrix", 81.2828, 6.3497, 1.64],
      [26727, "Alnitak", 85.1897, -1.9426, 1.74],
      [26311, "Alnilam", 84.0534, -1.2019, 1.69],
      [25930, "Mintaka", 83.0017, -0.2991, 2.25],
      [27366, "Saiph", 86.9391, -9.6696, 2.07],
      [24436, "Rigel", 78.6345, -8.2016, 0.18],
    ],
  },
];

// Project each figure onto its own tangent plane. East is left on a sky chart.
export function chart(figure: Figure) {
  const rad = Math.PI / 180;
  const directions = figure.stars.map(([hip, name, ra, dec, mag]) => ({
    hip,
    name,
    ra: ra * rad,
    dec: dec * rad,
    mag,
  }));
  const sum = (fn: (direction: (typeof directions)[number]) => number) =>
    directions.reduce((n, s) => n + fn(s), 0);
  const ra = Math.atan2(
    sum((s) => Math.sin(s.ra)),
    sum((s) => Math.cos(s.ra)),
  );
  const dec = sum((s) => s.dec) / directions.length;
  const points = directions.map((s) => {
    const a = s.ra - ra;
    const x = -Math.cos(s.dec) * Math.sin(a);
    const y =
      Math.sin(dec) * Math.cos(s.dec) * Math.cos(a) -
      Math.cos(dec) * Math.sin(s.dec);
    return { ...s, x, y };
  });
  const extent = Math.max(...points.map((p) => Math.hypot(p.x, p.y)));
  return points.map((p) => ({ ...p, x: p.x / extent, y: p.y / extent }));
}
