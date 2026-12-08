export const minTileIndex = -45;
export const maxTileIndex = 45;
export const tilesPerRow = maxTileIndex - minTileIndex + 1;
export const tileSize = 30;

const playableMinTileIndex = -15;
const playableMaxTileIndex = 15;

const playerMinX = playableMinTileIndex * tileSize;
const playerMaxX = playableMaxTileIndex * tileSize;