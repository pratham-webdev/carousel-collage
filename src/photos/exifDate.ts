/**
 * When a photo was taken, for the date stamp. Photos are untrusted files, so
 * every read is checked against the end of the buffer. Only the capture date is
 * read: nothing else in the file's EXIF data, such as where it was, is looked at.
 */

/** The date is near the start of a JPEG. */
const HEAD = 256 * 1024;

const EXIF_DIRECTORY = 0x8769;
/** DateTimeOriginal, then DateTimeDigitized. */
const DATE_TAGS = [0x9003, 0x9004];

/**
 * Dates here are what a clock showed, kept as if it were UTC, so a date never
 * moves with the time zone it is read in. This turns a real instant into one.
 */
export const wallClock = (ms: number) => ms - new Date(ms).getTimezoneOffset() * 60_000;

/** The capture date in a JPEG's EXIF block, or undefined. */
export function exifDate(bytes: Uint8Array): number | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const size = view.byteLength;
  if (size < 4 || view.getUint16(0) !== 0xffd8) return;
  for (let at = 2; at + 4 <= size; ) {
    // Any number of 0xFF bytes may pad the space before a marker.
    if (view.getUint16(at) === 0xffff) {
      at++;
      continue;
    }
    const marker = view.getUint16(at);
    // The picture itself starts, or this isn't a marker any more.
    if (marker >> 8 !== 0xff || marker === 0xffda || marker === 0xffd9) return;
    const length = view.getUint16(at + 2);
    if (length < 2) return;
    const end = Math.min(size, at + 2 + length);
    if (marker === 0xffe1 && at + 10 <= end && view.getUint32(at + 4) === 0x45786966 && view.getUint16(at + 8) === 0) {
      return tiffDate(new DataView(bytes.buffer, bytes.byteOffset + at + 10, end - at - 10));
    }
    at += 2 + length;
  }
}

/** The date in the TIFF structure inside the EXIF block. */
function tiffDate(view: DataView): number | undefined {
  const size = view.byteLength;
  if (size < 8) return;
  const order = view.getUint16(0);
  if (order !== 0x4949 && order !== 0x4d4d) return;
  const little = order === 0x4949;
  if (view.getUint16(2, little) !== 42) return;

  /** Where the entry for a tag starts, in the directory at `from`. */
  const find = (from: number, tag: number): number | undefined => {
    if (from + 2 > size) return;
    const count = view.getUint16(from, little);
    for (let i = 0; i < count; i++) {
      const entry = from + 2 + i * 12;
      if (entry + 12 > size) return;
      if (view.getUint16(entry, little) === tag) return entry;
    }
  };

  const pointer = find(view.getUint32(4, little), EXIF_DIRECTORY);
  if (pointer === undefined) return;
  const directory = view.getUint32(pointer + 8, little);
  for (const tag of DATE_TAGS) {
    const entry = find(directory, tag);
    if (entry === undefined) continue;
    const start = view.getUint32(entry + 8, little);
    if (view.getUint16(entry + 2, little) !== 2 || view.getUint32(entry + 4, little) < 19 || start + 19 > size) continue;
    let text = "";
    for (let i = 0; i < 19; i++) text += String.fromCharCode(view.getUint8(start + i));
    const date = parseDate(text);
    if (date !== undefined) return date;
  }
}

/** "2024:03:09 18:20:05", in the camera's own time. */
function parseDate(text: string): number | undefined {
  const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(text);
  if (!m) return;
  const [, year, month, day, hour, minute, second] = m.map(Number);
  if (year < 1900 || month < 1 || hour > 23 || minute > 59 || second > 59) return;
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  // A day or month that doesn't exist would roll over into another.
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return;
  return date.getTime();
}

/** The capture date of a picked file, else the file's own date, else now. */
export async function takenAt(file: Blob): Promise<number> {
  let date: number | undefined;
  try {
    date = exifDate(new Uint8Array(await file.slice(0, HEAD).arrayBuffer()));
  } catch {
    // Unreadable: the file's date will do.
  }
  const modified = (file as File).lastModified;
  return date ?? wallClock(modified > 0 ? modified : Date.now());
}
