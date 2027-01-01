// Files added to a consultation. Any type is allowed.
const MB = 1024 * 1024;
export const MAX_CONSULTATION_FILES = 5;

// The live server turns away anything over 1MB in one save, form included.
// Raise this only after raising client_max_body_size in the server's nginx settings.
export const MAX_TOTAL_BYTES = Math.floor(0.9 * MB);

// Tried in order until the picture is small enough
const PICTURE_STEPS = [[2000, 0.85], [1600, 0.8], [1400, 0.7], [1200, 0.6], [1000, 0.5], [800, 0.4]];

const isPicture = (file) => /^image\//i.test(file.type || '') && !/svg/i.test(file.type);
const totalOf = (files) => files.reduce((sum, file) => sum + file.size, 0);

const drawSmaller = async (picture, maxSide, quality) => {
  const scale = Math.min(1, maxSide / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
};

/** A smaller copy of the picture, or the same file if the browser cannot read it. */
export const shrinkPicture = async (file, maxBytes) => {
  if (file.size <= maxBytes) return file;
  let picture;
  try {
    picture = await createImageBitmap(file);
  } catch {
    return file;
  }
  try {
    let smallest = file;
    for (const [maxSide, quality] of PICTURE_STEPS) {
      const blob = await drawSmaller(picture, maxSide, quality);
      if (blob && blob.size < smallest.size) {
        smallest = new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' });
      }
      if (smallest.size <= maxBytes) break;
    }
    return smallest;
  } finally {
    picture.close?.();
  }
};

/**
 * The files ready to send, with large pictures made smaller so that everything fits in one save.
 * Throws an error the user can read if they still do not fit.
 */
export const fitConsultationFiles = async (files, shrink = shrinkPicture) => {
  if (files.length > MAX_CONSULTATION_FILES) {
    throw new Error(`You can add up to ${MAX_CONSULTATION_FILES} files at a time.`);
  }
  const empty = files.find((file) => file.size === 0);
  if (empty) throw new Error(`"${empty.name}" is empty. Choose a different file.`);
  if (totalOf(files) <= MAX_TOTAL_BYTES) return files;

  let room = MAX_TOTAL_BYTES - totalOf(files.filter((file) => !isPicture(file)));
  // Smallest first, so what a small picture leaves over goes to the bigger ones
  const pictures = files.filter(isPicture).sort((a, b) => a.size - b.size);
  const ready = new Map();
  for (const [index, file] of pictures.entries()) {
    const smaller = await shrink(file, Math.max(0, room / (pictures.length - index)));
    ready.set(file, smaller);
    room -= smaller.size;
  }
  if (room < 0) {
    throw new Error(
      pictures.length
        ? 'These files are too large to save together. Remove one, or use smaller files.'
        : 'Files can be up to 900KB in total. Use a smaller file, or take a picture of the page instead.'
    );
  }
  return files.map((file) => ready.get(file) || file);
};

/** The file's name as the server sent it. */
export const nameFromHeader = (header, fallback) => {
  const encoded = header?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      // Use the plain name below
    }
  }
  return header?.match(/filename="(.+?)"/i)?.[1] || header?.match(/filename=([^;]+)/i)?.[1]?.trim() || fallback;
};
