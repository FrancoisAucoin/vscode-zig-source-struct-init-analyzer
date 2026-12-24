//    Copyright 2026 François Aucoin <frank@aucoinstats.com>
//    Licensed under the Apache License, Version 2.0 (the "License");
//    you may not use this file except in compliance with the License.
//    You may obtain a copy of the License at
//
//        http://www.apache.org/licenses/LICENSE-2.0
//
//    Unless required by applicable law or agreed to in writing, software
//    distributed under the License is distributed on an "AS IS" BASIS
//    WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
//    See the License for the specific language governing permissions and
//    limitations under the License.

import * as tar from "tar";
import * as fs from "node:fs/promises";

const ARCHIVE_URL = "https://github.com/FrancoisAucoin/zig-source-struct-init-analyzer/releases/download/v0.17.2/zssia-v0.17.2-emscripten-wasm32-nodejs.tar.gz";
const DIR_NAME = "wasm";
const FILE_NAME_MJS = "zssia_lib.mjs";
const FILE_NAME_WORKER = "worker.mjs";
const FILE_NAME_WASM = "zssia_lib.wasm";
const FILE_NAME_TYPES = "types.d.ts";

console.log(`Downloading '${ARCHIVE_URL}'...`);
const response = await fetch(ARCHIVE_URL);

if (!response.ok) {
    console.error(`Failed to download archive (status code = ${response.status})`);
    process.exit(1);
}

const data = await response.arrayBuffer();
console.log(`Downloaded ${data.byteLength} bytes (status code = ${response.status})`);

const logExtractedFileName = (fileName /** @type {string} */) => {
    console.log(`Extracted and saved '${fileName}'`);
};

await fs.mkdir(`./${DIR_NAME}`, { recursive: true });

console.log(`Extracting and saving relevant files...`);
for await (const entry of tar.entries(data)) {
    if (entry.path.endsWith(FILE_NAME_MJS)) {
        const fileName = `${DIR_NAME}/${FILE_NAME_MJS}`;
        await fs.writeFile(fileName, await entry.text());
        logExtractedFileName(fileName);
    } else if (entry.path.endsWith(FILE_NAME_WORKER)) {
        const fileName = `${DIR_NAME}/${FILE_NAME_WORKER}`;
        await fs.writeFile(fileName, await entry.text());
        logExtractedFileName(fileName);
    } else if (entry.path.endsWith(FILE_NAME_WASM)) {
        const fileName = `${DIR_NAME}/${FILE_NAME_WASM}`;
        await fs.writeFile(fileName, await entry.bytes());
        logExtractedFileName(fileName);
    } else if (entry.path.endsWith(FILE_NAME_TYPES)) {
        const fileName = `${DIR_NAME}/${FILE_NAME_TYPES}`;
        await fs.writeFile(fileName, await entry.text());
        logExtractedFileName(fileName);
    }
}

process.exit(0);
