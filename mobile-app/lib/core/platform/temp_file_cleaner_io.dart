import 'dart:io';

/// SEC-10: Overwrite/delete temporary camera or OCR image files immediately after upload.
Future<void> deleteTempFileSafely(String path) async {
  if (path.isEmpty) return;
  try {
    final File f = File(path);
    if (await f.exists()) {
      await f.delete();
    }
  } catch (_) {}
}
