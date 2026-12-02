import Scanner from "./lib/scanner.js";
import DuplicateFinder from "./lib/duplicates.js";
import Organizer from "./lib/organizer.js";
import Cleanup from "./lib/cleanup.js";

const [command, directory, ...options] = process.argv.slice(2);

// Format file size
function formatSize(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 ** 2) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  if (bytes < 1024 ** 3) {
    return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  }

  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

// Draw progress bar
function drawProgressBar(current, total, width = 20) {
  const percentage = total === 0 ? 0 : current / total;
  const filled = Math.round(percentage * width);

  const bar = "█".repeat(filled) + "░".repeat(width - filled);

  return `${bar} ${current}/${total}`;
}

// Print scan results
function printScanResults(stats) {
  console.log("\n📊 Scan Results:");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

  console.log(`Total files: ${stats.totalFiles}`);
  console.log(`Total size: ${formatSize(stats.totalSize)}`);

  console.log("\nBy File Type:");

  for (const [extension, data] of stats.byType) {
    console.log(
      `  ${extension}: ${data.count} files, ${formatSize(data.totalSize)}`,
    );
  }

  console.log("\nFile Age:");

  console.log(`  Last 7 days: ${stats.byAge.last7Days}`);
  console.log(`  Last 30 days: ${stats.byAge.last30Days}`);
  console.log(`  Older than 90: ${stats.byAge.olderThan90}`);

  console.log("\nLargest files:");

  stats.largestFiles.forEach((file, index) => {
    console.log(`  ${index + 1}. ${file.name} — ${formatSize(file.size)}`);
  });

  if (stats.oldestFile) {
    console.log(
      `\nOldest file: ${stats.oldestFile.name} ` +
        `(modified ${Math.floor(stats.oldestFile.ageDays)} days ago)`,
    );
  } else {
    console.log("\nOldest file: none");
  }
}

// Print duplicate results
function printDuplicateResults(results) {
  const { groups, totalWastedSpace } = results;

  console.log(
    `Found ${groups.length} duplicate groups ` +
      `(${formatSize(totalWastedSpace)} wasted)`,
  );

  groups.forEach((group, index) => {
    console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

    console.log(
      `Group ${index + 1} ` +
        `(${group.files.length} copies, ` +
        `${formatSize(group.files[0].size)} each):`,
    );

    console.log(`SHA-256: ${group.hash}`);

    for (const file of group.files) {
      console.log(`  📄 ${file.path}`);
    }

    console.log(`Wasted space: ${formatSize(group.wastedSpace)}`);
  });

  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

  console.log(`💾 Total wasted space: ${formatSize(totalWastedSpace)}`);
}

// Validate required arguments
if (!command || !directory) {
  console.error("Error: Command and directory are required.");
  process.exit(1);
}

