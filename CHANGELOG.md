# 0.0.5

* Fixed a regression introduced in the last update where the "argument list" arguments passed to functions such as `std.debug.print` don't get filtered out from the symbol list, which causes a bunch of empty `[ ]` root symbols.

# 0.0.4

* Migrated to Wasm library [release v0.17.3](https://github.com/FrancoisAucoin/zig-source-struct-init-analyzer/releases/tag/v0.17.3), which improves variable declaration symbol support by allowing initializations preceded by `&` or wrapped inside `()`.
* In [./src/symbol-provider.ts](./src/symbol-provider.ts), improved symbol tree construction as well as naming of array items.

# 0.0.3

* Updated the [animated GIF preview](./assets/zig-extra-symbols-extension-preview.gif) to showcase the symbols for variable declarations that are parents of structure (and array) initialization symbols.
* Updated [README.md](./README.md) to reflect the expanded symbol scope and the updated preview.

# 0.0.2

* Migrated to Wasm library [release v0.17.2](https://github.com/FrancoisAucoin/zig-source-struct-init-analyzer/releases/tag/v0.17.2), which adds support for variable declaration symbols where the assignment is a structure (or array) initialization.

# 0.0.1

* Initial release.