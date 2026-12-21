import { zip, type Zippable } from "fflate";

/** Bundle files into a .zip without recompressing (JPEGs are already compressed). */
export async function zipFiles(files: File[]): Promise<Blob> {
  const entries: Zippable = {};
  for (const f of files) entries[f.name] = [new Uint8Array(await f.arrayBuffer()), { level: 0 }];
  const data = await new Promise<Uint8Array>((resolve, reject) =>
    zip(entries, (err, out) => (err ? reject(err) : resolve(out))),
  );
  return new Blob([data as BlobPart], { type: "application/zip" });
}