// Command routing
try {
  switch (command) {
    // SCAN
    case "scan": {
      const scanner = new Scanner();

      let processed = 0;
      let total = 0;

      scanner.on("scan-start", (data) => {
        total = data.totalFiles;

        console.log(`📂 Scanning: ${data.directory}`);
      });

      scanner.on("file-found", () => {
        processed++;

        process.stdout.write(
          `\rProcessing... ${drawProgressBar(processed, total)} files`,
        );
      });

      scanner.on("scan-complete", (statistics) => {
        console.log();
        printScanResults(statistics);
      });

      await scanner.scan(directory);

      break;
    }

    // DUPLICATES
    case "duplicates": {
      const finder = new DuplicateFinder();

      let processed = 0;
      let total = 0;

      finder.on("search-start", (data) => {
        total = data.totalFiles;

        console.log(`🔍 Searching for duplicates in: ${data.directory}`);
      });

      finder.on("file-processed", () => {
        processed++;

        process.stdout.write(
          `\rCalculating hashes... ${drawProgressBar(processed, total)} files`,
        );
      });

      finder.on("duplicates-found", (results) => {
        console.log("\n");
        printDuplicateResults(results);
      });

      await finder.findDuplicates(directory);

      break;
    }

    // ORGANIZE

    case "organize": {
      if (
        options.length !== 2 ||
        options[0] !== "--output" ||
        !options[1] ||
        options[1].startsWith("--")
      ) {
        throw new Error("Usage: organize <directory> --output <directory>");
      }

      const outputDirectory = options[1];

      const organizer = new Organizer();

      let processed = 0;
      let total = 0;

      organizer.on("organize-start", (data) => {
        total = data.totalFiles;

        console.log(`📦 Organizing: ${data.directory}`);
        console.log(`Target: ${data.outputDirectory}`);

        console.log("\nCreating folders...");
      });

      organizer.on("folder-created", (data) => {
        console.log(`  ✓ ${data.category}/`);
      });

      organizer.on("copy-start", () => {
        process.stdout.write(
          `\rCopying files... ${drawProgressBar(processed, total)}`,
        );
      });

      organizer.on("copy-complete", () => {
        processed++;

        process.stdout.write(
          `\rCopying files... ${drawProgressBar(processed, total)}`,
        );
      });

      organizer.on("copy-error", (data) => {
        console.error(`\nFailed to copy: ${data.path}`);
      });

      organizer.on("organize-complete", (results) => {
        console.log("\n\n✅ Organization complete!");

        console.log("\nSummary:");

        for (const [category, count] of Object.entries(results.summary)) {
          console.log(
            `  ${category}: ${count} files → ` +
              `${results.outputDirectory}/${category}/`,
          );
        }

        console.log(
          `\nTotal copied: ${results.totalCopied} files ` +
            `(${formatSize(results.totalSize)})`,
        );
      });

      await organizer.organize(directory, outputDirectory);

      break;
    }

    // CLEANUP

    case "cleanup": {
      if (
        (options.length !== 2 && options.length !== 3) ||
        options[0] !== "--older-than" ||
        !options[1] ||
        (options.length === 3 && options[2] !== "--confirm")
      ) {
        throw new Error(
          "Usage: cleanup <directory> --older-than <days> [--confirm]",
        );
      }

      const threshold = Number(options[1]);
      const confirm = options.includes("--confirm");

      if (!Number.isFinite(threshold) || threshold <= 0) {
        throw new Error("--older-than must be a positive number.");
      }

      const cleanup = new Cleanup();

      cleanup.on("cleanup-start", (data) => {
        console.log(`🧹 Cleanup: ${data.directory}`);

        console.log(`Looking for files older than ${data.threshold} days...`);
      });

      cleanup.on("cleanup-preview", (data) => {
        console.log(`\nFound ${data.totalFiles} files to delete:`);
        console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

        for (const file of data.files) {
          console.log(`\n${file.path}`);
          console.log(`  Size: ${formatSize(file.size)}`);

          console.log(
            `  Modified: ${Math.floor(file.ageDays)} days ago ` +
              `(${file.modifiedAt.toISOString().slice(0, 10)})`,
          );
        }

        console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

        console.log(
          `Total: ${data.totalFiles} files ` +
            `(${formatSize(data.totalSize)})`,
        );

        if (data.confirm && data.totalFiles > 0) {
          console.log(
            `\n⚠️ DELETING ${data.totalFiles} files. ` +
              "This action cannot be undone!",
          );
        }
      });

      cleanup.on("file-deleted", (data) => {
        process.stdout.write(
          `\rDeleting... ${drawProgressBar(
            data.deletedFiles,
            data.totalFiles,
          )}`,
        );
      });

      cleanup.on("cleanup-complete", (results) => {
        if (results.dryRun) {
          console.log("\n⚠️ DRY RUN MODE: No files were deleted.");

          console.log(
            "To actually delete these files, run with --confirm flag.",
          );
        } else {
          console.log("\n\n✅ Cleanup complete!");

          console.log(
            `Deleted: ${results.deletedFiles} files ` +
              `(${formatSize(results.freedSpace)} freed)`,
          );
        }
      });

      await cleanup.cleanup(directory, threshold, confirm);

      break;
    }

    // UNKNOWN COMMAND
    default:
      console.error(`Unknown command: ${command}`);
      process.exitCode = 1;
  }
} catch (error) {
  switch (error.code) {
    case "ENOENT":
      console.error(
        `❌ File or directory not found: ${error.path || directory}`,
      );
      break;

    case "EACCES":
    case "EPERM":
      console.error(`❌ Permission denied: ${error.path || directory}`);
      break;

    case "ENOTDIR":
      console.error(`❌ Not a directory: ${error.path || directory}`);
      break;

    case "ENOSPC":
      console.error("❌ Not enough disk space.");
      break;

    case "EROFS":
      console.error("❌ File system is read-only.");
      break;

    default:
      console.error(`❌ Error: ${error.message}`);
  }

  process.exitCode = 1;
}
