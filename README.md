# File Organizer CLI

A Node.js command-line application for analyzing,
organizing, and cleaning up files in directories.

The project demonstrates practical usage of Node.js
built-in modules, asynchronous programming, streams,
cryptographic hashing, and event-driven architecture.

## Features

- Recursive directory scanning.
- Detailed file statistics.
- Duplicate detection using SHA-256 hashing.
- File organization by category.
- File name conflict resolution.
- Stream-based processing of large files.
- Cleanup of outdated files.
- Safe dry-run mode.
- Real-time progress bars.
- Event-driven architecture.
- File system error handling.

## Technologies

- Node.js
- JavaScript (ES Modules)
- File System (fs)
- Path
- Crypto
- Streams
- EventEmitter
- Promises and async/await

## Requirements

- Node.js 22 or newer (recommended)
- npm

No external dependencies are required.

## Installation

Navigate to the project directory:

```bash
cd file-organizer
```

Check your Node.js and npm versions:

```bash
node -v
npm -v
```

The application uses only built-in Node.js modules,
so no additional packages need to be installed.

## Test Directory

To create a sample directory for testing, run:

```bash
mkdir -p test-files
touch test-files/example.txt
```

You can also use any existing directory on your system.

## Usage

The application supports four commands:

| Command    | Description                       |
| ---------- | --------------------------------- |
| scan       | Analyze directory contents        |
| duplicates | Find files with identical content |
| organize   | Copy and categorize files         |
| cleanup    | Find and delete outdated files    |

### 1. Scan

Recursively scans a directory and displays detailed
statistics about its files.

```bash
node file-organizer.js scan ./test-files
```

Using npm:

```bash
npm run scan -- ./test-files
```

The report includes:

- Total number of files.
- Total file size.
- File count and size by extension.
- Files modified within the last 7 days.
- Files modified within the last 30 days.
- Files older than 90 days.
- Three largest files.
- Oldest file.

The 7-day and 30-day age groups are cumulative.

### 2. Duplicates

Finds files with identical content using SHA-256 hashes.

```bash
node file-organizer.js duplicates ./test-files
```

Using npm:

```bash
npm run duplicates -- ./test-files
```

Files are processed using readable streams to avoid
loading their entire contents into memory.

The report includes:

- Duplicate groups.
- SHA-256 hashes.
- Absolute file paths.
- Number of copies.
- Individual file sizes.
- Total wasted space.

Wasted space is calculated using the following formula:

```text
wastedSpace = fileSize × (numberOfCopies - 1)
```

This command does not modify or delete files.

### 3. Organize

Copies files from a source directory into categorized
folders within a target directory.

```bash
node file-organizer.js organize ./test-files --output ./organized
```

Using npm:

```bash
npm run organize -- ./test-files --output ./organized
```

Arguments:

| Argument  | Description               |
| --------- | ------------------------- |
| directory | Source directory          |
| --output  | Required target directory |

Files are organized into the following categories:

| Category  | Extensions                                 |
| --------- | ------------------------------------------ |
| Documents | .pdf, .docx, .doc, .txt, .md, .xlsx, .pptx |
| Images    | .png, .jpg, .jpeg, .gif, .svg, .webp, .bmp |
| Archives  | .zip, .rar, .tar, .gz, .7z                 |
| Code      | .js, .py, .java, .cpp, .html, .css, .json  |
| Videos    | .mp4, .avi, .mkv, .mov, .webm              |
| Other     | Unrecognized extensions                    |

Files smaller than 10 MiB are copied using fs.copyFile().

Files of 10 MiB or larger are copied using streams
and pipeline().

Existing files are never overwritten by the normal
copy operation. File name conflicts are resolved
by adding numeric suffixes:

```text
file.pdf
file(1).pdf
file(2).pdf
```

Original files remain unchanged.

The output directory must be outside the source directory.

### 4. Cleanup

Finds files older than a specified number of days,
based on their last modification date.

