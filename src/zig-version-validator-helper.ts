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
import type { WorkspaceFolder } from "vscode";
import { execFile } from "node:child_process";
import { CONFIG_KEY_ROOT, CONFIG_KEY_VALIDATE } from "./constants";

// NOTE: This class assumes that the reference version (i.e., the one we are
// validating against) will always be a "release" version. Also, when the class
// gets instantiated using the "parse" static method, the original string is not
// retained, and information about a "dev build" will get lost, beyond the fact that
// the build was a "dev build". Also, while the `string` calculated property will 
// return a value with a `-dev` suffix for the dev build, trying to parse such a
// version string again will yield `undefined`. In other words, this is a very 
// minimal class that is not meant to be used outside of this file. My goal was to
// avoid shipping the extension with a dependency while still being able to warn
// the user about Zig version mismatches.
class ZigVersion {
    private static validateVersionNumber(name: string, value: number): void {
        if (
            !Number.isSafeInteger(value) ||
            value < 0
        ) {
            throw new Error(`Expecting '${name}' to be a non-negative integer.`);
        }
    }
    constructor(
        readonly major: number,
        readonly minor: number,
        readonly patch: number,
        readonly isDev: boolean = false
    ) {
        ZigVersion.validateVersionNumber("major", major);
        ZigVersion.validateVersionNumber("minor", minor);
        ZigVersion.validateVersionNumber("patch", patch);
    }
    compareTo(other: ZigVersion): -1 | 0 | 1 {
        for (const key of ["major", "minor", "patch"] as const) {
            if (this[key] !== other[key]) {
                return this[key] < other[key] ? -1 : 1;
            }
        }
        if (this.isDev === other.isDev) {
            return 0;
        }
        return this.isDev ? -1 : 1;
    }
    isEqualTo(other: ZigVersion): boolean {
        return this.compareTo(other) === 0;
    }
    isGreaterThan(other: ZigVersion): boolean {
        return this.compareTo(other) > 0;
    }
    isLesserThan(other: ZigVersion): boolean {
        return this.compareTo(other) < 0;
    }
    get string(): string {
        const baseVersion = `${this.major}.${this.minor}.${this.patch}`;
        return this.isDev ? `${baseVersion}-dev` : baseVersion;
    }
    static parse(value: string): ZigVersion | undefined {
        const match = value
            .trim()
            .match(/^(\d+)\.(\d+)\.(\d+)(-dev\.\d+)?(?:\+[0-9A-Za-z.-]+)?$/);
        if (!match) {
            return undefined;
        }
        const [, major, minor, patch, dev] = match;
        try {
            return new ZigVersion(
                Number.parseInt(major!, 10),
                Number.parseInt(minor!, 10),
                Number.parseInt(patch!, 10),
                dev !== undefined
            );
        } catch {
            return undefined;
        }
    }
}

const getZigVersion = async (scope?: WorkspaceFolder): Promise<ZigVersion | undefined> => {
    const config = vscode.workspace.getConfiguration("zig", scope);
    const zigPath = config.get<string>("path", "zig");
    const stringVersion = await new Promise<string | undefined>(resolve => {
        execFile(zigPath, ["version"], { timeout: 5000, }, (error, stdout, stderr) => {
            if (error) {
                console.error(error);
                resolve(undefined);
            } else if (stdout) {
                resolve(stdout.trim());
            } else if (stderr) {
                console.error(stderr);
                resolve(undefined);
            } else {
                console.warn(`Nothing on either 'stdout' nor 'stderr'?`);
                resolve(undefined);
            }
        });
    });
    if (!stringVersion) {
        return undefined;
    }
    const version = ZigVersion.parse(stringVersion);
    if (!version) {
        console.warn(`Failed to parse Zig string version '${stringVersion}'`);
        return undefined;
    }
    return version;
};

const disableWarnings = async (scope?: WorkspaceFolder): Promise<void> => {
    if (!scope) {
        const config = vscode.workspace.getConfiguration(CONFIG_KEY_ROOT);
        config.update(CONFIG_KEY_VALIDATE, false, vscode.ConfigurationTarget.Global);
        return;
    }
    const ITEM_WORKSPACE = `Workspace (${scope.name})`;
    const ITEM_USER = "User";
    const result = await vscode.window.showQuickPick([ITEM_WORKSPACE, ITEM_USER], {
        title: "Disable Zig compatibility warnings for:",
        placeHolder: "User vs Workspace"
    });
    if (!result) {
        return;
    }
    const config = vscode.workspace.getConfiguration(
        CONFIG_KEY_ROOT,
        result === ITEM_USER ? undefined : scope
    );
    config.update(
        CONFIG_KEY_VALIDATE,
        false,
        result === ITEM_USER ? vscode.ConfigurationTarget.Global : undefined
    );
};

const presentWarning = async (message: string, scope?: WorkspaceFolder): Promise<void> => {
    const KEY_VIEW_EXTENSION = "Manage Extension";
    const KEY_DISABLE_CHECK = "Disable Warnings";
    const result = await vscode.window.showWarningMessage(
        `${message} The symbols contributed by this extension could be unreliable.`,
        KEY_VIEW_EXTENSION,
        KEY_DISABLE_CHECK
    );
    if (result === KEY_VIEW_EXTENSION) {
        await vscode.commands.executeCommand("extension.open", "AucoinStatsInc.zig-extra-symbols");
    } else if (result === KEY_DISABLE_CHECK) {
        await disableWarnings(scope);
    }
};

export const checkZigVersionNoThrow = async (): Promise<void> => {
    // TODO: In the future, depending on when/whether `std.zig.Ast` changes, I may decide
    // to support multiple versions by exposing a configuration that lets the user specify
    // a per-workspace Zig version to target, and update the Wasm worker client to work with
    // multiple Wasm binaries, or something like that. But we'll cross that bridge when we
    // get there, I guess.
    const minimumSupportedVersion = new ZigVersion(0, 17, 0);

    const processWorkspace = async (folder?: WorkspaceFolder): Promise<void> => {
        const config = vscode.workspace.getConfiguration(CONFIG_KEY_ROOT, folder);
        const validateZigVersion = config.get<boolean>(CONFIG_KEY_VALIDATE, true);
        if (!validateZigVersion) {
            return;
        }
        const prefix = folder ? `[workspace: ${folder.name}] ` : "";
        const version = await getZigVersion(folder);
        if (!version) {
            await presentWarning(`${prefix}No valid 'zig' binary detected, so cannot check Zig version for this workspace.`, folder);
            return;
        }
        if (version.isLesserThan(minimumSupportedVersion)) {
            await presentWarning(`${prefix}Zig version '${version.string}' is not supported (expecting at least '${minimumSupportedVersion.string}').`, folder);
            return;
        }
    };

    if (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
        await Promise.all(vscode.workspace.workspaceFolders.map(async folder => {
            await processWorkspace(folder);
        }));
    } else {
        await processWorkspace();
    }
};