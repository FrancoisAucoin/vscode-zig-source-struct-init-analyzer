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

import * as vscode from "vscode";
import { SymbolInfoExtractor } from "./interfaces";

const LANGUAGE_ID = "zig";
const EMPTY_FIELD_NAME_LABEL = "[  ]";

interface MyContainer {
    documentSymbol: vscode.DocumentSymbol;
    isTopLevel: boolean;
}

class MySymbolProvider implements vscode.DocumentSymbolProvider {
    constructor(private symbolInfoExtractor: SymbolInfoExtractor) { };
    async provideDocumentSymbols(document: vscode.TextDocument, token: vscode.CancellationToken): Promise<vscode.DocumentSymbol[] | undefined> {
        if (document.languageId !== LANGUAGE_ID) {
            console.warn(`Expected '${LANGUAGE_ID}' for language identifier but got '${document.languageId}'. This shouldn't even be possible.`);
            return undefined;
        }

        if (token.isCancellationRequested) {
            return undefined;
        }

        const text = document.getText();

        // NOTE: Cancellation could technically be implemented at the extractor level, but I think it
        // would complicate things for little benefits (it could actually make things worse). But I am
        // keeping a note in case it turns out to be an issue.
        const symbols = await this.symbolInfoExtractor.extractSymbols(text);
        if (token.isCancellationRequested) {
            return undefined;
        }

        // NOTE: The library already sorts, but, whatever.
        symbols.sort((a, b) => a.offset_start < b.offset_start ? -1 : 1);

        // NOTE: Our "symbol extractor" returns a flat array, so if we want a "tree-like" structure in
        // our outline (and breadcrumbs), we need to build that tree ourselves here.
        const containers: MyContainer[] = symbols.map((symbol) => {
            const fieldNameRange = new vscode.Range(
                document.positionAt(symbol.offset_start),
                document.positionAt(symbol.offset_start + symbol.field.length)
            );
            const wholeFieldRange = new vscode.Range(
                document.positionAt(symbol.offset_start),
                document.positionAt(symbol.offset_end)
            );
            let detail: string = "";
            if (symbol.parent_offset !== undefined) {
                const parentIndex = symbols.findIndex(s => s.offset_start === symbol.parent_offset);
                if (parentIndex !== -1) {
                    const parentSymbol = symbols[parentIndex];
                    detail = parentSymbol?.field ?? "";
                }
            }
            return {
                documentSymbol: new vscode.DocumentSymbol(
                    symbol.field || EMPTY_FIELD_NAME_LABEL,
                    detail,
                    symbol.is_var_decl ? vscode.SymbolKind.Variable : vscode.SymbolKind.Field,
                    wholeFieldRange,
                    fieldNameRange
                ),
                isTopLevel: true // Every symbol begins as "top-level" but gets updated to `false` as soon as it gets pushed into a parent symbol.
            };
        });

        // NOTE: Initially, I was relying on `SymbolInfo.parent_offset` for reconstructing the tree,
        // but it turns out that it is better (at least I think it is) to simply use the symbol ranges to 
        // generate the tree, using the tighter range that includes the symbol's range to identify the
        // symbol's parent.
        containers.forEach((container, index) => {
            const range = container.documentSymbol.range;
            let bestParent: MyContainer | undefined = undefined;
            for (let i = 0; i < containers.length; i++) {
                if (index !== i) {
                    const c = containers[i]!;
                    const r = c.documentSymbol.range;
                    if (r.contains(range)) {
                        if (bestParent) {
                            if (bestParent.documentSymbol.range.contains(r)) {
                                bestParent = c;
                            }
                        } else {
                            bestParent = c;
                        }
                    }
                }
            }
            if (bestParent) {
                bestParent.documentSymbol.children.push(container.documentSymbol);
                container.isTopLevel = false;
                if (container.documentSymbol.name === EMPTY_FIELD_NAME_LABEL) {
                    container.documentSymbol.name = `[ ${bestParent.documentSymbol.name} ] ${bestParent.documentSymbol.children.length - 1}`;
                    container.documentSymbol.detail = "";
                }
            }
        });
        return containers
            .filter(c => c.isTopLevel)
            .filter(c => { // NOTE: This step is needed to get rid of argument arrays in places like `print` functions.
                if (
                    c.documentSymbol.children.length === 0 &&
                    c.documentSymbol.name === EMPTY_FIELD_NAME_LABEL
                ) {
                    return false;
                }
                return true;
            })
            .map(c => c.documentSymbol);
    }
}

export const registerMySymbolProvider = (symbolInfoExtractor: SymbolInfoExtractor): vscode.Disposable => {
    return vscode.languages.registerDocumentSymbolProvider(
        { language: LANGUAGE_ID, scheme: "file" },
        new MySymbolProvider(symbolInfoExtractor)
    );
};