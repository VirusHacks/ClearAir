/**
 * Centralized visual palette for the ClearAir 3D district scene.
 * Every hex colour in the 3D scene lives here so the visual-finish pass can
 * tune Delhi's winter look in one place.
 */

export const PALETTE = {
  // LOOK: building wall base colours by facade archetype (old residential, plotted, shopfront, office)
  walls: {
    oldResidential: ["#d8c3a5", "#ccb394", "#c8a98b", "#d6c4ae", "#bfa890"],
    plotted: ["#e5d8c5", "#d9cbb8", "#e2cfc0", "#cfd4cc", "#dfd4c3"],
    shopfront: ["#d4bfa3", "#c9b59b", "#d8c9b4", "#c7bfb2", "#d2b89e"],
    office: ["#c9cfd4", "#bdc6cc", "#d3d7d9", "#b7c2c9", "#c8cdd0"],
    shelterHost: ["#e2c391", "#e8dcc6"] as [string, string],
  },

  // LOOK: roof slabs, parapets, roof equipment, and shopfront awnings
  roofs: ["#cbc2b2", "#c0c3b8", "#c4a88e", "#d8d1c2", "#c1c7ca"],
  roofParapetTrim: "#dfd5c3",
  roofEquipment: {
    stairBlock: "#a5a096",
    stairCap: "#ddd9d0",
    waterTank: "#3d4d57",
    tankBlack: "#2a2f35",
  },
  awnings: ["#a8553b", "#2a5d58", "#8f6b3a", "#3d556b"],

  // LOOK: window texture shades for day and night facades
  windows: {
    band: "#b6b2aa",
    frame: "#dcd7cf",
    glassDark: "#3e5363",
    glassMid: "#5b747e",
    shadeTop: "#1a2b3a",
    mullion: "#96a29f",
    sill: "#e8e4da",
    sillShadow: "#9f9b96",
    litDay: "#f5d7a3",
    litEmissive: "#ffcb7c",
    shopShutter: "#6f777d",
    shopSign: ["#2c5d58", "#9c4a38", "#355373", "#8b6935"],
    officeGlass: "#4d6778",
    officeMullion: "#8a949a",
  },

  // LOOK: ground, roads, kerbs, markings, parks, water, rail, and monument lawns
  ground: {
    base: "#c2c5bc",
    park: "#9aa88c",
    parkTreeShadow: "#879a79",
    parkPathEdge: "#869464",
    parkPath: "#dfd0ac",
    water: "#6b99a8",
    railBed: "#8a8277",
    railTies: "#c7c1b3",
    pavement: "#e6e0d2",
    kerb: "#f2eee2",
    asphalt: "#50545d",
    asphaltDetail: "#474b54",
    buildingOutline: "#aba38f",
    laneDash: "#f7f3e6",
    laneEdge: "#f5ebd0",
    crosswalk: "#f7f4e8",
    monumentLawn: "#80a361",
    monumentPath: "#d6b595",
    monumentPlaza: "#ead0ac",
    monumentHedge: "#54793f",
    monumentLampPost: "#324340",
    monumentLampDay: "#f5edd8",
    monumentLampNight: "#ffefa8",
    benchWood: "#915332",
    benchBack: "#aa7144",
    benchLeg: "#343e38",
  },

  // LOOK: street lamps and roadside dustbins
  lamps: {
    pole: "#3e4a50",
    arm: "#465259",
    bulbDay: "#dedad0",
    bulbNight: "#ffd387",
    sodiumPool: "rgba(255,196,110,0.52)",
    bin: "#a85242",
  },

  // LOOK: India Gate sandstone palette
  indiaGate: {
    stone: "#d6a477",
    sand: "#e6be8d",
    red: "#a56347",
    cream: "#eed0a4",
    nightEmissive: "#6b3819",
    lettering: "#73442b",
  },

  // LOOK: winter Delhi foliage (trunks and dusty muted winter crowns)
  foliage: {
    trunk: "#5f4336",
    crowns: ["#5e7865", "#818b66", "#46655a", "#b08a4d"],
  },

  // LOOK: vehicles (muted cars, DTC buses, autos, e-rickshaws, two-wheelers)
  vehicles: {
    carPaints: ["#d8b352", "#e8e6dd", "#b84f3c", "#3a7089", "#d2d7d2", "#babec3", "#323c48"],
    busPaints: ["#35986b", "#c5563d"],
    autoGreen: "#237e4e",
    autoCanopyDark: "#263f36",
    autoYellow: "#edb432",
    autoRearYellow: "#e2a422",
    eRickBody: "#dfdbd0",
    eRickCanopy: "#1f4d67",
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
    contactShadow: "rgba(12,18,26,0.34)",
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
    smogDay: "#9d9384",
    smogNight: "#463a31",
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
    daySkyFill: "#b9d3ee",
    dayGroundFill: "#8d8069",
    nightMoon: "#aebbd8",
    nightSkyFill: "#565f7a",
    nightGroundFill: "#5e4532",
    monumentWash: "#ffb368",
  },
} as const;
