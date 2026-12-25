// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// Shrinks a photo on the phone before sending: quicker on mobile data, and the picture is redrawn,
// so the place and time the phone hides inside it are left behind.
export async function shrink(file, most = 1280) {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, most / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.7));
  if (!blob) throw new Error("That photo couldn't be read. Take it again.");
  return { blob, preview: canvas.toDataURL('image/jpeg', 0.5) };
}
