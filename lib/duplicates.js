import fs from "node:fs";
import fsp from "node:fs/promises";
import crypto from "node:crypto";
import path from "node:path";
import { EventEmitter } from "node:events";
import Scanner from "./scanner.js";

export default class DuplicateFinder extends EventEmitter {
  calculateHash(filePath) {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash("sha256");
      const stream = fs.createReadStream(filePath);

      stream.on("data", (chunk) => {
        hash.update(chunk);
      });

      stream.on("end", () => {
        resolve(hash.digest("hex"));
      });

      stream.on("error", reject);
    });
  }

  async findDuplicates(directory) {
    const scanner = new Scanner();

    const filePaths = await scanner.collectFiles(path.resolve(directory));

    const hashMap = new Map();

    this.emit("search-start", {
      directory,
      totalFiles: filePaths.length,
    });

    for (const filePath of filePaths) {
      const stats = await fsp.stat(filePath);
      const hash = await this.calculateHash(filePath);

      if (!hashMap.has(hash)) {
        hashMap.set(hash, []);
      }

      hashMap.get(hash).push({
        path: filePath,
        size: stats.size,
      });

      this.emit("file-processed", {
        path: filePath,
        hash,
      });
    }

    const groups = [];
    let totalWastedSpace = 0;

    for (const [hash, files] of hashMap) {
      if (files.length > 1) {
        const wastedSpace = files[0].size * (files.length - 1);

        groups.push({
          hash,
          files,
          wastedSpace,
        });

        totalWastedSpace += wastedSpace;
      }
    }

    const results = {
      groups,
      totalWastedSpace,
    };

    this.emit("duplicates-found", results);

    return results;
  }
}
