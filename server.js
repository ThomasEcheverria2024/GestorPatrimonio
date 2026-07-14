const express = require("express");
const fs = require("fs/promises");
const path = require("path");
const QRCode = require("qrcode");
const { nanoid } = require("nanoid");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, "data", "assets.json");
const USERS_FILE = path.join(__dirname, "data", "users.json");
const DELETED_FILE = path.join(__dirname, "data", "deleted-assets.json");
const INVENTORY_SEQ_FILE = path.join(__dirname, "data", "inventory-seq.json");
const INVENTORY_PREFIX = "GP-";
const INVENTORY_PAD = 6;
const DEFAULT_ADMIN = { username: "Admin", password: "5X9h4c" };
const sessions = new Map();
let inventorySequenceLock = Promise.resolve();

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

async function ensureDataFile() {
  try {
    await fs.access(DATA_FILE);
  } catch {
    await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
    await fs.writeFile(DATA_FILE, "[]\n", "utf8");
  }
}

async function ensureUsersFile() {
  try {
    await fs.access(USERS_FILE);
    const raw = await fs.readFile(USERS_FILE, "utf8");
    const users = JSON.parse(raw);
    if (!Array.isArray(users)) throw new Error("Invalid users file");

    const hasAdmin = users.some(
      (user) => String(user.username || "").trim().toLowerCase() === DEFAULT_ADMIN.username.toLowerCase()
    );

    if (!hasAdmin) {
      users.push({
        username: DEFAULT_ADMIN.username,
        password: DEFAULT_ADMIN.password,
        createdAt: new Date().toISOString()
      });
      await fs.writeFile(USERS_FILE, `${JSON.stringify(users, null, 2)}\n`, "utf8");
    }
  } catch {
    await fs.mkdir(path.dirname(USERS_FILE), { recursive: true });
    const now = new Date().toISOString();
    const initialUsers = [{ ...DEFAULT_ADMIN, createdAt: now }];
    await fs.writeFile(USERS_FILE, `${JSON.stringify(initialUsers, null, 2)}\n`, "utf8");
  }
}

async function ensureDeletedFile() {
  try {
    await fs.access(DELETED_FILE);
  } catch {
    await fs.mkdir(path.dirname(DELETED_FILE), { recursive: true });
    await fs.writeFile(DELETED_FILE, "[]\n", "utf8");
  }
}

function extractInventoryNumber(inventoryCode) {
  const text = String(inventoryCode || "").trim();
  const match = text.match(/(\d+)$/);
  if (!match) return 0;
  return Number.parseInt(match[1], 10) || 0;
}

function formatInventoryCode(number) {
  return `${INVENTORY_PREFIX}${String(number).padStart(INVENTORY_PAD, "0")}`;
}

