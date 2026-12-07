/*
 * MOTD Ecosystem Map — image compression
 *
 * Images are shrunk before they are stored, so many worlds fit in browser storage and
 * sync quickly: the longest side is limited to MAX_SIDE pixels and the picture is re-encoded as
 * WebP (JPEG where the browser cannot write WebP; PNG keeps transparency in that case).
 * A small image is kept as it is when re-encoding would not make it smaller.
 */
const ImageTools = (() => {
  const MAX_SIDE = 1024;
  const QUALITY = 0.82;

  function readAsDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Image could not be decoded"));
      image.src = src;
    });
  }

  function mimeOf(dataUrl) {
    const match = /^data:([^;,]+)/.exec(dataUrl);
    return match ? match[1] : "";
  }

  // Accepts a File/Blob or a data URL. Resolves to a data URL. World map pictures pass a larger
  // maxSide (2048) than creature images.
  async function compress(input, maxSide = MAX_SIDE) {
    const original = typeof input === "string" ? input : await readAsDataUrl(input);
    const image = await loadImage(original);
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) throw new Error("Image has no size");

    const scale = Math.min(1, maxSide / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);

    let output = canvas.toDataURL("image/webp", QUALITY);
    if (!output.startsWith("data:image/webp")) {
      const mayHaveTransparency = /png|gif|webp|svg/.test(mimeOf(original));
      output = mayHaveTransparency ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", QUALITY);
    }
    // Never make an already small image bigger.
    if (scale === 1 && output.length >= original.length && !/svg/.test(mimeOf(original))) return original;
    return output;
  }

  return { compress, MAX_SIDE };
})();
