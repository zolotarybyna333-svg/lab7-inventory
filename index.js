import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Command } from 'commander';
import express from 'express';
import multer from 'multer';
import pg from 'pg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const program = new Command();
program
  .requiredOption('-h, --host <host>', 'Server host')
  .requiredOption('-p, --port <port>', 'Server port')
  .requiredOption('-c, --cache <path>', 'Cache directory path');

program.parse(process.argv);
const options = program.opts();

const cacheDir = path.resolve(options.cache);
if (!fs.existsSync(cacheDir)) {
  fs.mkdirSync(cacheDir, { recursive: true });
}

const { Pool } = pg;
const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 5432,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

//Налаштування збереження фото (лише зображення)
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, cacheDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('ONLY_IMAGES_ALLOWED'));
    }
  },
});

function formatItem(row, req) {
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  return {
    id: row.id,
    inventory_name: row.inventory_name,
    description: row.description,
    photo_url: row.photo ? `${baseUrl}/inventory/${row.id}/photo` : null,
  };
}

function parseId(rawId) {
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

app.get('/', (req, res) => {
  res.send('Inventory service is running!');
});

//HTML-форми
app.route('/RegisterForm.html')
  .get((req, res) => res.sendFile(path.join(__dirname, 'RegisterForm.html')))
  .all((req, res) => res.set('Allow', 'GET').status(405).json({ error: 'Method Not Allowed' }));

app.route('/SearchForm.html')
  .get((req, res) => res.sendFile(path.join(__dirname, 'SearchForm.html')))
  .all((req, res) => res.set('Allow', 'GET').status(405).json({ error: 'Method Not Allowed' }));


async function startServer() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS inventory (
        id SERIAL PRIMARY KEY,
        inventory_name VARCHAR(255) NOT NULL,
        description TEXT DEFAULT '',
        photo VARCHAR(255)
      );
    `);
    console.log('Connected to PostgreSQL successfully');

    app.listen(Number(options.port), options.host, () => {
      console.log(`Server is running at http://${options.host}:${options.port}`);
      console.log(`Photo cache directory: ${cacheDir}`);
    });
  } catch (err) {
    console.error('Failed to connect to database:', err.message);
    process.exit(1);
  }
}

startServer();