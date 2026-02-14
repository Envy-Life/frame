import express from "express";
import cors from "cors";
import * as fs from "fs";
import * as path from "path";
import { loadConfig, saveConfig } from "./config";
import { PlaylistResponse } from "./types";

const app = express();
app.use(cors());
app.use(express.json());

const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".svg"]);

function getCategories(postersDir: string): string[] {
  if (!fs.existsSync(postersDir)) return [];
  return fs
    .readdirSync(postersDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
}

function getImages(postersDir: string, category: string): string[] {
  const catDir = path.join(postersDir, category);
  if (!fs.existsSync(catDir)) return [];
  return fs
    .readdirSync(catDir)
    .filter((f) => IMAGE_EXTENSIONS.has(path.extname(f).toLowerCase()))
    .sort();
}

// --- API Routes ---

app.get("/api/config", (_req, res) => {
  const config = loadConfig();
  res.json({
    category: config.category,
    secondsPerImage: config.secondsPerImage,
    fadeMs: config.fadeMs,
    shuffle: config.shuffle,
  });
});

app.post("/api/category", (req, res) => {
  const { category } = req.body;
  if (typeof category !== "string" || !category.trim()) {
    res.status(400).json({ error: "category is required" });
    return;
  }
  const config = loadConfig();
  const categories = getCategories(config.postersDir);
  if (!categories.includes(category)) {
    res.status(404).json({ error: `category "${category}" not found` });
    return;
  }
  config.category = category;
  saveConfig(config);
  res.json({ category });
});

app.get("/api/categories", (_req, res) => {
  const config = loadConfig();
  const categories = getCategories(config.postersDir);
  res.json({ categories });
});

app.get("/api/playlist", (_req, res) => {
  const config = loadConfig();
  const images = getImages(config.postersDir, config.category).map(
    (f) => `/media/${config.category}/${f}`
  );
  const playlist: PlaylistResponse = {
    category: config.category,
    images,
    secondsPerImage: config.secondsPerImage,
    fadeMs: config.fadeMs,
    shuffle: config.shuffle,
  };
  res.json(playlist);
});

// --- Static file serving ---

const config = loadConfig();

// Serve poster images at /media/*
app.use("/media", express.static(config.postersDir));

// Serve frontend
app.use(express.static(path.resolve(__dirname, "..", "public")));

// Start
const port = config.port || 3000;
app.listen(port, () => {
  console.log(`Poster frame server running on http://localhost:${port}`);
  console.log(`Posters directory: ${config.postersDir}`);
  console.log(`Current category: ${config.category}`);
});
