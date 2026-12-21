# Zig Extra Symbols (VS Code Extension)

This is an experimental VS Code extension that contributes symbol information for Zig structure initializations and arrays of such structures.

The extension depends on the official [vscode-zig extension](https://codeberg.org/ziglang/vscode-zig) for Zig and ZON language support, and attempts to complement the symbols contributed by [zigtools/zls](https://github.com/zigtools/zls) (an implementation of the LSP for Zig).

I created this extension because I wanted to get something similar (in Zig) to VS Code's TypeScript symbol support for object declarations, which I personally very much like.

Under the hood, this extension bundles and uses the [Emscripten Wasm32 (for Node.js) release (v0.17.1)](https://github.com/FrancoisAucoin/zig-source-struct-init-analyzer/releases/tag/v0.17.1) of my [Zig Source Structure Initialization Analyzer](https://github.com/FrancoisAucoin/zig-source-struct-init-analyzer) project for extracting the symbols from Zig and ZON documents, requiring no separate tools to be installed, making the extension self-contained, as far as symbol extraction goes.

## Preview

![Zig Extra Symbols VS Code Extension Preview](assets/zig-extra-symbols-extension-preview.gif)

## Features

* Provides symbols for Zig and ZON structure initializations, similar to VS Code's TypeScript support for object declarations.
* In an effort to avoid getting unreliable symbols, the extension will perform Zig version detection and warn the user if a version mismatch (between the extension and the Zig toolchain) is found.

## Requirements

This extension activates upon `onLanguage:zig` and `onLanguage:zon` events, so it depends on the official [vscode-zig extension](https://codeberg.org/ziglang/vscode-zig) for its contributed language definitions.

## Extension Settings

* `zigExtraSymbols.validateZigVersion`: Whether to check the current workspace's Zig version and issue a warning upon detection of an unsupported version. **Note:** The `zig.path` configuration from the official [vscode-zig extension](https://codeberg.org/ziglang/vscode-zig/src/branch/main/package.json) is used to try to determine the path for the Zig toolchain.

## Known Issues & Limitations

* This extension is very limited in what it does (i.e., it literally only provides symbol information for structure initializations and arrays of such structures). Other symbol types could be provided in the future, but I don't want my extension to compete with ZLS' symbols, so we'll see.
* In some situations, I have noticed contention between my symbols and ZLS' symbols in the breadcrumbs section. Contention can also occur when using the outline in "follow cursor" mode. In both cases, however, the problem appears to be caused by how VS Code itself deals with selection when multiple providers provide a symbol for a given cursor position. I don't think anything (besides having only one symbol provider) can be done to fix that, however.

## Copyright

Copyright (c) 2026 François Aucoin. All rights reserved.