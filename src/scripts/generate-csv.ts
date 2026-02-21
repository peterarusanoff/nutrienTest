import { faker } from '@faker-js/faker';
import { createWriteStream } from 'fs';
import { mkdir } from 'fs/promises';
import path from 'path';

const TOTAL_ROWS = 100_000;
const OUTPUT_DIR = path.resolve(process.cwd(), 'data');
const OUTPUT_PATH = path.join(OUTPUT_DIR, 'customers.csv');

async function generate() {
  await mkdir(OUTPUT_DIR, { recursive: true });

  const ws = createWriteStream(OUTPUT_PATH, { encoding: 'utf-8' });

  ws.write('id,name,email\n');

  let written = 0;

  const write = (): Promise<void> =>
    new Promise((resolve) => {
      let ok = true;

      while (written < TOTAL_ROWS && ok) {
        written++;
        const line = `${written},${faker.person.fullName().replace(/,/g, ' ')},${faker.internet.email()}\n`;

        if (written === TOTAL_ROWS) {
          ws.write(line, () => resolve());
          return;
        }

        ok = ws.write(line);
      }

      // Back-pressure: wait for the drain event before continuing
      if (written < TOTAL_ROWS) {
        ws.once('drain', () => write().then(resolve));
      }
    });

  await write();
  ws.end();

  console.log(`Generated ${TOTAL_ROWS} rows -> ${OUTPUT_PATH}`);
}

generate().catch((err) => {
  console.error('CSV generation failed:', err);
  process.exit(1);
});
