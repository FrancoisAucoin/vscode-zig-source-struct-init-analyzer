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

import { Worker } from "node:worker_threads";

class WasmWorkerClient {
    private workerPath: string;
    private modulePath: string;
    private worker?: Worker;
    private resolver?: (result: string) => void;
    constructor({ workerPath, modulePath }: { workerPath: string, modulePath: string }) {
        this.workerPath = workerPath;
        this.modulePath = modulePath;
        this.configureWorker();
    }
    private configureWorker(): void {
        this.worker = new Worker(this.workerPath, {
            workerData: {
                modulePath: this.modulePath,
            }
        });

        this.worker.on("message", (result: string) => {
            if (!this.worker) {
                return;
            }
            if (!this.resolver) {
                throw new Error(`Expecting 'resolver' instance`);
            }
            const r = this.resolver;
            this.resolver = undefined;
            r(result);
        });

        this.worker.on("error", error => {
            if (!this.worker) {
                return;
            }
            // TODO: does this further need handling?
            console.error(error);
        });

        this.worker.on("exit", code => {
            if (!this.worker) {
                return;
            }
            // TODO: does this further need handling?
            console.log(`Worker has exited with code: ${code}`);
        });
    }
    get canProcess(): boolean {
        return this.resolver === undefined;
    }
    process(source: string): Promise<string> {
        if (!this.worker) {
            throw new Error(`Worker has been destroyed`);
        }
        if (this.resolver) {
            throw new Error(`Please implement a queue`);
        }
        const promise = new Promise<string>((resolve) => {
            this.resolver = resolve;
        });
        this.worker.postMessage(source);
        return promise;
    }
    async destroy(): Promise<void> {
        if (!this.worker) {
            throw new Error(`Already destroyed`);
        }
        const worker = this.worker;
        this.worker = undefined;
        try {
            const code = await worker.terminate();
            console.log(`Worker terminated with code: ${code}`);
        } catch (error) {
            console.error(error);
        }
    }
}

class PromiseQueue {
    private queue: Promise<SymbolInfo[]> = Promise.resolve([]);
    enqueue(task: () => Promise<SymbolInfo[]>): Promise<SymbolInfo[]> {
        this.queue = this.queue.then(() => task());
        return this.queue;
    }
}

export class WasmWorkerClientPool {
    private workers: WasmWorkerClient[];
    private queues: PromiseQueue[];
    private nextWorkerIndex: number = 0;
    private _destroyed: boolean = false;
    private poolSize: number;
    constructor({ workerPath, modulePath, poolSize }: { workerPath: string, modulePath: string, poolSize: number }) {
        this.poolSize = poolSize;
        if (poolSize <= 0 || poolSize > 4) {
            throw new Error(`Expecting pool size between 1 and 4`);
        }
        this.workers = [];
        this.queues = [];
        for (let i = 0; i < poolSize; i++) {
            this.workers.push(new WasmWorkerClient({ workerPath, modulePath }));
            this.queues.push(new PromiseQueue());
        }
    }
    private get destroyed(): boolean {
        return this._destroyed;
    }
    process(source: string): Promise<SymbolInfo[]> {
        if (this.workers.length === 0) {
            throw new Error(`Worker pool has been destroyed`);
        }
        const index = this.nextWorkerIndex;
        this.nextWorkerIndex = (this.nextWorkerIndex + 1) % this.poolSize;
        return this.queues[index]!.enqueue(async () => {
            if (this.destroyed) {
                return Promise.resolve([]);
            }
            const jsonString = await this.workers[index]!.process(source);
            return JSON.parse(jsonString);
        });
    }
    async destroy(): Promise<void> {
        if (this.destroyed) {
            throw new Error(`Already destroyed`);
        }
        this._destroyed = true;
        await Promise.all(this.workers.map(w => w.destroy()));
        this.workers = [];
        this.queues = [];
    }
}