import { mkdir, cp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root = new URL('../', import.meta.url);
const output = new URL('public/', root);
// Solo se borra el directorio de salida conocido, dentro del repositorio.
if (!fileURLToPath(output).startsWith(fileURLToPath(root))) throw new Error('Invalid output directory');
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const name of ['index.html', 'styles.css', 'script.js', 'assistant.css', 'assistant.js', 'assets', 'shared']) await cp(new URL(name, root), new URL(name, output), { recursive: true });
console.log('Static public output built. Server source, tests and environment files are excluded.');
