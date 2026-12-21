import { wrap, type Remote } from "comlink";
import type { ImageWorkerApi } from "../workers/image.worker";

let worker: Remote<ImageWorkerApi> | null = null;

/** One shared image worker, created on first use. */
export function imageWorker(): Remote<ImageWorkerApi> {
  if (!worker) {
    worker = wrap<ImageWorkerApi>(
      new Worker(new URL("../workers/image.worker.ts", import.meta.url), { type: "module" }),
    );
  }
  return worker;
}
