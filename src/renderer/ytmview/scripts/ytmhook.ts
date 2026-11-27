export class YTMHook {
  private _ytmStateStore: any;
  private _ytmPlayerController: any;
  private originalMapSet: typeof Map.prototype.set | null = null;
  private originalMapSetDescriptor: PropertyDescriptor | undefined;
  private readyResolvers: (() => void)[] = [];

  public get ytmStateStore(): any {
    return this._ytmStateStore;
  }
  public get ytmPlayerController(): any {
    return this._ytmPlayerController;
  }

  private maybeFinishHooking() {
    if (this._ytmStateStore && this._ytmPlayerController) {
      this.restoreMapSet();
      const resolvers = this.readyResolvers.splice(0);
      for (const resolve of resolvers) {
        resolve();
      }
    }
  }

  private restoreMapSet() {
    if (!this.originalMapSet) return;
    if (this.originalMapSetDescriptor) {
      Object.defineProperty(
        Map.prototype,
        "set",
        this.originalMapSetDescriptor,
      );
    } else {
      Map.prototype.set = this.originalMapSet;
    }
    this.originalMapSet = null;
    this.originalMapSetDescriptor = undefined;
  }

  public init() {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;

    // This hook is designed to capture addProvider calls which contain the dependency injection into elements within YTM
    this.originalMapSetDescriptor = Object.getOwnPropertyDescriptor(
      Map.prototype,
      "set",
    );
    const mapSet = Map.prototype.set;
    this.originalMapSet = mapSet;

    Object.defineProperty(Map.prototype, "set", {
      configurable: true,
      writable: true,
      value: function (key: any, value: any) {
        if (key && typeof key === "object" && "name" in key && value) {
          if (key.name === "PLAYER_CONTROLLER_TOKEN" && value.useClass) {
            const OriginalClass = value.useClass;

            value.useClass = new Proxy(OriginalClass, {
              construct(target, args, newTarget) {
                const instance = Reflect.construct(target, args, newTarget);
                self._ytmPlayerController = instance;
                self.maybeFinishHooking();
                return instance;
              },
              get(target, prop, receiver) {
                return Reflect.get(target, prop, receiver);
              },
            });
          }

          if (key.name === "STATE_STORE_TOKEN" && value.useFactory) {
            const originalFactory = value.useFactory;

            value.useFactory = new Proxy(originalFactory, {
              apply(target, thisArg, args) {
                const instance = Reflect.apply(target, thisArg, args);
                self._ytmStateStore = instance;
                self.maybeFinishHooking();
                return instance;
              },
            });
          }
        }

        return mapSet.call(this, key, value);
      },
    });
  }

  public async ready(): Promise<void> {
    if (this._ytmStateStore && this._ytmPlayerController) {
      this.restoreMapSet();
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      this.readyResolvers.push(resolve);
    });
  }
}

export default new YTMHook();
