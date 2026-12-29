const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const imagesDir = path.join(process.cwd(), 'public', 'images');

async function processImages() {
  if (!fs.existsSync(imagesDir)) {
    console.log('Images dir not found:', imagesDir);
    return;
  }

  const files = fs.readdirSync(imagesDir);
  for (const file of files) {
    if (file.endsWith('.jpg') || file.endsWith('.jpeg') || file.endsWith('.png')) {
      const ext = path.extname(file);
      const baseName = path.basename(file, ext);
      const filePath = path.join(imagesDir, file);

      try {
        // Mobile version (width 640)
        const mobileOut = path.join(imagesDir, `${baseName}-mobile.webp`);
        await sharp(filePath)
          .resize({ width: 640, withoutEnlargement: true })
          .webp({ quality: 80 })
          .toFile(mobileOut);
        console.log(`Generated: ${baseName}-mobile.webp`);

        // Desktop version (width 1280)
        const desktopOut = path.join(imagesDir, `${baseName}-desktop.webp`);
        await sharp(filePath)
          .resize({ width: 1280, withoutEnlargement: true })
          .webp({ quality: 84 })
          .toFile(desktopOut);
        console.log(`Generated: ${baseName}-desktop.webp`);
      } catch (err) {
        console.error(`Error processing ${file}:`, err);
      }
    }
  }
}

processImages().then(() => console.log('WebP generation complete.'));
