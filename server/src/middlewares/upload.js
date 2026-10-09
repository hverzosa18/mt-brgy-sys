import multer from 'multer';
import { UPLOAD_MAX_BYTES } from '@brgy/shared';

/**
 * Single-file multipart upload held in memory (max 5 MB) so the bytes can be
 * type-checked before anything touches the disk. Field name: `file`.
 */
export const singleUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: UPLOAD_MAX_BYTES, files: 1, fields: 5 },
}).single('file');
