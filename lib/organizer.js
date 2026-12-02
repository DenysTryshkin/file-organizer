import fs from "node:fs/promises";
import { createReadStream, constants } from "node:fs";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import { EventEmitter } from "node:events";
import Scanner from "./scanner.js";

const categories = {
  Documents: [".pdf", ".docx", ".doc", ".txt", ".md", ".xlsx", ".pptx"],
  Images: [".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".bmp"],
  Archives: [".zip", ".rar", ".tar", ".gz", ".7z"],
  Code: [".js", ".py", ".java", ".cpp", ".html", ".css", ".json"],
  Videos: [".mp4", ".avi", ".mkv", ".mov", ".webm"],
  Other: [],
};

const LARGE_FILE_SIZE = 10 * 1024 * 1024;

export default class Organizer extends EventEmitter {
  getCategory(filePath) {
    const extension = path.extname(filePath).toLowerCase();

    for (const [category, extensions] of Object.entries(categories)) {
      if (extensions.includes(extension)) {
        return category;
      }
    }

    return "Other";
  }

  isInside(parent, child) {
    const relative = path.relative(parent, child);

    return (
      relative === "" ||
      (relative !== ".." &&
        !relative.startsWith(`..${path.sep}`) &&
        !path.isAbsolute(relative))
    );
  }

  async copyFile(sourcePath, targetPath, size) {
    if (size < LARGE_FILE_SIZE) {
      await fs.copyFile(sourcePath, targetPath, constants.COPYFILE_EXCL);

      return;
    }

    const handle = await fs.open(targetPath, "wx");

    try {
      await pipeline(createReadStream(sourcePath), handle.createWriteStream());
    } catch (error) {
      await handle.close();
      await fs.unlink(targetPath);
      throw error;
    }
  }

  async copyWithUniqueName(sourcePath, targetDirectory, size) {
    const { name, ext } = path.parse(sourcePath);

    let counter = 0;

    while (true) {
      const fileName =
        counter === 0 ? `${name}${ext}` : `${name}(${counter})${ext}`;

      const targetPath = path.join(targetDirectory, fileName);

      try {
        await this.copyFile(sourcePath, targetPath, size);

        return targetPath;
      } catch (error) {
        if (error.code !== "EEXIST") {
          throw error;
        }

        counter++;
      }
    }
  }

  async organize(directory, outputDirectory) {
    const source = await fs.realpath(directory);
    let target = path.resolve(outputDirectory);

    if (this.isInside(source, target)) {
      throw new Error("Output directory must be outside the source directory.");
    }

    const scanner = new Scanner();
    const filePaths = await scanner.collectFiles(source);

    await fs.mkdir(target, { recursive: true });

    target = await fs.realpath(target);

    if (this.isInside(source, target)) {
      throw new Error("Output directory must be outside the source directory.");
    }

    const summary = {};

    let totalCopied = 0;
    let totalSize = 0;

    this.emit("organize-start", {
      directory: source,
      outputDirectory: target,
      totalFiles: filePaths.length,
    });

    for (const category of Object.keys(categories)) {
      const folderPath = path.join(target, category);

      if (this.isInside(source, folderPath)) {
        throw new Error(
          "Category directory must be outside the source directory.",
        );
      }

      await fs.mkdir(folderPath, { recursive: true });

      if ((await fs.realpath(folderPath)) !== folderPath) {
        throw new Error(`Invalid category directory: ${folderPath}`);
      }

      summary[category] = 0;

      this.emit("folder-created", {
        category,
        path: folderPath,
      });
    }

    for (const filePath of filePaths) {
      try {
        const stats = await fs.stat(filePath);

        const category = this.getCategory(filePath);
        const targetDirectory = path.join(target, category);

        this.emit("copy-start", {
          path: filePath,
          category,
        });

        const targetPath = await this.copyWithUniqueName(
          filePath,
          targetDirectory,
          stats.size,
        );

        summary[category]++;
        totalCopied++;
        totalSize += stats.size;

        this.emit("copy-complete", {
          sourcePath: filePath,
          targetPath,
          category,
          size: stats.size,
        });
      } catch (error) {
        this.emit("copy-error", {
          path: filePath,
          error,
        });

        throw error;
      }
    }

    const results = {
      summary,
      totalCopied,
      totalSize,
      outputDirectory: target,
    };

    this.emit("organize-complete", results);

    return results;
  }
}
