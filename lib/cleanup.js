import fs from "node:fs/promises";
import path from "node:path";
import { EventEmitter } from "node:events";
import Scanner from "./scanner.js";

export default class Cleanup extends EventEmitter {
  async cleanup(directory, threshold, confirm = false) {
    if (!Number.isFinite(threshold) || threshold <= 0) {
      throw new Error("Age threshold must be a positive number.");
    }

    const scanner = new Scanner();

    const filePaths = await scanner.collectFiles(path.resolve(directory));

    const filesToDelete = [];
    const now = Date.now();
    const msPerDay = 1000 * 60 * 60 * 24;

    let totalSize = 0;

    this.emit("cleanup-start", {
      directory,
      threshold,
      confirm,
    });

    for (const filePath of filePaths) {
      const stats = await fs.stat(filePath);

      const ageDays = (now - stats.mtime.getTime()) / msPerDay;

      if (ageDays > threshold) {
        const fileData = {
          name: path.basename(filePath),
          path: filePath,
          size: stats.size,
          modifiedAt: stats.mtime,
          ageDays,
        };

        filesToDelete.push(fileData);
        totalSize += stats.size;

        this.emit("file-found", fileData);
      }
    }

    this.emit("cleanup-preview", {
      files: filesToDelete,
      totalFiles: filesToDelete.length,
      totalSize,
      confirm,
    });

    let deletedFiles = 0;
    let freedSpace = 0;

    if (confirm) {
      for (const file of filesToDelete) {
        const currentStats = await fs.lstat(file.path);

        if (
          !currentStats.isFile() ||
          currentStats.mtime.getTime() !== file.modifiedAt.getTime() ||
          currentStats.size !== file.size
        ) {
          throw new Error(`File changed since scanning: ${file.path}`);
        }

        await fs.unlink(file.path);

        deletedFiles++;
        freedSpace += file.size;

        this.emit("file-deleted", {
          path: file.path,
          size: file.size,
          deletedFiles,
          totalFiles: filesToDelete.length,
        });
      }
    }

    const results = {
      dryRun: !confirm,
      totalFiles: filesToDelete.length,
      totalSize,
      deletedFiles,
      freedSpace,
    };

    this.emit("cleanup-complete", results);

    return results;
  }
}
