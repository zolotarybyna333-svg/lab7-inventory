import fs from 'fs';
import path from 'path';
import express from 'express';
import { Command } from 'commander';
import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const program = new Command();
program
.requiredOption('-h, --host <host>', 'Server host address')
.requiredOption('-p, --port <port>', 'Server port')
.requiredOption('-c, --cache <path>', 'Path to directory for photo cache');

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

app.get('/', (req, res) => {
res.send('Inventory service is running!');
});

async function startServer() {
try {
await pool.query('SELECT 1');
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
