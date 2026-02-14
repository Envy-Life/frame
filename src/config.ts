import * as fs from "fs";
import * as path from "path";
import { Config } from "./types";

const CONFIG_PATH = path.resolve(__dirname, "..", "config.json");

export function loadConfig(): Config {
  const raw = fs.readFileSync(CONFIG_PATH, "utf-8");
  return JSON.parse(raw) as Config;
}

export function saveConfig(config: Config): void {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2) + "\n", "utf-8");
}
