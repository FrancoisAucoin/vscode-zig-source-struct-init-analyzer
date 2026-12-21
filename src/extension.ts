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

import * as vscode from 'vscode';
import { join as joinPath } from "node:path";
import { registerMySymbolProvider } from './symbol-provider';
import { WasmWorkerClientPool } from './wasm-worker-client-and-pool';
import { checkZigVersionNoThrow } from './zig-version-validator-helper';
import { CONFIG_KEY_ROOT, CONFIG_KEY_VALIDATE } from "./constants";

let workerClientPool: WasmWorkerClientPool | undefined = undefined;

const registerListeners = (context: vscode.ExtensionContext): void => {
    context.subscriptions.push(
        vscode.workspace.onDidChangeWorkspaceFolders(event => {
            if (event.added) {
                checkZigVersionNoThrow();
            }
        }),
        vscode.workspace.onDidChangeConfiguration(event => {
            if (
                event.affectsConfiguration("zig.path") ||
                event.affectsConfiguration(`${CONFIG_KEY_ROOT}.${CONFIG_KEY_VALIDATE}`)
            ) {
                checkZigVersionNoThrow();
            }
        })
    );
};

export function activate(context: vscode.ExtensionContext) {
    registerListeners(context);
    checkZigVersionNoThrow();

    if (workerClientPool) {
        workerClientPool.destroy().then(() => {
            console.log(`Previous wasm worker client pool destroyed`);
        });
    }
    workerClientPool = new WasmWorkerClientPool({
        modulePath: joinPath(context.extensionPath, "wasm", "zssia_lib.mjs"),
        workerPath: joinPath(context.extensionPath, "wasm", "worker.mjs"),
        poolSize: 2 // TODO: Starting with two workers in the pool, but could eventually let the user decide by contributing a configuration (e.g., 1, 2, 3, or 4).        
    });

    context.subscriptions.push(registerMySymbolProvider({
        extractSymbols(source: string): Promise<SymbolInfo[]> {
            if (workerClientPool) {
                return workerClientPool.process(source);
            } else {
                return Promise.resolve([]);
            }
        }
    }));
}

export function deactivate() { }