async function readDeletedAssets() {
  await ensureDeletedFile();
  const raw = await fs.readFile(DELETED_FILE, "utf8");
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeDeletedAssets(items) {
  await fs.writeFile(DELETED_FILE, `${JSON.stringify(items, null, 2)}\n`, "utf8");
}

async function ensureInventorySequenceFile() {
  try {
    await fs.access(INVENTORY_SEQ_FILE);
    const raw = await fs.readFile(INVENTORY_SEQ_FILE, "utf8");
    const data = JSON.parse(raw);
    if (Number.isFinite(data.lastNumber) && data.lastNumber >= 0) {
      return;
    }
    throw new Error("Invalid inventory sequence data");
  } catch {
    const assets = await readAssets();
    const deleted = await readDeletedAssets();
    const maxInAssets = assets.reduce((max, item) => Math.max(max, extractInventoryNumber(item.inventoryCode)), 0);
    const maxInDeleted = deleted.reduce((max, item) => Math.max(max, extractInventoryNumber(item.inventoryCode)), 0);
    const lastNumber = Math.max(maxInAssets, maxInDeleted);
    await fs.writeFile(INVENTORY_SEQ_FILE, `${JSON.stringify({ lastNumber }, null, 2)}\n`, "utf8");
  }
}

async function readInventorySequence() {
  await ensureInventorySequenceFile();
  const raw = await fs.readFile(INVENTORY_SEQ_FILE, "utf8");
  const data = JSON.parse(raw);
  return Number.isFinite(data.lastNumber) && data.lastNumber >= 0 ? data.lastNumber : 0;
}

async function writeInventorySequence(lastNumber) {
  await fs.writeFile(INVENTORY_SEQ_FILE, `${JSON.stringify({ lastNumber }, null, 2)}\n`, "utf8");
}

async function allocateNextInventoryCode() {
  const nextTask = inventorySequenceLock.then(async () => {
    const lastNumber = await readInventorySequence();
    const nextNumber = lastNumber + 1;
    await writeInventorySequence(nextNumber);
    return formatInventoryCode(nextNumber);
  });

  inventorySequenceLock = nextTask.catch(() => {});
  return nextTask;
}

async function peekNextInventoryCode() {
  const lastNumber = await readInventorySequence();
  return formatInventoryCode(lastNumber + 1);
}

async function readAssets() {
  await ensureDataFile();
  const raw = await fs.readFile(DATA_FILE, "utf8");
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeAssets(assets) {
  await fs.writeFile(DATA_FILE, `${JSON.stringify(assets, null, 2)}\n`, "utf8");
}

async function readUsers() {
  await ensureUsersFile();
  const raw = await fs.readFile(USERS_FILE, "utf8");
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeUsers(users) {
  await fs.writeFile(USERS_FILE, `${JSON.stringify(users, null, 2)}\n`, "utf8");
}

function extractToken(req) {
  const authHeader = req.get("authorization") || "";
  const [scheme, token] = authHeader.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) return "";
  return token;
}

function authRequired(req, res, next) {
  const token = extractToken(req);
  const session = sessions.get(token);

  if (!session) {
    return res.status(401).json({ message: "No autenticado." });
  }

  req.user = session;
  return next();
}

function getBaseUrl(req) {
  const configured = process.env.APP_BASE_URL;
  if (configured) {
    return configured.replace(/\/$/, "");
  }

  return `${req.protocol}://${req.get("host")}`;
}

function enrichAsset(asset, req) {
  const baseUrl = getBaseUrl(req);
  return {
    ...asset,
    detailUrl: `${baseUrl}/detalle.html?id=${asset.id}`,
    qrUrl: `${baseUrl}/api/assets/${asset.id}/qr.png`
  };
}

app.post("/api/auth/login", async (req, res) => {
  const username = String(req.body.username || "").trim();
  const password = String(req.body.password || "").trim();

  if (!username || !password) {
    return res.status(400).json({ message: "Usuario y contraseña son obligatorios." });
  }

  const users = await readUsers();
  const user = users.find((item) => String(item.username || "").toLowerCase() === username.toLowerCase());

  if (!user || String(user.password || "") !== password) {
    return res.status(401).json({ message: "Credenciales inválidas." });
  }

  const token = nanoid(32);
  sessions.set(token, {
    username: user.username,
    isAdmin: String(user.username).toLowerCase() === "admin",
    loginAt: new Date().toISOString()
  });

  return res.json({
    token,
    user: {
      username: user.username,
      isAdmin: String(user.username).toLowerCase() === "admin"
    }
  });
});

app.get("/api/auth/me", authRequired, (req, res) => {
  return res.json({ user: req.user });
});

app.post("/api/auth/logout", authRequired, (req, res) => {
  const token = extractToken(req);
  sessions.delete(token);
  return res.json({ message: "Sesion cerrada." });
});

app.get("/api/users", authRequired, async (req, res) => {
  const users = await readUsers();
  return res.json(
    users.map((user) => ({
      username: user.username,
      createdAt: user.createdAt || ""
    }))
  );
});

app.post("/api/users", authRequired, async (req, res) => {
  const username = String(req.body.username || "").trim();
  const password = String(req.body.password || "").trim();

  if (!username || !password) {
    return res.status(400).json({ message: "Usuario y contraseña son obligatorios." });
  }

  if (password.length < 6) {
    return res.status(400).json({ message: "La contraseña debe tener al menos 6 caracteres." });
  }

  const users = await readUsers();
  const exists = users.some((item) => String(item.username || "").toLowerCase() === username.toLowerCase());

  if (exists) {
    return res.status(409).json({ message: "El usuario ya existe." });
  }

  users.push({
    username,
    password,
    createdAt: new Date().toISOString()
  });

  await writeUsers(users);
  return res.status(201).json({ message: "Usuario creado.", username });
});

app.get("/api/assets", authRequired, async (req, res) => {
  const assets = await readAssets();
  const sorted = [...assets].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json(sorted.map((item) => enrichAsset(item, req)));
});

app.get("/api/inventory/next-code", authRequired, async (_req, res) => {
  const nextCode = await peekNextInventoryCode();
  return res.json({ nextCode });
});

app.get("/api/inventory/deletions", authRequired, async (_req, res) => {
  const deletedItems = await readDeletedAssets();
  return res.json({
    count: deletedItems.length,
    items: deletedItems
  });
});

app.get("/api/assets/:id", authRequired, async (req, res) => {
  const assets = await readAssets();
  const asset = assets.find((item) => item.id === req.params.id);

  if (!asset) {
    return res.status(404).json({ message: "Elemento no encontrado." });
  }

  return res.json(enrichAsset(asset, req));
});

app.post("/api/assets", authRequired, async (req, res) => {
  const required = ["type", "brand", "model", "location", "responsible"];
  const missing = required.filter((field) => !String(req.body[field] || "").trim());

  if (missing.length > 0) {
    return res.status(400).json({
      message: "Faltan campos obligatorios.",
      missing
    });
  }

  const now = new Date().toISOString();
  const inventoryCode = await allocateNextInventoryCode();
  const newAsset = {
    id: nanoid(10),
    type: String(req.body.type).trim(),
    brand: String(req.body.brand).trim(),
    model: String(req.body.model).trim(),
    serialNumber: String(req.body.serialNumber || "").trim(),
    inventoryCode,
    location: String(req.body.location).trim(),
    area: String(req.body.area || "").trim(),
    responsible: String(req.body.responsible).trim(),
    purchaseDate: String(req.body.purchaseDate || "").trim(),
    status: String(req.body.status || "Activo").trim(),
    notes: String(req.body.notes || "").trim(),
    createdAt: now,
    updatedAt: now
  };

  const assets = await readAssets();
  assets.push(newAsset);
  await writeAssets(assets);

  return res.status(201).json(enrichAsset(newAsset, req));
});

app.put("/api/assets/:id", authRequired, async (req, res) => {
  const required = ["type", "brand", "model", "location", "responsible"];
  const missing = required.filter((field) => !String(req.body[field] || "").trim());

  if (missing.length > 0) {
    return res.status(400).json({
      message: "Faltan campos obligatorios.",
      missing
    });
  }

  const assets = await readAssets();
  const idx = assets.findIndex((item) => item.id === req.params.id);

  if (idx < 0) {
    return res.status(404).json({ message: "Elemento no encontrado." });
  }

  const existing = assets[idx];
  const now = new Date().toISOString();

  const updatedAsset = {
    ...existing,
    type: String(req.body.type).trim(),
    brand: String(req.body.brand).trim(),
    model: String(req.body.model).trim(),
    serialNumber: String(req.body.serialNumber || "").trim(),
    inventoryCode: existing.inventoryCode,
    location: String(req.body.location).trim(),
    area: String(req.body.area || "").trim(),
    responsible: String(req.body.responsible).trim(),
    purchaseDate: String(req.body.purchaseDate || "").trim(),
    status: String(req.body.status || "Activo").trim(),
    notes: String(req.body.notes || "").trim(),
    updatedAt: now
  };

  assets[idx] = updatedAsset;
  await writeAssets(assets);

  return res.json(enrichAsset(updatedAsset, req));
});

app.delete("/api/assets/:id", authRequired, async (req, res) => {
  const assets = await readAssets();
  const idx = assets.findIndex((item) => item.id === req.params.id);

  if (idx < 0) {
    return res.status(404).json({ message: "Elemento no encontrado." });
  }

  const [deleted] = assets.splice(idx, 1);
  await writeAssets(assets);

  const deletedItems = await readDeletedAssets();
  deletedItems.unshift({
    id: deleted.id,
    inventoryCode: deleted.inventoryCode,
    type: deleted.type,
    brand: deleted.brand,
    model: deleted.model,
    location: deleted.location,
    responsible: deleted.responsible,
    deletedAt: new Date().toISOString(),
    deletedBy: req.user?.username || ""
  });
  await writeDeletedAssets(deletedItems);

  res.json({ message: "Elemento eliminado.", id: deleted.id });
});

app.get("/api/assets/:id/qr.png", async (req, res) => {
  const assets = await readAssets();
  const asset = assets.find((item) => item.id === req.params.id);

  if (!asset) {
    return res.status(404).json({ message: "Elemento no encontrado." });
  }

  const detailUrl = `${getBaseUrl(req)}/detalle.html?id=${asset.id}`;
  const requestedSize = Number.parseInt(String(req.query.size || ""), 10);
  const width = Number.isFinite(requestedSize) ? Math.max(128, Math.min(1024, requestedSize)) : 512;
  const pngBuffer = await QRCode.toBuffer(detailUrl, {
    margin: 1,
    width,
    errorCorrectionLevel: "M"
  });

  res.setHeader("Content-Type", "image/png");
  res.send(pngBuffer);
});

app.listen(PORT, () => {
  console.log(`Gestor patrimonial disponible en http://localhost:${PORT}`);
});