#### Dry-run mode

```bash
node file-organizer.js cleanup ./test-files --older-than 90
```

Using npm:

```bash
npm run cleanup -- ./test-files --older-than 90
```

Displays outdated files and their total size without
deleting anything.

#### Confirmed deletion

```bash
node file-organizer.js cleanup ./test-files --older-than 90 --confirm
```

Using npm:

```bash
npm run cleanup -- ./test-files --older-than 90 --confirm
```

Arguments:

| Argument     | Description                             |
| ------------ | --------------------------------------- |
| directory    | Directory to analyze                    |
| --older-than | Required positive age threshold in days |
| --confirm    | Enables actual file deletion            |

**Warning:** Files deleted using --confirm are not
moved to the Trash. Always review the dry-run results
before confirming deletion.

## Project Structure

```text
file-organizer/
├── .gitignore
├── package.json
├── README.md
├── file-organizer.js
└── lib/
    ├── scanner.js
    ├── duplicates.js
    ├── organizer.js
    └── cleanup.js
```

| File              | Responsibility                                       |
| ----------------- | ---------------------------------------------------- |
| file-organizer.js | CLI arguments, command routing, reports and progress |
| scanner.js        | Recursive scanning and file statistics               |
| duplicates.js     | SHA-256 hashing and duplicate detection              |
| organizer.js      | File categorization and copying                      |
| cleanup.js        | Detection and deletion of outdated files             |
| package.json      | Project configuration and npm scripts                |
| .gitignore        | Git exclusion rules                                  |

## Architecture

The application follows an event-driven architecture.

Each command is implemented as a separate class
that extends EventEmitter:

- Scanner
- DuplicateFinder
- Organizer
- Cleanup

The CLI subscribes to events emitted by these classes
to display progress and operation results.

This separates business logic from the presentation layer.

### Events

| Class           | Events                                                                                   |
| --------------- | ---------------------------------------------------------------------------------------- |
| Scanner         | scan-start, file-found, scan-complete                                                    |
| DuplicateFinder | search-start, file-processed, duplicates-found                                           |
| Organizer       | organize-start, folder-created, copy-start, copy-complete, copy-error, organize-complete |
| Cleanup         | cleanup-start, file-found, cleanup-preview, file-deleted, cleanup-complete               |

## Error Handling

File system operations are handled using async/await,
try/catch blocks, and centralized error handling.

Supported error codes include:

| Code    | Description                 |
| ------- | --------------------------- |
| ENOENT  | File or directory not found |
| EACCES  | Permission denied           |
| EPERM   | Operation not permitted     |
| ENOTDIR | Path is not a directory     |
| EEXIST  | File already exists         |
| ENOSPC  | Insufficient disk space     |
| EROFS   | Read-only file system       |

Invalid commands and arguments are also handled.

The application returns exit code 1 when an operation fails.

If a file system error occurs during processing,
the operation stops. Previously completed copying
or deletion operations are not rolled back.

## Safety

- Scan and duplicates commands do not modify files.
- Organize preserves source files.
- Existing destination files are protected from overwriting.
- Cleanup uses dry-run mode by default.
- Actual deletion requires the --confirm flag.
- File metadata is checked again before deletion.
- Symbolic link entries are skipped during recursive scanning.

## Testing

The application was manually tested using a dedicated
test directory.

Verified scenarios include:

- Recursive directory scanning.
- File size calculations.
- Duplicate detection.
- SHA-256 hash generation.
- File categorization.
- File name conflict resolution.
- Copying a 10 MiB file using streams.
- Binary comparison of original and copied files.
- Cleanup dry-run mode.
- Confirmed file deletion.
- Invalid directory paths.
- Unknown commands.
- Missing and invalid arguments.

Permission errors and disk-space errors are handled
in the implementation but were not manually reproduced.

## Author

Denys Tryshkin

Software Engineering and Artificial Intelligence
