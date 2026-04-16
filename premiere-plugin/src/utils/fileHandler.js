'use strict';

/**
 * FileHandler – wraps UXP storage API for reading, writing, and browsing files.
 */
export class FileHandler {
  /**
   * Open a folder picker dialog and return the chosen directory path.
   * @returns {string|null}
   */
  static async browseDirectory() {
    const { storage } = require('uxp').storage;
    const folder = await storage.localFileSystem.getFolder();
    return folder ? folder.nativePath : null;
  }

  /**
   * Write a text file to `dir/filename`.
   * @param {string} dir
   * @param {string} filename
   * @param {string} content
   * @returns {string}  native path of saved file
   */
  static async writeFile(dir, filename, content) {
    const { storage } = require('uxp').storage;

    let folder;
    if (dir) {
      folder = await storage.localFileSystem.getEntryWithUrl(`file://${dir}`);
    } else {
      folder = await storage.localFileSystem.getTemporaryFolder();
    }

    const file = await folder.createFile(filename, { overwrite: true });
    await file.write(content, { format: storage.formats.utf8 });
    return file.nativePath;
  }

  /**
   * Delete a file silently (used to remove temp audio exports).
   */
  static async deleteFile(filePath) {
    try {
      const { storage } = require('uxp').storage;
      const file = await storage.localFileSystem.getEntryWithUrl(`file://${filePath}`);
      await file.delete();
    } catch {
      // Ignore deletion errors
    }
  }

  /**
   * Returns the OS temp directory path (best-effort in UXP).
   */
  static getTempDir() {
    if (typeof process !== 'undefined' && process.env.TMPDIR) return process.env.TMPDIR;
    if (typeof process !== 'undefined' && process.env.TEMP) return process.env.TEMP;
    // UXP fallback
    try {
      const { storage } = require('uxp').storage;
      return storage.localFileSystem.getTemporaryFolder().nativePath || '/tmp';
    } catch {
      return '/tmp';
    }
  }

  /**
   * Read a text file and return its content.
   */
  static async readTextFile(filePath) {
    const { storage } = require('uxp').storage;
    const file = await storage.localFileSystem.getEntryWithUrl(`file://${filePath}`);
    return file.read({ format: storage.formats.utf8 });
  }
}
