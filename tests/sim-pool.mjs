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
      define: { __TOY__: 'false', __WECHAT__: 'false' },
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

export async function runInPool(entryPath, exportName, tasks, concurrency) {
  if (tasks.length === 0) return [];
  const code = await bundleWorker(entryPath);
  const limit = concurrency ?? Math.max(1, Math.min(8, availableParallelism() - 2));
  const workerCount = Math.min(tasks.length, limit);
  const results = new Array(tasks.length);
  let nextIndex = 0;
  let completed = 0;

  const workers = [];
  try {
    await new Promise((resolve, reject) => {
      let settled = false;
      const fail = (err) => {
        if (settled) return;
        settled = true;
        reject(err);
      };

      const dispatch = (worker) => {
        if (settled) return;
        if (nextIndex >= tasks.length) return;
        const index = nextIndex++;
        worker.postMessage({ index, task: tasks[index] });
      };

      for (let i = 0; i < workerCount; i++) {
        const worker = new Worker(BOOTSTRAP, { eval: true, workerData: { code, exportName } });
        workers.push(worker);
        worker.on('message', (msg) => {
          if (settled) return;
          if (msg.error) {
            fail(new Error(msg.error));
            return;
          }
          results[msg.index] = msg.value;
          completed++;
          if (completed === tasks.length) {
            settled = true;
            resolve();
          } else {
            dispatch(worker);
          }
        });
        worker.on('error', fail);
        worker.on('exit', (exitCode) => {
          if (!settled && exitCode !== 0) fail(new Error(`Worker exited with code ${exitCode}`));
        });
        dispatch(worker);
      }
    });
  } finally {
    await Promise.all(workers.map((w) => w.terminate().catch(() => {})));
  }
  return results;
}
