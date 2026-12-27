/**
 * Centralized visual palette for the ClearAir 3D district scene.
 * Every hex colour in the 3D scene lives here so the visual-finish pass can
 * tune Delhi's winter look in one place.
 */

export const PALETTE = {
  // LOOK: building wall base colours by facade archetype (old residential, plotted, shopfront, office)
  walls: {
    oldResidential: ["#cdb692", "#a96f50", "#c2ae8e", "#b7a78d", "#c99f86", "#9faea2"],
    plotted: ["#dcd2c0", "#cfbfa6", "#c98f72", "#bfc6bc", "#e0dacd", "#a9674a"],
    shopfront: ["#cbb797", "#bda88a", "#d2c6b2", "#b98d6d", "#c6bdb0"],
    office: ["#c3c4c0", "#b3b6b4", "#cdc8bd", "#a9b0b2", "#b99a80"],
    shelterHost: ["#e2c391", "#cfc3ac"] as [string, string],
  },

  // LOOK: roof slabs, parapets, roof equipment, and shopfront awnings
  roofs: ["#a39b8c", "#9a968c", "#a8826a", "#b0a897", "#94928c"],
  roofParapetTrim: "#beb4a2",
  roofEquipment: {
    stairBlock: "#b3a995",
    stairCap: "#aaa396",
    waterTank: "#d9d6cd",
    tankBlack: "#1f2124",
    dish: "#cfccc4",
    clutter: ["#7d6a55", "#8b8a86", "#5f6d74", "#9c5f45"],
  },
  awnings: ["#9a4a35", "#2f625c", "#a5782f", "#3f5a78"],

  // LOOK: facade details painted into the wall textures
  windows: {
    band: "#cfc9be",
    frame: "#a59c8e",
    glass: ["#2f3a42", "#3a4a54", "#46565c", "#28323a"],
    curtain: ["#8d6a58", "#7d8790", "#a89a7c"],
    shutterPaint: ["#4d6a5c", "#5a7687", "#7a4d3a", "#6d6a5a"],
    recess: "#4a4640",
    slab: "#e4ddcf",
    grill: "#35352f",
    acUnit: "#d8d6cf",
    acFan: "#6d6f70",
    pipe: "#5d5a53",
    cloth: ["#b5533f", "#d9cfb8", "#4f6f94", "#b58b3a", "#7b8f6b"],
    brick: "#a8644a",
    door: "#5b4634",
    gate: "#3d4744",
    shutter: "#80817d",
    shutterLine: "#5f605d",
    signBoards: ["#a5281f", "#1d5a8c", "#d8a326", "#20704a", "#e6e0d2", "#7a2f6a"],
    signTextLight: "#fff7e2",
    signTextDark: "#2a2320",
    officeGlass: ["#3f5158", "#4b6068", "#5a6d70", "#364449"],
    officeSpandrel: "#b9b6ad",
    litWarm: "#ffbe6e",
    litTube: "#dfe9d8",
    litDim: "#a8683a",
    stain: "rgba(58,48,38,",
  },

  // LOOK: ground, roads, kerbs, markings, parks, water, rail, and monument lawns
  ground: {
    base: "#978c78",
    park: "#7f8560",
    parkPathEdge: "#8d8468",
    parkPath: "#b9a687",
    grassPatch: ["#8d8b60", "#6f7a50", "#978c66"],
    water: "#5d7474",
    railBed: "#7d746a",
    railTies: "#a39a8b",
    pavement: "#a39a8c",
    pavementJoint: "#857d70",
    kerb: "#bdb5a6",
    kerbDark: "#3c3a37",
    asphalt: "#4b4a49",
    asphaltWorn: "rgba(126,120,110,0.16)",
    asphaltPatch: "rgba(32,31,32,0.35)",
    roadDust: "rgba(168,152,126,0.42)",
    grime: "rgba(66,56,44,0.10)",
    laneDash: "#d6d0c1",
    laneEdge: "#c4bda9",
    crosswalk: "#cdc7b8",
    monumentLawn: "#7d8658",
    monumentPath: "#a58c74",
    monumentPlaza: "#b8a48a",
    monumentJoint: "rgba(92,74,58,0.30)",
    monumentHedge: "#4d5f3a",
    monumentLampPost: "#324340",
    monumentLampDay: "#dcd5c3",
    monumentLampNight: "#ffd79a",
    benchWood: "#805638",
    benchBack: "#8f6546",
    benchLeg: "#343e38",
  },

  // LOOK: street lamps and roadside dustbins
  lamps: {
    pole: "#5a6062",
    arm: "#5a6062",
    bulbDay: "#dedad0",
    bulbNight: "#ffc27a",
    sodiumPool: "255,158,72",
    bin: "#a85242",
  },

  // LOOK: India Gate sandstone palette
  indiaGate: {
    stone: "#d3b48c",
    sand: "#dcc19b",
    red: "#a2664b",
    cream: "#e4cfae",
    shade: "#a98a67",
    nightEmissive: "#6b3819",
    lettering: "#5a3d29",
  },

  // LOOK: winter Delhi foliage (trunks and dusty muted winter crowns)
  foliage: {
    trunk: "#6a584a",
    crowns: ["#5c6844", "#74754e", "#4a5b40", "#6b6a45"],
  },

  // LOOK: vehicles (muted cars, DTC buses, autos, e-rickshaws, two-wheelers)
  vehicles: {
    carPaints: ["#e4e2dc", "#dcdad4", "#e4e2dc", "#b4b6b6", "#a3a5a6", "#4b4f54", "#2a2d31", "#6e2b29", "#2f4a68", "#9d9079"],
    busPaints: ["#3f7f5c", "#a83f30"],
    autoGreen: "#1f6f45",
    autoCanopyDark: "#263f36",
    autoYellow: "#e3a526",
    autoRearYellow: "#e2a422",
    eRickBody: "#dfdbd0",
    eRickCanopy: "#2b5166",
    eRickTrim: ["#2d8265", "#3b69a3"],
    eRickGlass: "#98bac5",
    bikePaints: ["#b8342e", "#22252a", "#dedbd2", "#2c5698", "#8f98a2", "#d1a83c"],
    glass: "#264050",
    bumper: "#34373b",
    tyre: "#22262e",
    frameDark: "#2d3138",
    headlight: "#ffebb2",
    taillight: "#d2352c",
  },

  // LOOK: winter clothing, vendors, and street carts
  clothing: {
    jackets: ["#75303a", "#2d3f5f", "#535c3a", "#b4822e", "#574868", "#3e484d", "#82563b", "#983b30"],
    caps: ["#bd4a3b", "#d9cebc", "#2e6964", "#cd9c3a", "#493e6d", "#8f2f3e"],
    trousers: "#2c313b",
    shoes: "#1d2228",
    skin: "#8a6047",
    umbrellas: ["#bc342e", "#2c579a", "#d2a83b", "#2f8265", "#e0ddd3"],
    cartTop: "#855836",
    cartBase: "#6a4830",
    cartMetal: "#b1aba0",
    cartFoodA: "#d0b886",
    cartFoodB: "#d69f4a",
  },

  // LOOK: DUSIB shelters (porta-cabin, building, pagoda tent, beacon, fire)
  shelters: {
    warmWindow: "#ffd69b",
    warmEmissive: "#ffae54",
    portaWall: "#e6eaea",
    portaStripe: "#2f6aa0",
    portaRoof: "#c3cbcd",
    buildingWall: "#e0c296",
    buildingTrim: "#ece2d0",
    tentWall: "#3b73ac",
    tentRoof: "#ebe9e2",
    signBg: "#0d4f4a",
    signBorder: "#8fe0cf",
    signText: "#ffffff",
    signPost: "#33433f",
    beacon: "#ff9532",
    ring: "#8fe0cf",
    drum: "#3b3431",
    flame: "#ff9a3c",
    ember: "#ffb35c",
    smokeDay: "#b4afa6",
    smokeNight: "#838ea0",
    contactShadow: "rgba(12,14,18,1)",
  },

  // LOOK: weather particles
  weather: {
    rainDay: "#7b8fa2",
    rainNight: "#b3c5df",
    flake: "#ffffff",
    snowCoverDay: "#f5f7f8",
    snowCoverNight: "#d4dfee",
  },

  // LOOK: sky dome gradients and separate smog vs fog haze colours
  atmosphere: {
    dayZenith: "#4f8fc4",
    dayHorizon: "#b9d3e4",
    nightZenith: "#0a0f1c",
    nightHorizon: "#2a2a33",
    cleanHazeDay: "#b4cad8",
    cleanHazeNight: "#232a38",
    smogDay: "#a39b8f",
    smogNight: "#3d342d",
    fogDay: "#dfe3e5",
    fogNight: "#544c46",
    neutralHazeDay: "#bccad2",
    neutralHazeNight: "#2b2f3a",
    snowFogDay: "#e2e7ea",
    snowFogNight: "#47505f",
    sunGlow: "#ffd2a0",
    moonGlow: "#c9d4ea",
    sunDiscClean: "#fff2d8",
    sunDiscSmog: "#ff9a4d",
  },

  // LOOK: directional sun/moon, hemisphere fill, and monument wash light colours
  lights: {
    daySun: "#ffdcb0",
    daySkyFill: "#c3d2e0",
    dayGroundFill: "#8d8069",
    nightMoon: "#aebbd8",
    nightSkyFill: "#565f7a",
    nightGroundFill: "#5e4532",
    monumentWash: "#ffb368",
  },
} as const;
