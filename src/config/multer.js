import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { fileURLToPath } from "url";

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
export const uploadsDirectory = path.resolve(
  process.env.UPLOADS_DIR || path.join(moduleDirectory, "../../uploads")
);

fs.mkdirSync(uploadsDirectory, { recursive: true });

// storage config
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDirectory);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`;
    cb(null, uniqueName);
  },
});

// file filter (VERY IMPORTANT for security)
const fileFilter = (req, file, cb) => {
  const allowedExtensions = new Set([".jpg", ".jpeg", ".png"]);
  const allowedMimeTypes = new Set(["image/jpeg", "image/png"]);
  const extname = allowedExtensions.has(path.extname(file.originalname).toLowerCase());
  const mimetype = allowedMimeTypes.has(file.mimetype.toLowerCase());

  if (mimetype && extname) {
    return cb(null, true);
  } else {
    const error = new Error("Only JPEG and PNG images are allowed");
    error.statusCode = 415;
    cb(error, false);
  }
};

// limits (prevent large uploads attack)
export const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB
});
