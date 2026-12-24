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
    parentIndex?: number;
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
            let parentIndex: number | undefined = undefined;
            if (symbol.parent_offset !== undefined) {
                const index = symbols.findIndex(s => s.offset_start === symbol.parent_offset);
                if (index !== -1) {
                    const parentSymbol = symbols[index];
                    detail = parentSymbol?.field ?? "";
                    parentIndex = index;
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
                parentIndex
            };
        });

        containers.forEach((container, index) => {
            let counter = 0;
            containers.forEach((c, i) => {
                if (i !== index && c.parentIndex === index) {
                    container.documentSymbol.children.push(c.documentSymbol);
                    if (c.documentSymbol.name === EMPTY_FIELD_NAME_LABEL) {
                        c.documentSymbol.name = `${EMPTY_FIELD_NAME_LABEL} ${counter++}`;
                    }
                }
            });
        });

        return containers
            .filter(c => c.parentIndex === undefined)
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