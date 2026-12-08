import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Command } from 'commander';
import express from 'express';
import multer from 'multer';
import pg from 'pg';
import swaggerUi from 'swagger-ui-express';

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
  .get((req, res) => res.sendFile(path.join(__dirname, 'public', 'RegisterForm.html')))
  .all((req, res) => res.set('Allow', 'GET').status(405).json({ error: 'Method Not Allowed' }));

app.route('/SearchForm.html')
  .get((req, res) => res.sendFile(path.join(__dirname, 'public', 'SearchForm.html')))
  .all((req, res) => res.set('Allow', 'GET').status(405).json({ error: 'Method Not Allowed' }));

//Реєстрація речі та список усіх речей
app.route('/register')
  .post((req, res) => {
    upload.single('photo')(req, res, async (err) => {
      if (err) {
        return res.status(400).json({ error: 'Invalid file upload. Only image files are allowed.' });
      }

      const { inventory_name, description } = req.body || {};
      if (!inventory_name || String(inventory_name).trim() === '') {
        if (req.file) fs.unlink(req.file.path, () => {});
        return res.status(400).json({ error: 'inventory_name is required' });
      }

      try {
        const photoFilename = req.file ? req.file.filename : null;
        const result = await pool.query(
          'INSERT INTO inventory (inventory_name, description, photo) VALUES ($1, $2, $3) RETURNING *',
          [String(inventory_name).trim(), description || '', photoFilename]
        );
        res.status(201).json(formatItem(result.rows[0], req));
      } catch (dbErr) {
        if (req.file) fs.unlink(req.file.path, () => {});
        console.error(dbErr);
        res.status(500).json({ error: 'Database error' });
      }
    });
  })
  .all((req, res) => res.set('Allow', 'POST').status(405).json({ error: 'Method Not Allowed' }));

app.route('/inventory')
  .get(async (req, res) => {
    try {
      const result = await pool.query('SELECT * FROM inventory ORDER BY id ASC');
      res.status(200).json(result.rows.map((row) => formatItem(row, req)));
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Database error' });
    }
  })
  .all((req, res) => res.set('Allow', 'GET').status(405).json({ error: 'Method Not Allowed' }));

// Операції з конкретною річчю за ID
app.route('/inventory/:id')
  .get(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid inventory ID' });

    try {
      const result = await pool.query('SELECT * FROM inventory WHERE id = $1', [id]);
      if (result.rows.length === 0) return res.status(404).json({ error: 'Item not found' });
      res.status(200).json(formatItem(result.rows[0], req));
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Database error' });
    }
  })
  .put(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid inventory ID' });

    const { inventory_name, description } = req.body || {};
    if (inventory_name === undefined && description === undefined) {
      return res.status(400).json({ error: 'Provide inventory_name or description to update' });
    }
    if (inventory_name !== undefined && String(inventory_name).trim() === '') {
      return res.status(400).json({ error: 'inventory_name cannot be empty' });
    }

    try {
      const existing = await pool.query('SELECT * FROM inventory WHERE id = $1', [id]);
      if (existing.rows.length === 0) return res.status(404).json({ error: 'Item not found' });

      const current = existing.rows[0];
      const newName = inventory_name !== undefined ? String(inventory_name).trim() : current.inventory_name;
      const newDesc = description !== undefined ? description : current.description;

      const updated = await pool.query(
        'UPDATE inventory SET inventory_name = $1, description = $2 WHERE id = $3 RETURNING *',
        [newName, newDesc, id]
      );
      res.status(200).json(formatItem(updated.rows[0], req));
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Database error' });
    }
  })
  .delete(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid inventory ID' });

    try {
      const deleted = await pool.query('DELETE FROM inventory WHERE id = $1 RETURNING *', [id]);
      if (deleted.rows.length === 0) return res.status(404).json({ error: 'Item not found' });

      const item = deleted.rows[0];
      if (item.photo) {
        fs.unlink(path.join(cacheDir, item.photo), () => {});
      }
      res.status(204).send();
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Database error' });
    }
  })
  .all((req, res) => res.set('Allow', 'GET, PUT, DELETE').status(405).json({ error: 'Method Not Allowed' }));

//Отримання та заміна фото речі
app.route('/inventory/:id/photo')
  // Отримати файл фотографії
  .get(async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid inventory ID' });

    try {
      const result = await pool.query('SELECT photo FROM inventory WHERE id = $1', [id]);
      if (result.rows.length === 0) return res.status(404).json({ error: 'Item not found' });

      const photoFilename = result.rows[0].photo;
      if (!photoFilename) return res.status(404).json({ error: 'Photo not found for this item' });

      const photoPath = path.join(cacheDir, photoFilename);
      if (!fs.existsSync(photoPath)) {
        return res.status(404).json({ error: 'Photo file missing on server' });
      }

      res.sendFile(photoPath);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Database error' });
    }
  })
  // Замінити фотографію речі
  .put((req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid inventory ID' });

    upload.single('photo')(req, res, async (err) => {
      if (err) {
        return res.status(400).json({ error: 'Invalid file upload. Only image files are allowed.' });
      }
      if (!req.file) {
        return res.status(400).json({ error: 'Photo file is required' });
      }

      try {
        const existing = await pool.query('SELECT * FROM inventory WHERE id = $1', [id]);
        if (existing.rows.length === 0) {
          fs.unlink(req.file.path, () => {});
          return res.status(404).json({ error: 'Item not found' });
        }

        const oldPhoto = existing.rows[0].photo;
        const updated = await pool.query(
          'UPDATE inventory SET photo = $1 WHERE id = $2 RETURNING *',
          [req.file.filename, id]
        );

        // Видаляємо старий файл фото, якщо він існував
        if (oldPhoto) {
          fs.unlink(path.join(cacheDir, oldPhoto), () => {});
        }

        res.status(200).json(formatItem(updated.rows[0], req));
      } catch (dbErr) {
        fs.unlink(req.file.path, () => {});
        console.error(dbErr);
        res.status(500).json({ error: 'Database error' });
      }
    });
  })
  .all((req, res) => res.set('Allow', 'GET, PUT').status(405).json({ error: 'Method Not Allowed' }));

//Пошук речі за ID через HTML-форму
app.route('/search')
  .get(async (req, res) => {
    const id = parseId(req.query.id);
    if (!id) {
      return res.status(400).json({ error: 'Valid query parameter id is required' });
    }

    try {
      const result = await pool.query('SELECT * FROM inventory WHERE id = $1', [id]);
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Item not found' });
      }

      const item = formatItem(result.rows[0], req);
      const includePhoto = req.query.includePhoto === 'on' || req.query.includePhoto === 'true';

      if (!includePhoto) {
        delete item.photo_url;
      }

      res.status(200).json(item);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Database error' });
    }
  })
  .all((req, res) => res.set('Allow', 'GET').status(405).json({ error: 'Method Not Allowed' }));

//Документація Swagger UI
const swaggerDocument = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'openapi.json'), 'utf8')
);
app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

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