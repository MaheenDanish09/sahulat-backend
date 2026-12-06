import esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../..');

function collectFiles(dir, exts, results = []) {
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, exts, results);
    } else if (exts.includes(path.extname(entry.name))) {
      results.push(full);
    }
  }
  return results;
}

async function runLint() {
  const files = [
    path.join(rootDir, 'vite.config.js'),
    ...collectFiles(path.join(rootDir, 'server'), ['.js']),
    ...collectFiles(path.join(rootDir, 'client/src'), ['.js', '.jsx']),
  ];

  let hasError = false;
  for (const file of files) {
    const code = fs.readFileSync(file, 'utf8');
    const loader = file.endsWith('.jsx') ? 'jsx' : 'js';
    try {
      await esbuild.transform(code, { loader, jsx: 'automatic', sourcefile: file });
    } catch (err) {
      hasError = true;
      console.error(`Syntax error in ${path.relative(rootDir, file)}:`, err.message);
    }
  }

  if (hasError) {
    process.exit(1);
  }
  console.log(`Checked ${files.length} JavaScript/JSX files cleanly.`);
}

runLint();
