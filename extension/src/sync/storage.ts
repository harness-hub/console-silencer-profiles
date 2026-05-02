(() => {
  type StorageRecord = Record<string, unknown>;
  type StorageAreaName = "sync" | "local";

  interface StorageAreaLike {
    get(
      keys?: string | string[] | StorageRecord | null,
      callback?: (items: StorageRecord) => void
    ): Promise<StorageRecord> | void;
    set(items: StorageRecord, callback?: () => void): Promise<void> | void;
  }

  interface ExtensionApi {
    runtime?: {
      lastError?: {
        message?: string;
      };
    };
    storage?: {
      sync?: StorageAreaLike;
      local?: StorageAreaLike;
    };
  }

  interface SharedStorageAdapter {
    area: StorageAreaName;
    get(keys?: string | string[] | null): Promise<StorageRecord>;
    set(items: StorageRecord): Promise<void>;
  }

  function isPromiseLike<T>(value: unknown): value is PromiseLike<T> {
    return typeof value === "object" && value !== null && "then" in value;
  }

  function getExtensionApi(): ExtensionApi {
    const runtime = globalThis as typeof globalThis & {
      browser?: ExtensionApi;
      chrome?: ExtensionApi;
    };
    const extensionApi = runtime.browser ?? runtime.chrome;

    if (!extensionApi?.storage?.local) {
      throw new Error("Browser storage APIs are unavailable.");
    }

    return extensionApi;
  }

  function readLastError(extensionApi: ExtensionApi): string | null {
    const message = extensionApi.runtime?.lastError?.message;
    return typeof message === "string" && message.length > 0 ? message : null;
  }

  function wrapAsync<T>(
    extensionApi: ExtensionApi,
    invoke: (callback: (value: T) => void) => Promise<T> | void
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      let settled = false;

      const settle = (callback: () => void): void => {
        if (settled) {
          return;
        }

        settled = true;
        callback();
      };

      const finish = (value: T): void => {
        const runtimeError = readLastError(extensionApi);
        if (runtimeError) {
          settle(() => reject(new Error(runtimeError)));
          return;
        }

        settle(() => resolve(value));
      };

      try {
        const maybePromise = invoke(finish);
        if (isPromiseLike<T>(maybePromise)) {
          maybePromise.then(
            (value) => finish(value),
            (error) => settle(() => reject(error))
          );
        }
      } catch (error) {
        settle(() => reject(error));
      }
    });
  }

  function selectStorageArea(extensionApi: ExtensionApi): {
    area: StorageAreaName;
    storage: StorageAreaLike;
  } {
    if (extensionApi.storage?.sync) {
      return {
        area: "sync",
        storage: extensionApi.storage.sync
      };
    }

    if (extensionApi.storage?.local) {
      return {
        area: "local",
        storage: extensionApi.storage.local
      };
    }

    throw new Error("No supported browser storage area is available.");
  }

  const extensionApi = getExtensionApi();
  const selectedStorage = selectStorageArea(extensionApi);

  const adapter: SharedStorageAdapter = {
    area: selectedStorage.area,
    get(keys = null) {
      return wrapAsync(extensionApi, (callback) => selectedStorage.storage.get(keys, callback));
    },
    set(items) {
      return wrapAsync<void>(extensionApi, (callback) =>
        selectedStorage.storage.set(items, () => callback(undefined))
      );
    }
  };

  const runtime = globalThis as typeof globalThis & {
    __consoleSilencerStorage?: SharedStorageAdapter;
  };

  runtime.__consoleSilencerStorage = adapter;
})();
