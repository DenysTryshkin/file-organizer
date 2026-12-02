import fs from "node:fs/promises";
import path from "node:path";
import { EventEmitter } from "node:events";

export default class Scanner extends EventEmitter {
  async collectFiles(directory, files = []) {
    const entries = await fs.readdir(directory, {
      withFileTypes: true,
    });

    for (const entry of entries) {
      const fullPath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        await this.collectFiles(fullPath, files);
      } else if (entry.isFile()) {
        files.push(fullPath);
      }
    }

    return files;
  }

  async scan(directory) {
    const filePaths = await this.collectFiles(path.resolve(directory));

    this.emit("scan-start", {
      directory,
      totalFiles: filePaths.length,
    });

    const files = [];
    const byType = new Map();

    let totalSize = 0;

    const byAge = {
      last7Days: 0,
      last30Days: 0,
      olderThan90: 0,
    };

    const now = Date.now();
    const msPerDay = 1000 * 60 * 60 * 24;

    for (const filePath of filePaths) {
      const stats = await fs.stat(filePath);

      const extension = path.extname(filePath).toLowerCase() || "(other)";

      const ageDays = (now - stats.mtime.getTime()) / msPerDay;

      const fileData = {
        name: path.basename(filePath),
        path: filePath,
        size: stats.size,
        extension,
        modifiedAt: stats.mtime,
        ageDays,
      };

      files.push(fileData);
      totalSize += stats.size;

      if (!byType.has(extension)) {
        byType.set(extension, {
          count: 0,
          totalSize: 0,
        });
      }

      const typeStats = byType.get(extension);

      typeStats.count++;
      typeStats.totalSize += stats.size;

      if (ageDays <= 7) byAge.last7Days++;
      if (ageDays <= 30) byAge.last30Days++;
      if (ageDays > 90) byAge.olderThan90++;

      this.emit("file-found", fileData);
    }

    const largestFiles = [...files].sort((a, b) => b.size - a.size).slice(0, 3);

    const oldestFile = files.reduce((oldest, file) => {
      return !oldest || file.modifiedAt < oldest.modifiedAt ? file : oldest;
    }, null);

    const statistics = {
      totalFiles: files.length,
      totalSize,
      byType,
      byAge,
      largestFiles,
      oldestFile,
    };

    this.emit("scan-complete", statistics);

    return statistics;
  }
}
