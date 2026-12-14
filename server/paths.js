import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DATA_DIR = path.join(ROOT, "data");
export const IMG_DIR = path.join(DATA_DIR, "images");
export const DB_PATH = path.join(DATA_DIR, "food.db");
export const WEB_DIR = path.join(ROOT, "web");
export const DIST_DIR = path.join(ROOT, "dist");
