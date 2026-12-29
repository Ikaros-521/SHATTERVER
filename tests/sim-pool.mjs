import { Worker } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { build } from 'vite';

const bundles = new Map();

function bundleWorker(entryPath) {
  let cached = bundles.get(entryPath);
  if (!cached) {
    cached = build({
      configFile: false,
      logLevel: 'silent',
      define: { __XHS__: 'false', __TOY__: 'false', __WECHAT__: 'false' },
      build: {
        write: false,
        minify: false,
        lib: { entry: entryPath, formats: ['cjs'] },
      },
    }).then((out) => {
      const first = Array.isArray(out) ? out[0] : out;
      return first.output[0].code;
    });
    bundles.set(entryPath, cached);
  }
  return cached;
}

const BOOTSTRAP = `
const { parentPort, workerData } = require('node:worker_threads');
const exportsObj = {};
const moduleObj = { exports: exportsObj };
new Function('exports', 'require', 'module', workerData.code)(exportsObj, require, moduleObj);
const fn = moduleObj.exports[workerData.exportName];
parentPort.on('message', ({ index, task }) => {
  try {
    parentPort.postMessage({ index, value: fn(task) });
  } catch (err) {
    parentPort.postMessage({ index, error: err instanceof Error ? err.message : String(err) });
  }
});
`;

/**
 * Runs each task on a fixed worker, in a fixed order (round-robin by task index).
 *
 * The simulation is seeded and stepped at a fixed dt, but it is also chaotic: a single rounding
 * difference in a ball's bounce changes which brick it hits next. Dispatched on demand, a seed
 * lands on a cold worker one run and on the fifth task of a warm one the next; V8's tiering then
 * changes the arithmetic just enough to flip whole campaigns (measured: 11 vs 12 drafts reaching
 * the garden, astraea's median win 198.8s vs 241.4s from the same code). Static assignment makes
 * every seed's worker history — and therefore every result — repeatable across runs and machines.
 */
export async function runInPool(entryPath, exportName, tasks, concurrency) {
  if (tasks.length === 0) return [];
  const code = await bundleWorker(entryPath);
  const limit = concurrency ?? Math.max(1, Math.min(8, availableParallelism() - 2));
  const workerCount = Math.min(tasks.length, limit);
  const results = new Array(tasks.length);

  const workers = [];
  try {
    await Promise.all(
      Array.from({ length: workerCount }, (_, workerIndex) =>
        new Promise((resolve, reject) => {
          const worker = new Worker(BOOTSTRAP, { eval: true, workerData: { code, exportName } });
          workers.push(worker);
          const indexes = [];
          for (let i = workerIndex; i < tasks.length; i += workerCount) indexes.push(i);
          let at = 0;

          const sendNext = () => {
            if (at >= indexes.length) {
              resolve();
              return;
            }
            const index = indexes[at++];
            const onMessage = (msg) => {
              worker.off('message', onMessage);
              if (msg.error) {
                reject(new Error(msg.error));
                return;
              }
              results[index] = msg.value;
              sendNext();
            };
            worker.on('message', onMessage);
            worker.postMessage({ index, task: tasks[index] });
          };

          worker.on('error', reject);
          worker.on('exit', (exitCode) => {
            if (exitCode !== 0) reject(new Error(`Worker exited with code ${exitCode}`));
          });
          sendNext();
        }),
      ),
    );
  } finally {
    await Promise.all(workers.map((w) => w.terminate().catch(() => {})));
  }
  return results;
}
