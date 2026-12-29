import { ipcMain, MessagePortMain } from "electron";
import Service from "../service";
import EventEmitter from "node:events";
import { DependencyConstructor, ProtectedAPIOpCode } from "~shared/types";
import log from "electron-log";
import { randomUUID } from "node:crypto";
import YTMViewManager from "../ytmviewmanager";

export default class ProtectedAPIManager extends Service {
  public static override readonly dependencies: DependencyConstructor<Service>[] = [YTMViewManager];

  private mainPort: MessagePortMain | null = null;
  private apis = new Map<string, ProtectedAPI>();

  public override onPreInitialized(): void {}
  public override onInitialized(): void {
    ipcMain.on("protectedApi:bindPort", event => {
      const ytmWebContents = this.getDependency(YTMViewManager).getView()?.webContents;
      if (!ytmWebContents || event.sender !== ytmWebContents) {
        log.warn("protectedapi: rejected bindPort from unauthorized sender");
        event.ports[0]?.close();
        return;
      }
      this.setMainPort(event.ports[0]);
    });

    log.info("ProtectedAPIManager initialized");
  }
  public override onPostInitialized(): void {}
  public override onTerminated(): void {}

  /**
   * Sets the main port for the Protected API. This will reset all APIs currently active to have no port and thus become inactive until bound again
   * @param port
   */
  public setMainPort(port: MessagePortMain) {
    const prevPort = this.mainPort;
    this.mainPort = port;
    if (prevPort && prevPort !== port) {
      prevPort.removeAllListeners();
      prevPort.close();
    }
    if (!this.mainPort) return;

    // Reset the ports on all APIs as when setting the main port the other ports are no longer valid
    for (const [name, api] of this.apis) {
      log.info(`protectedapi: unbinding api '${name}' port`);
      api.setPort(null);
    }

    this.mainPort.on("message", event => {
      if (event.data.op === ProtectedAPIOpCode.ProvideAPIPort) {
        const protectedApi = this.createOrGetAPI(event.data.name);
        protectedApi.setPort(event.ports[0]);
      }
    });
    this.mainPort.start();

    log.info("protectedapi: main port bound");
  }

  public createOrGetAPI(name: string): ProtectedAPI {
    if (this.apis.has(name)) return this.apis.get(name)!;

    const protectedApi = new ProtectedAPI(name);
    this.apis.set(name, protectedApi);

    log.info(`protectedapi: api '${name}' created`);

    return protectedApi;
  }
}

type PendingInvoke = {
  resolve: (args: unknown[]) => void;
  reject: (reason?: unknown) => void;
  timer: NodeJS.Timeout;
};

export class ProtectedAPI extends EventEmitter {
  private port: MessagePortMain | null = null;
  private waitingInvokes = new Map<string, PendingInvoke>();

  public readonly name;

  constructor(name: string) {
    super();
    this.name = name;
  }

  private rejectPendingInvokes(reason: Error) {
    for (const [, pending] of this.waitingInvokes) {
      clearTimeout(pending.timer);
      pending.reject(reason);
    }
    this.waitingInvokes.clear();
  }

  public setPort(port: MessagePortMain | null) {
    const prevPort = this.port;
    this.port = port;
    if (prevPort && prevPort !== port) {
      prevPort.removeAllListeners();
      prevPort.close();
      this.rejectPendingInvokes(new Error(`ProtectedAPI '${this.name}' port was rebound`));
    }
    if (!this.port) {
      this.rejectPendingInvokes(new Error(`ProtectedAPI '${this.name}' port was unbound`));
      return;
    }

    this.port.on("message", event => {
      if (event.data.op === ProtectedAPIOpCode.Message) {
        this.emit(event.data.name, ...event.data.args);
      }

      if (event.data.op === ProtectedAPIOpCode.InvokeResponse) {
        const pending = this.waitingInvokes.get(event.data.id);
        if (pending) {
          this.waitingInvokes.delete(event.data.id);
          clearTimeout(pending.timer);
          pending.resolve(event.data.args);
        }
      }
    });
    this.port.on("close", () => {
      if (this.port !== port) return;
      log.info(`protectedapi: api '${this.name}' port closed unbinding`);
      this.port = null;
      this.rejectPendingInvokes(new Error(`ProtectedAPI '${this.name}' port closed`));
    });
    this.port.start();

    log.info(`protectedapi: api '${this.name}' port bound`);
  }

  /**
   * Posts a RPC message to the other end of the ProtectedAPI
   * @param name RPC name
   * @param args RPC arguments
   */
  public postMessage(name: string, ...args: unknown[]) {
    this.port?.postMessage({
      op: ProtectedAPIOpCode.Message,
      name,
      args
    });
  }

  /**
   * Posts a RPC message to the other end of the ProtectedAPI and waits for the result
   * @param name RPC name
   * @param args RPC arguments
   */
  public async invokeMessage(name: string, ...args: unknown[]): Promise<unknown[]> {
    if (!this.port) {
      throw new Error(`ProtectedAPI '${this.name}' port is not bound`);
    }

    const invokeId = randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.waitingInvokes.has(invokeId)) {
          this.waitingInvokes.delete(invokeId);
          reject(new Error(`ProtectedAPI '${this.name}' invoke '${name}' timed out`));
        }
      }, 30 * 1000);

      this.waitingInvokes.set(invokeId, { resolve, reject, timer });

      this.port!.postMessage({
        op: ProtectedAPIOpCode.Invoke,
        id: invokeId,
        name,
        args
      });
    });
  }
}
