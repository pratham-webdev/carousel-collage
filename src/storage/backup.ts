import { unzip, zip, type Unzipped, type Zippable } from "fflate";
import { migrateProject, migrateTemplate } from "../model/migrate";
import { db, type StoredPhoto, type StoredProject, type StoredTemplate } from "./db";

const FORMAT = "carousel-collage-backup";
const VERSION = 1;

type Manifest = {
  format: typeof FORMAT;
  version: number;
  createdAt: number;
  projects: StoredProject[];
  /** Added in version 1 backups made after M6; absent in older ones. */
  templates?: StoredTemplate[];
  photos: { id: string; width: number; height: number; createdAt: number; takenAt?: number; originalType: string }[];
};

/**
 * Everything (projects, thumbnails, photos) as one .zip (PLAN.md §6.8).
 * fflate compresses in a worker; images are stored uncompressed (they already are).
 */
export async function createBackup(): Promise<Blob> {
  const projects = await db.projects.toArray();
  const thumbs = await db.thumbs.toArray();
  const photos = await db.photos.toArray();
  const templates = await db.templates.toArray();
  const files: Zippable = {};

  const manifest: Manifest = {
    format: FORMAT,
    version: VERSION,
    createdAt: Date.now(),
    projects,
    templates,
    photos: photos.map((p) => ({
      id: p.id, width: p.width, height: p.height, createdAt: p.createdAt, takenAt: p.takenAt, originalType: p.original.type,
    })),
  };
  files["manifest.json"] = [new TextEncoder().encode(JSON.stringify(manifest)), { level: 6 }];

  for (const t of thumbs) files[`thumbs/${t.id}`] = [await bytes(t.thumb), { level: 0 }];
  for (const p of photos) {
    files[`photos/${p.id}/original`] = [await bytes(p.original), { level: 0 }];
    files[`photos/${p.id}/preview`] = [await bytes(p.preview), { level: 0 }];
    files[`photos/${p.id}/thumb`] = [await bytes(p.thumb), { level: 0 }];
  }

  const data = await new Promise<Uint8Array>((resolve, reject) =>
    zip(files, (err, out) => (err ? reject(err) : resolve(out))),
  );
  return new Blob([data as BlobPart], { type: "application/zip" });
}

/** `damaged` counts projects and templates that were left out because they can't be used. */
export type RestoreResult = { projects: number; photos: number; templates: number; damaged: number };

/**
 * Restore a backup. Projects and photos with the same id are replaced;
 * everything else already on the device is kept.
 */
export async function restoreBackup(file: Blob): Promise<RestoreResult> {
  const input = new Uint8Array(await file.arrayBuffer());
  const files = await new Promise<Unzipped>((resolve, reject) =>
    unzip(input, (err, out) => (err ? reject(err) : resolve(out))),
  );
  const rawManifest = files["manifest.json"];
  if (!rawManifest) throw new Error("Not a backup file: manifest.json is missing.");
  const manifest = JSON.parse(new TextDecoder().decode(rawManifest)) as Manifest;
  if (manifest.format !== FORMAT) throw new Error("Not a Carousel Collage backup.");
  if (manifest.version > VERSION) throw new Error("This backup was made by a newer version of the app.");

  const photos: StoredPhoto[] = manifest.photos.map((p) => {
    const get = (name: string) => {
      const data = files[`photos/${p.id}/${name}`];
      if (!data) throw new Error(`Backup is missing photos/${p.id}/${name}`);
      return data;
    };
    return {
      id: p.id,
      width: p.width,
      height: p.height,
      createdAt: p.createdAt,
      ...(typeof p.takenAt === "number" && { takenAt: p.takenAt }),
      original: new Blob([get("original") as BlobPart], { type: p.originalType }),
      preview: new Blob([get("preview") as BlobPart], { type: "image/webp" }),
      thumb: new Blob([get("thumb") as BlobPart], { type: "image/webp" }),
    };
  });
  let damaged = 0;
  const readable = <T, R>(items: T[], read: (item: T) => R): R[] =>
    items.flatMap((item) => {
      try {
        return [read(item)];
      } catch (err) {
        console.warn("Left out a damaged item", err);
        damaged++;
        return [];
      }
    });
  const projects: StoredProject[] = readable(manifest.projects, migrateProject);
  const thumbs = projects.flatMap((p) => {
    const data = files[`thumbs/${p.id}`];
    return data ? [{ id: p.id, thumb: new Blob([data as BlobPart], { type: "image/jpeg" }) }] : [];
  });

  const templates: StoredTemplate[] = readable(manifest.templates ?? [], (t) => ({
    ...migrateTemplate(t),
    createdAt: typeof t.createdAt === "number" ? t.createdAt : Date.now(),
  }));

  await db.transaction("rw", [db.projects, db.photos, db.thumbs, db.templates], async () => {
    await db.photos.bulkPut(photos);
    await db.projects.bulkPut(projects);
    await db.thumbs.bulkPut(thumbs);
    await db.templates.bulkPut(templates);
  });
  return { projects: projects.length, photos: photos.length, templates: templates.length, damaged };
}

async function bytes(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}
